//! secbot-server 后端进程的拉起、就绪探测与退出清理，区分两种运行模式：
//!
//! - **开发（debug 构建 / `tauri dev`）**：用系统 `node --watch` 运行仓库内
//!   `../../server/dist/main.js`；前端优先加载 Vite（`127.0.0.1:5173`）以支持 HMR，
//!   未启动 Vite 时回退到后端托管的 `web/dist`。
//! - **发布（release 构建 / `tauri build`）**：用随包的 Node 运行时（Tauri
//!   externalBin sidecar `secbot-node`）运行打进 resources 的
//!   `backend/server/dist/main.js`，实现自包含、可分发。
//!
//! 发布模式下窗口 navigate 到 `http://localhost:<port>`（同源静态前端）。
//! 开发模式下默认 navigate 到 Vite，`/api` 由 Vite 代理到后端。

use std::io::{Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::PathBuf;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager};
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;

/// 后端子进程句柄：开发模式为 std 进程，发布模式为 Tauri sidecar 进程。
pub enum BackendProcess {
    Std(std::process::Child),
    Sidecar(CommandChild),
}

impl BackendProcess {
    pub fn kill(self) {
        match self {
            BackendProcess::Std(mut child) => {
                let _ = child.kill();
                let _ = child.wait();
            }
            BackendProcess::Sidecar(child) => {
                let _ = child.kill();
            }
        }
    }
}

