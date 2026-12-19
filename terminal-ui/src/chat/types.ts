/**
 * SSE 事件与 Chat 请求类型（与 router/schemas.py、router/routers/chat.py 对齐）
 */
export interface SSEEvent {
  event: string;
  data: Record<string, unknown>;
}

export type ChatMode = "agent";

export interface ChatRequest {
  message: string;
  session_id?: string;
  mode?: ChatMode;
  agent?: string;
  prompt?: string | null;
  model?: string | null;
  /** 可选：随 TUI 上报，与后端 ChatRequestDto.client_shell 对齐 */
  client_shell?: {
    platform?: string;
    shell?: string;
    comspec?: string;
    terminal_profile?: string;
  };
}

export type TimelineItemType =
  | "thought"
  | "action"
  | "observation"
  | "final"
  | "planning"
  | "browser_event";

/** ExploreAgent 虚拟浏览器的一步（来自后端 explore_start/step/end 事件） */
export interface BrowserStep {
  /** 序号（按发生顺序），用于 UI 排序与折叠 */
  index: number;
  /** 步骤类型；与 explore_step 的 kind 字段对齐 */
  kind:
    | "start"
    | "thought"
    | "action_start"
    | "action_result"
    | "action_error"
    | "sensitive_denied"
    | "end";
  /** 工具名（browser_session / vuln_db_query / page_extract / smart_search …） */
  tool?: string;
  /** 该步骤的目标 URL / 关键字 / link_id 等，简短摘要展示 */
  target?: string;
  /** 简短摘要文本（observation 截断后的前若干字） */
  detail?: string;
  /** 是否成功；用于 UI 染色 */
  ok?: boolean;
  /** 发生时刻（Date.now()） */
  ts: number;
}

/** 按事件发生顺序记录的时间线项，用于 TUI 顺序渲染 */
export interface StreamTimelineItem {
  id: string;
  type: TimelineItemType;
  title: string;
  body: string;
  /** 规划块：待办列表（与 planning SSE 一致） */
  todos?: Array<{ id?: string; content: string; status?: string }>;
  /** master=首轮总规划；adaptive=执行过程中穿插的补充规划 */
  planScope?: "master" | "adaptive";
  iteration?: number;
  stepKey?: string;
  tool?: string;
  success?: boolean;
  error?: string;
  result?: unknown;
  status?: "running" | "done";
  progress?: ToolProgressSnapshot;
  /** 工具调用块：与 action_start 同源，便于结束时仍显示 execute_command 等参数 */
  params?: Record<string, unknown>;
  /** browser_event 块：ExploreAgent 虚拟浏览器的步骤集合（合并后的整体时间线） */
  browserSteps?: BrowserStep[];
  /** browser_event 块：本次 explore 的 focus（路由层抽取的关键词） */
  focus?: string[];
  /** browser_event 块：facts/unresolved 计数等汇总信息（end 阶段写入） */
  exploreSummary?: {
    factsCount?: number;
    unresolved?: string[];
    summary?: string;
  };
}

/** 工具执行中的进度快照（当前主要由 nmap_scan 上报） */
export interface ToolProgressSnapshot {
  status:
    | "running"
    | "quiet"
    | "possibly_stuck"
    | "done"
    | "failed"
    | "timed_out";
  phase?: string;
  progress?: number;
  elapsedMs?: number;
  lastOutputAgeMs?: number;
  message?: string;
  hint?: string;
  command?: string;
  raw?: string;
}

export interface ContextUsagePart {
  id: string;
  label: string;
  tokens: number;
}

/** 当前上下文用量快照（每次后端 build context 后由 SSE 推送） */
export interface ContextUsageCheckpoint {
  /** 当前模型；null 时表示后端未识别 */
  model: string | null;
  /** 模型总上下文窗口（input + output） */
  contextWindow: number;
  /** 留给 prompt 的预算 */
  promptBudget: number;
  /** 实际占用 token（估算） */
  usedTokens: number;
  /** 给输出 + system 预留的 token */
  reservedTokens: number;
  /** usedTokens / contextWindow，已 clamp 到 0-1 */
  ratio: number;
  /** 当前会话 focus 关键词 */
  focus: string[];
  /** ContextStore 中 pinned 条目数 */
  pinned: number;
  /** 分段用量（系统提示 / 工具 / 对话等） */
  parts: ContextUsagePart[];
  /** 上次更新时刻（Date.now()） */
  updatedAt: number;
  stage?: string;
}

export interface ContextUsageSnapshot extends ContextUsageCheckpoint {
  checkpoints?: ContextUsageCheckpoint[];
}

