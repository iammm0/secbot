import { InitQuote } from '@/components/InitQuote'
import { WORKBENCH_EXAMPLES, WORKBENCH_KICKER, WORKBENCH_LEAD, WORKBENCH_TITLE } from '@/lib/copy'

interface Props {
  seed?: string
  onExample?: (prompt: string) => void
}

export function WorkbenchEmpty({ seed, onExample }: Props) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-2 text-center">
      <div className="text-[11px] uppercase tracking-[0.18em] text-text-dim">{WORKBENCH_KICKER}</div>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-text">{WORKBENCH_TITLE}</h1>
      <p className="mt-3 max-w-lg text-sm leading-6 text-text-dim">{WORKBENCH_LEAD}</p>
      {onExample ? (
        <div className="mt-6 flex w-full flex-col gap-2 sm:flex-row">
          {WORKBENCH_EXAMPLES.map((example) => (
            <button
              key={example.id}
              type="button"
              onClick={() => onExample(example.prompt)}
              className="flex-1 rounded-xl border border-border bg-bg-card px-3 py-3 text-left text-[13px] text-text transition-colors hover:border-primary/30 hover:bg-hover"
            >
              {example.label}
            </button>
          ))}
        </div>
      ) : null}
      <InitQuote seed={seed} className="mt-8 opacity-70" />
    </div>
  )
}