/// 后端监听端口。可用 `SECBOT_DESKTOP_PORT` 覆盖，默认 8000（与后端一致）。
pub fn backend_port() -> u16 {
    std::env::var("SECBOT_DESKTOP_PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(8000)
}

/// 为本地后端选择可用端口：
/// - 若显式指定 `SECBOT_DESKTOP_PORT` 或处于远程模式，直接使用配置端口；
/// - 否则优先尝试默认端口（8000）；若被其他进程占用则自动分配空闲本地端口。
pub fn pick_backend_port() -> u16 {
    let preferred = backend_port();
    if use_remote() || std::env::var("SECBOT_DESKTOP_PORT").is_ok() {
        return preferred;
    }
    if TcpListener::bind(("127.0.0.1", preferred)).is_ok() {
        return preferred;
    }
    if probe_health(preferred) {
        eprintln!(
            "[secbot-desktop] 检测到已有 Secbot 后端运行在 :{preferred}，改用新端口避免冲突"
        );
    } else {
        eprintln!("[secbot-desktop] 默认端口 :{preferred} 已被其他进程占用，自动分配空闲端口");
    }
    match TcpListener::bind(("127.0.0.1", 0)) {
        Ok(listener) => listener
            .local_addr()
            .map(|addr| addr.port())
            .unwrap_or(preferred),
        Err(_) => preferred,
    }
}

/// Vite 开发服务器端口。可用 `SECBOT_DESKTOP_VITE_PORT` 覆盖，默认 5173。
#[cfg(debug_assertions)]
pub fn vite_port() -> u16 {
    std::env::var("SECBOT_DESKTOP_VITE_PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(5173)
}

/// 是否跳过拉起本地后端（连接远程 / 已运行实例）。
pub fn use_remote() -> bool {
    matches!(
        std::env::var("SECBOT_DESKTOP_REMOTE").ok().as_deref(),
        Some("1") | Some("true")
    )
}

/// 开发模式下是否强制使用后端静态 `web/dist`（关闭 Vite HMR）。
#[cfg(debug_assertions)]
fn force_static_frontend() -> bool {
    matches!(
        std::env::var("SECBOT_DESKTOP_STATIC").ok().as_deref(),
        Some("1") | Some("true")
    )
}

/// 窗口最终加载的前端 URL。
///
/// - 可用 `SECBOT_DESKTOP_FRONTEND_URL` 强制指定；
/// - debug：默认等 Vite 就绪后用 `http://127.0.0.1:<vite>`，否则回退后端；
/// - release：始终用后端端口。
pub fn resolve_frontend_url(port: u16, backend_ready_timeout: Duration) -> Option<String> {
    if let Ok(url) = std::env::var("SECBOT_DESKTOP_FRONTEND_URL") {
        let trimmed = url.trim();
        if !trimmed.is_empty() {
            eprintln!("[secbot-desktop] 使用 SECBOT_DESKTOP_FRONTEND_URL={trimmed}");
            return Some(trimmed.to_string());
        }
    }

    if !wait_for_health(port, backend_ready_timeout) {
        return None;
    }

    #[cfg(debug_assertions)]
    {
        if !force_static_frontend() && port == backend_port() {
            let vite = vite_port();
            // Vite 通常已由 `npm run dev` 提前拉起；给一点缓冲等待 HMR 端口。
            if wait_for_port(vite, Duration::from_secs(20)) {
                let url = format!("http://127.0.0.1:{vite}");
                eprintln!("[secbot-desktop][dev] 前端热加载: {url} （API → :{port}）");
                return Some(url);
            }
            eprintln!(
                "[secbot-desktop][dev] 未检测到 Vite :{vite}，回退后端静态前端 http://127.0.0.1:{port}"
            );
        }
    }

    Some(format!("http://127.0.0.1:{port}"))
}

/// 开发模式下的后端入口：相对本 crate 的 `../../server/dist/main.js`。
fn dev_server_entry() -> PathBuf {
    if let Ok(p) = std::env::var("SECBOT_SERVER_ENTRY") {
        return PathBuf::from(p);
    }
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("..")
        .join("server")
        .join("dist")
        .join("main.js")
}

/// 健壮地解析随包后端目录（发布模式）。优先用 Tauri 的 `resource_dir()`，
/// 失败时回退到基于 `current_exe()` 的按平台推导，兼容 .app / Windows / Linux。
fn bundled_backend_dir(app: &AppHandle) -> PathBuf {
    // 策略 1：Tauri resource_dir()
    if let Ok(dir) = app.path().resource_dir() {
        let cand = dir.join("backend");
        if cand.join("server").join("dist").join("main.js").exists() {
            return cand;
        }
    }
    // 策略 2：基于可执行文件路径推导
    if let Ok(exe) = std::env::current_exe() {
        let mut candidates: Vec<PathBuf> = Vec::new();
        // macOS: <App>.app/Contents/MacOS/bin → <App>.app/Contents/Resources/backend
        #[cfg(target_os = "macos")]
        if let Some(contents) = exe.parent().and_then(|p| p.parent()) {
            candidates.push(contents.join("Resources").join("backend"));
        }
        // Windows / Linux: 资源通常与可执行文件同级，或位于 resources/ 子目录
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("backend"));
            candidates.push(dir.join("resources").join("backend"));
            // Linux (deb/rpm/AppImage) 常见布局：../lib/<app>/backend
            candidates.push(dir.join("..").join("lib").join("secbot-desktop").join("backend"));
        }
        for cand in candidates {
            if cand.join("server").join("dist").join("main.js").exists() {
                return cand;
            }
        }
    }
    // 兜底：resource_dir 原值（即使不存在也返回，便于日志定位）
    app.path()
        .resource_dir()
        .map(|d| d.join("backend"))
        .unwrap_or_else(|_| PathBuf::from("backend"))
}