/** 流式状态：用于 UI 展示 */
export interface StreamState {
  phase: string;
  detail: string;
  planning: {
    content: string;
    todos: Array<{ id?: string; content: string; status?: string }>;
  } | null;
  thought: { iteration: number; content: string } | null;
  /** 推理流分片正文，键为后端 step_key（或 iter-N），避免并行子任务 iteration 重复时覆盖 */
  thoughtChunks: Map<string, string>;
  actions: Array<{
    tool: string;
    params: Record<string, unknown>;
    result?: unknown;
    error?: string;
    success?: boolean;
    viewType?: "raw" | "summary";
  }>;
  content: string;
  report: string;
  error: string | null;
  response: string | null;
  timeline: StreamTimelineItem[];
  /** 最近一次上下文用量；后端每轮 build context 后推送 */
  contextUsage: ContextUsageSnapshot | null;
}

// ── HITL / 人工审批（confirm_required 与 user_input_required） ─────────────────

export interface HitlOption {
  id: string;
  label: string;
}

/** 敏感工具批准请求（confirm_required） */
export interface PendingConfirmRequest {
  kind: "confirm";
  request_id: string;
  session_id: string;
  tool: string;
  params?: Record<string, unknown>;
  risk_summary: string;
}

/** ask_user 决策请求（user_input_required） */
export interface PendingUserInputRequest {
  kind: "user_input";
  request_id: string;
  session_id: string;
  prompt: string;
  input_type: "single_select" | "multi_select" | "text";
  options: HitlOption[];
  allow_free_text: boolean;
}

export type PendingHitlRequest = PendingConfirmRequest | PendingUserInputRequest;

/** 规划待办项（供 TodoList 渲染） */
export interface TodoItemData {
  content: string;
  status?: string;
}

/** 工具执行项（供 ActionItem 渲染） */
export interface ActionItemData {
  tool: string;
  success?: boolean;
  result?: unknown;
  error?: string;
}

/** 可渲染的块类型（扩展多种展示形态） */
export type BlockRenderType =
  | "api"
  | "phase"
  | "error"
  | "planning"
  | "thought"
  | "actions"
  | "content"
  | "report"
  | "response"
  | "user_message"
  | "warning"
  | "summary"
  | "code"
  | "json"
  | "table"
  | "bullet"
  | "numbered"
  | "quote"
  | "heading"
  | "divider"
  | "link"
  | "key_value"
  | "diff"
  | "terminal"
  | "exploring"
  | "spacer"
  | "security"
  | "tool_result"
  | "exception"
  | "suggestion"
  | "success"
  | "info"
  | "browser";

/**
 * 内容块：用于分块 + Markdown 渲染
 *
 * 元数据字段说明（可选，仅特定块类型使用）：
 *  - sentAt      : user_message 块 — 用户发送该消息的时刻（Date.now()）
 *  - completedAt : response 块    — Secbot 响应完成的时刻（Date.now()），0 表示尚未完成
 *  - durationMs  : response 块    — 从发送到完成的耗时（毫秒），completedAt - sentAt
 */
export interface ContentBlock {
  id: string;
  type: BlockRenderType;
  title?: string;
  /** Markdown 正文，由 MD 渲染组件渲染（当前展示文本，折叠后为预览） */
  body: string;
  /** 可折叠块的原文；展开时替换 body */
  fullBody?: string;
  /** 可折叠块的预览（含「另有 N 行已折叠」） */
  previewBody?: string;
  /** 折叠隐藏的行数 */
  hiddenLines?: number;
  /** 是否可用快捷键展开/收起 */
  foldable?: boolean;
  /** 无用户覆盖时是否展开（思考/报告默认展开，观察默认收起） */
  defaultExpanded?: boolean;
  /** 工具调用块的执行状态 */
  actionStatus?: "running" | "done" | "error";
  /** 规划块专用：待办列表，有则用 TodoList 渲染 */
  todos?: TodoItemData[];
  /** 执行块专用：工具列表，有则用 ActionItem 渲染 */
  actions?: ActionItemData[];
  /** 浏览器时间线块专用：浏览步骤序列 */
  browserSteps?: BrowserStep[];
  /** 浏览器时间线块专用：focus 关键词 */
  focus?: string[];
  /** 浏览器时间线块专用：本次 explore 汇总 */
  exploreSummary?: {
    factsCount?: number;
    unresolved?: string[];
    summary?: string;
  };
  /** 块起始行（用于滚动计算） */
  lineStart: number;
  /** 块结束行（不含） */
  lineEnd: number;
  /** 经判别模块解析后的渲染类型（可选，无则运行时判别） */
  resolvedType?: ContentBlock["type"];

  // ── 时间戳元数据 ──────────────────────────────────────────────────────────────
  /** user_message 块：用户发送该消息的时刻（Date.now()），未设置则不展示时间戳 */
  sentAt?: number;
  /** response 块：Secbot 响应完成的时刻（Date.now()），0 或未设置表示尚未完成 */
  completedAt?: number;
  /** response 块：从 sentAt 到 completedAt 的耗时（毫秒），由上层计算后注入 */
  durationMs?: number;
}
