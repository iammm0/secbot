import { useEffect, useState, useSyncExternalStore } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { useSidebarStore } from '@/hooks/useSidebarStore'
import { Icon } from '@/components/Icon'
import { emitOpenSettings } from '@/lib/slashCommands'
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
  const { leftOpen, rightOpen } = useSidebarStore()
  const isChat = useRouterState({
    select: (state) => state.location.pathname === '/' || state.location.pathname.startsWith('/session/'),
  })
  const isHome = useRouterState({ select: (state) => state.location.pathname === '/' })
  const activity = useSyncExternalStore(subscribeTaskActivity, getTaskActivity, getTaskActivity)
  const pill = phasePillLabel(activity.phase ?? '', activity.busy)
  const live = activity.busy || activity.phase === 'paused' || activity.phase === 'awaiting_user'

  return (
    <header
      data-tauri-drag-region
      className={`flex h-11 shrink-0 items-center gap-3 bg-bg ${
        chrome.mac ? 'pl-[78px] pr-2' : 'px-2 md:px-3'
      }`}
    >
      {isChat ? (
        <button
          type="button"
          onClick={() => useSidebarStore.setLeftOpen(!leftOpen)}
          aria-label={leftOpen ? '收起侧边栏' : '展开侧边栏'}
          aria-expanded={leftOpen}
          aria-controls="chat-sidebar"
          title={leftOpen ? '收起对话列表' : '展开对话列表'}
          className="shrink-0 rounded p-1.5 text-text-dim hover:bg-hover hover:text-text"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <path d="M9 4v16" />
          </svg>
        </button>
      ) : null}
      <div
        data-tauri-drag-region
        className="h-full min-w-0 flex-1 cursor-default"
        onMouseDown={() => {
          if (!chrome.tauri) return
          void import('@tauri-apps/api/window')
            .then(({ getCurrentWindow }) => getCurrentWindow().startDragging())
            .catch(() => undefined)
        }}
      />
      {!isHome ? (
        <span
          className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] ${
            live ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border text-text-dim'
          }`}
        >
          {pill}
        </span>
      ) : null}
      {isChat && !isHome ? (
        <button
          type="button"
          onClick={() => useSidebarStore.setRightOpen(!rightOpen)}
          aria-label={rightOpen ? '收起右侧栏' : '展开右侧栏'}
          aria-expanded={rightOpen}
          aria-controls="node-sidebar"
          title="节点 / 拓扑 / 终端"
          className="shrink-0 rounded p-1.5 text-text-dim hover:bg-hover hover:text-text"
        >
          <Icon name="hierarchy" size={16} />
        </button>
      ) : null}
      {!isHome ? (
        <button
          type="button"
          onClick={() => emitOpenSettings('model')}
          aria-label="设置"
          title="设置"
          className="shrink-0 rounded p-1.5 text-text-dim hover:bg-hover hover:text-text"
        >
          <Icon name="setting-2" size={16} />
        </button>
      ) : null}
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