/// 启动后端子进程：
/// - debug 构建：系统 `node --watch` + 仓库路径；
/// - release 构建：sidecar `secbot-node` + resources 内 `backend/server/dist/main.js`。
pub fn spawn_backend(app: &AppHandle, port: u16) -> Result<BackendProcess, String> {
    if cfg!(debug_assertions) {
        let entry = dev_server_entry();
        let node = std::env::var("SECBOT_NODE_BIN").unwrap_or_else(|_| "node".into());
        eprintln!(
            "[secbot-desktop][dev] 启动后端: {} --watch {} (PORT={})",
            node,
            entry.display(),
            port
        );
        let child = std::process::Command::new(node)
            .arg("--watch")
            .arg(&entry)
            .env("HOST", "127.0.0.1")
            .env("PORT", port.to_string())
            .spawn()
            .map_err(|e| format!("启动系统 node 失败: {e}"))?;
        Ok(BackendProcess::Std(child))
    } else {
        // resources 内的后端入口：<resource>/backend/server/dist/main.js
        let backend_dir = bundled_backend_dir(app);
        let entry = backend_dir
            .join("server")
            .join("dist")
            .join("main.js");
        eprintln!(
            "[secbot-desktop][prod] 启动 sidecar 后端: secbot-node {} (PORT={})",
            entry.display(),
            port
        );
        let tools_dir = {
            #[cfg(target_os = "windows")]
            {
                backend_dir.join("tools").join("win-x64")
            }
            #[cfg(all(target_os = "macos", target_arch = "aarch64"))]
            {
                backend_dir.join("tools").join("macos-arm64")
            }
            #[cfg(target_os = "linux")]
            {
                backend_dir.join("tools").join("linux-x64")
            }
            #[cfg(not(any(
                target_os = "windows",
                all(target_os = "macos", target_arch = "aarch64"),
                target_os = "linux"
            )))]
            {
                backend_dir.join("tools")
            }
        };
        let mut sidecar = app
            .shell()
            .sidecar("secbot-node")
            .map_err(|e| format!("解析 sidecar secbot-node 失败: {e}"))?
            .arg(entry.to_string_lossy().to_string())
            .env("HOST", "127.0.0.1")
            .env("PORT", port.to_string())
            .current_dir(&backend_dir);
        if tools_dir.is_dir() {
            let tools = tools_dir.to_string_lossy().to_string();
            eprintln!("[secbot-desktop][prod] SECBOT_TOOLS_DIR={tools}");
            let path_key = if cfg!(windows) { "Path" } else { "PATH" };
            let existing = std::env::var_os(path_key).unwrap_or_default();
            let mut joined = std::ffi::OsString::from(&tools);
            #[cfg(windows)]
            joined.push(";");
            #[cfg(not(windows))]
            joined.push(":");
            joined.push(&existing);
            sidecar = sidecar.env("SECBOT_TOOLS_DIR", &tools).env(path_key, joined);
        }
        let (mut rx, child) = sidecar
            .spawn()
            .map_err(|e| format!("启动 sidecar node 失败: {e}"))?;
        // 必须持续消费 sidecar 的 stdout/stderr。丢掉 Receiver 会关掉管道，
        // Nest 启动日志一写就会 SIGPIPE 退出，窗口会一直停在加载页。
        tauri::async_runtime::spawn(async move {
            while let Some(event) = rx.recv().await {
                match event {
                    CommandEvent::Stdout(line) | CommandEvent::Stderr(line) => {
                        eprint!("{}", String::from_utf8_lossy(&line));
                    }
                    CommandEvent::Error(err) => {
                        eprintln!("[secbot-desktop] sidecar: {err}");
                    }
                    CommandEvent::Terminated(payload) => {
                        eprintln!(
                            "[secbot-desktop] sidecar 退出 code={:?} signal={:?}",
                            payload.code, payload.signal
                        );
                    }
                    _ => {}
                }
            }
        });
        Ok(BackendProcess::Sidecar(child))
    }
}

/// 探测 Secbot 后端 `/health` 是否返回 HTTP 200 且响应包含 `"status":"ok"`。
pub fn probe_health(port: u16) -> bool {
    let addr: SocketAddr = ([127, 0, 0, 1], port).into();
    let Ok(mut stream) = TcpStream::connect_timeout(&addr, Duration::from_millis(500)) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(500)));
    let req = format!(
        "GET /health HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n"
    );
    if stream.write_all(req.as_bytes()).is_err() {
        return false;
    }
    let mut buf = [0u8; 512];
    let Ok(n) = stream.read(&mut buf) else {
        return false;
    };
    let resp = String::from_utf8_lossy(&buf[..n]);
    (resp.starts_with("HTTP/1.1 200") || resp.starts_with("HTTP/1.0 200"))
        && resp.contains("\"ok\"")
}

/// 轮询 `/health` 直到 Secbot 后端完全就绪或超时。
pub fn wait_for_health(port: u16, timeout: Duration) -> bool {
    let deadline = Instant::now() + timeout;
    while Instant::now() < deadline {
        if probe_health(port) {
            return true;
        }
        std::thread::sleep(Duration::from_millis(250));
    }
    false
}

/// 轮询 TCP 端口直到可连接或超时，返回是否就绪（用于 Vite HMR 探测）。
#[cfg(debug_assertions)]
pub fn wait_for_port(port: u16, timeout: Duration) -> bool {
    let deadline = Instant::now() + timeout;
    while Instant::now() < deadline {
        if TcpStream::connect(("127.0.0.1", port)).is_ok() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(300));
    }
    false
}
