import { useEffect, useState, useSyncExternalStore } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { useSessionStore } from '@/hooks/useSessionStore'
import { DEFAULT_SESSION_LABEL } from '@/lib/copy'
import { isTauriRuntime } from '@/lib/tauri'
import { phasePillLabel } from '@/lib/phaseRail'
import { getTaskActivity, subscribeTaskActivity } from '@/lib/taskActivity'

function useDesktopChrome() {
  const tauri = isTauriRuntime()
  const mac = tauri && /mac/i.test(navigator.userAgent)
  return { tauri, mac, controls: tauri && !mac }
}

export function TitleBar() {
  const chrome = useDesktopChrome()
  const activity = useSyncExternalStore(subscribeTaskActivity, getTaskActivity, getTaskActivity)
  const sessionId = useRouterState({
    select: (state) => state.location.pathname.match(/^\/session\/([^/]+)/)?.[1] ?? '',
  })
  const { sessions } = useSessionStore()
  const session = sessions.find((item) => item.id === sessionId)
  const sessionLabel =
    session && session.label && session.label !== DEFAULT_SESSION_LABEL && session.label !== '新对话'
      ? session.label
      : sessionId
        ? '新对话'
        : '工作台'
  const pill = phasePillLabel(activity.phase ?? '', activity.busy)
  const live = activity.busy || activity.phase === 'paused' || activity.phase === 'awaiting_user'

  return (
    <header
      className={`flex h-11 shrink-0 items-center gap-3 border-b border-border bg-bg ${
        chrome.mac ? 'pl-[78px] pr-2' : 'pl-12 pr-2 md:pl-3'
      }`}
    >
      <div data-tauri-drag-region className="flex min-w-0 flex-1 items-center gap-3">
        <span data-tauri-drag-region className="shrink-0 text-[13px] font-semibold tracking-wide text-text">
          Secbot
        </span>
        <span data-tauri-drag-region className="min-w-0 truncate text-[13px] text-text-dim">
          {sessionLabel}
        </span>
        <span
          className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] ${
            live ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border text-text-dim'
          }`}
        >
          {pill}
        </span>
      </div>
      {chrome.controls ? <WindowControls /> : null}
    </header>
  )
}

function WindowControls() {
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    let unlisten: (() => void) | undefined
    let cancelled = false
    void (async () => {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      const win = getCurrentWindow()
      if (!cancelled) setMaximized(await win.isMaximized())
      unlisten = await win.onResized(async () => {
        setMaximized(await win.isMaximized())
      })
    })()
    return () => {
      cancelled = true
      unlisten?.()
    }
  }, [])

  const run = (action: 'minimize' | 'toggle' | 'close') => {
    void (async () => {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      const win = getCurrentWindow()
      if (action === 'minimize') await win.minimize()
      else if (action === 'toggle') await win.toggleMaximize()
      else await win.close()
    })()
  }

  return (
    <div className="flex items-center">
      <button type="button" aria-label="最小化" onClick={() => run('minimize')} className="grid h-7 w-9 place-items-center text-text-dim hover:bg-hover hover:text-text">
        <span className="text-sm leading-none">–</span>
      </button>
      <button type="button" aria-label={maximized ? '还原' : '最大化'} onClick={() => run('toggle')} className="grid h-7 w-9 place-items-center text-text-dim hover:bg-hover hover:text-text">
        <span className="text-[11px] leading-none">{maximized ? '❐' : '□'}</span>
      </button>
      <button type="button" aria-label="关闭" onClick={() => run('close')} className="grid h-7 w-9 place-items-center text-text-dim hover:bg-error hover:text-white">
        <span className="text-sm leading-none">×</span>
      </button>
    </div>
  )
}
