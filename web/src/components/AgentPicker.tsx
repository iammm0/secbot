import { useEffect, useRef, useState } from 'react'
import { Icon } from '@/components/Icon'
import { AGENT_CHANGED_EVENT, getPreferredAgent, setPreferredAgent } from '@/hooks/useChat'

const AGENTS = [
  { id: 'hackbot', name: 'Hackbot', hint: '敏感操作需批准' },
  { id: 'superhackbot', name: 'SuperHackbot', hint: '完全自动' },
] as const

export function AgentPicker({ disabled = false }: { disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const [agent, setAgent] = useState(getPreferredAgent)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const sync = () => setAgent(getPreferredAgent())
    window.addEventListener(AGENT_CHANGED_EVENT, sync)
    return () => window.removeEventListener(AGENT_CHANGED_EVENT, sync)
  }, [])

  useEffect(() => {
    if (!open) return
    const onDoc = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const current = AGENTS.find((item) => item.id === agent) ?? AGENTS[0]

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        className={`inline-flex max-w-[9.5rem] items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] transition-colors ${
          open
            ? 'border-primary/50 bg-primary/10 text-primary'
            : 'border-border bg-hover/80 text-text-dim hover:border-primary/30 hover:text-text'
        } disabled:opacity-50`}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="truncate">{current.name}</span>
        <Icon name="arrow-down-01" size={10} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? (
        <div className="absolute bottom-full left-0 z-50 mb-2 w-56 overflow-hidden rounded-xl border border-border bg-popover shadow-xl">
          <div className="border-b border-border px-3 py-2 text-[10px] uppercase tracking-wider text-text-dim">智能体</div>
          <div role="listbox" className="py-1">
            {AGENTS.map((item) => {
              const active = item.id === agent
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    setPreferredAgent(item.id)
                    setAgent(item.id)
                    setOpen(false)
                  }}
                  className={`flex w-full flex-col px-3 py-2 text-left transition-colors ${
                    active ? 'bg-primary/10 text-primary' : 'text-text-dim hover:bg-hover hover:text-text'
                  }`}
                >
                  <span className="font-mono text-xs">{item.name}</span>
                  <span className="text-[10px] text-text-dim">{item.hint}</span>
                </button>
              )
            })}
          </div>
        </div>
      ) : null}
    </div>
  )
}
