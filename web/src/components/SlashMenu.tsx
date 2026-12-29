import type { SlashCommand } from '@/lib/slashCommands'

interface Props {
  commands: SlashCommand[]
  selectedIndex: number
  onSelect: (command: SlashCommand) => void
}

export function SlashMenu({ commands, selectedIndex, onSelect }: Props) {
  if (commands.length === 0) return null

  return (
    <div className="absolute bottom-full left-0 right-0 z-20 mb-2 overflow-hidden rounded-2xl border border-border bg-popover p-1.5 shadow-xl animate-fade-in-up">
      <div className="max-h-64 overflow-y-auto space-y-0.5">
        {commands.map((command, index) => {
          const selected = index === selectedIndex
          return (
            <button
              key={command.slash}
              type="button"
              onMouseDown={event => {
                event.preventDefault()
                onSelect(command)
              }}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                selected ? 'bg-hover text-text' : 'text-text-dim hover:bg-hover/70 hover:text-text'
              }`}
            >
              <span className="w-32 shrink-0 font-mono text-xs font-medium text-text">
                {command.slash}
              </span>
              <span className="min-w-0 truncate text-xs text-text-dim">{command.title}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
