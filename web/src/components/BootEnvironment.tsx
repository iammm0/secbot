import { useEffect, useState } from 'react';
import { fetchRuntimeEnvironment, installRuntimeTool } from '@/lib/runtimeTools';

const SKIP_KEY = 'secbot-runtime-skip';
const MIN_SPLASH_MS = 600;
const MAX_SPLASH_MS = 1200;

export function BootEnvironment() {
  const [visible, setVisible] = useState(() => {
    try {
      return sessionStorage.getItem(SKIP_KEY) !== '1';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (!visible) return;

    let cancelled = false;
    const started = Date.now();

    const finish = () => {
      if (cancelled) return;
      try {
        sessionStorage.setItem(SKIP_KEY, '1');
      } catch {
        // ignore storage errors
      }
      setVisible(false);
    };

    const maxTimer = window.setTimeout(finish, MAX_SPLASH_MS);

    void (async () => {
      try {
        const report = await fetchRuntimeEnvironment();
        const wait = Math.max(0, MIN_SPLASH_MS - (Date.now() - started));
        window.setTimeout(finish, wait);

        if (!report.ready) {
          for (const tool of report.tools.filter(
            (item) => !item.installed && item.kind !== 'optional',
          )) {
            await installRuntimeTool(tool.id).catch(() => undefined);
          }
        }
      } catch {
        const wait = Math.max(0, MIN_SPLASH_MS - (Date.now() - started));
        window.setTimeout(finish, wait);
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(maxTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      data-tauri-drag-region
      className="fixed inset-0 z-[80] flex select-none items-center justify-center bg-bg"
    >
      <img
        src="/secbot-icon.png"
        alt="Secbot"
        draggable={false}
        className="pointer-events-none h-24 w-24 object-contain"
      />
    </div>
  );
}
