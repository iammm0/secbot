import { useEffect, useState } from 'react'
import { SettingsPanel } from '@/components/SettingsPanel'
import { SETTINGS_EVENT, SETTINGS_TABS, type SettingsTabId } from '@/lib/slashCommands'

function parseTab(value: unknown): SettingsTabId {
  return typeof value === 'string' && (SETTINGS_TABS as readonly string[]).includes(value)
    ? (value as SettingsTabId)
    : 'model'
}

export function SettingsDrawer() {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<SettingsTabId>('model')

  useEffect(() => {
    const onOpen = (event: Event) => {
      const next = (event as CustomEvent<{ tab?: SettingsTabId }>).detail?.tab
      setTab(parseTab(next))
      setOpen(true)
    }
    window.addEventListener(SETTINGS_EVENT, onOpen)
    return () => window.removeEventListener(SETTINGS_EVENT, onOpen)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[80] flex justify-end">
      <button type="button" aria-label="关闭设置" className="absolute inset-0 bg-overlay" onClick={() => setOpen(false)} />
      <div className="trace-enter relative flex h-full w-[min(920px,100%)] border-l border-border bg-bg shadow-2xl">
        <SettingsPanel tab={tab} onTabChange={setTab} onClose={() => setOpen(false)} />
      </div>
    </div>
  )
}
