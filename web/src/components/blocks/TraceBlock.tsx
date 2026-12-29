import { Children, useState, type ReactNode } from 'react'

interface Props {
  kind: string
  label?: string
  detail?: string
  detailClassName?: string
  status?: 'running' | 'done'
  success?: boolean
  defaultOpen?: boolean
  children?: ReactNode
}

/** One left-aligned step, in a clean ChatGPT / Codex trace rhythm. */
export function TraceBlock({
  kind,
  label,
  detail,
  detailClassName,
  status = 'done',
  success = true,
  defaultOpen = true,
  children,
}: Props) {
  const [open, setOpen] = useState(defaultOpen)
  const running = status === 'running'
  const failed = !running && success === false
  const hasBody = Children.toArray(children).length > 0
  const aside = running ? (detail || '进行中') : open && hasBody ? undefined : detail

  return (
    <div className={running ? 'trace-running' : 'trace-enter'}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="group flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors duration-150 hover:bg-hover"
        aria-expanded={open}
      >
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            running
              ? 'animate-pulse bg-primary'
              : failed
                ? 'bg-error'
                : 'bg-text-dim/45 group-hover:bg-text-dim'
          }`}
        />
        <span className="shrink-0 text-xs font-medium text-text-dim group-hover:text-text">
          {kind}
        </span>
        {label ? (
          <span className="shrink-0 rounded-md bg-hover px-1.5 py-0.5 font-mono text-[11px] text-text">
            {label}
          </span>
        ) : null}
        {aside ? (
          <span
            className={`min-w-0 flex-1 truncate text-xs ${
              failed ? 'text-error' : detailClassName || 'text-text-dim/85'
            }`}
          >
            {aside}
          </span>
        ) : null}
        {hasBody ? (
          <svg
            width="12"
            height="12"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className={`ml-auto shrink-0 text-text-dim/60 transition-transform duration-200 ease-out group-hover:text-text-dim ${
              open ? 'rotate-90' : ''
            }`}
          >
            <path
              d="M6.25 4.25L10 8L6.25 11.75"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : null}
      </button>
      <div
        className={`grid transition-[grid-template-rows] duration-200 ease-out ${
          open && hasBody ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
      >
        <div className="overflow-hidden" hidden={!open || !hasBody}>
          {hasBody ? (
            <div className="mt-1 mb-1.5 ml-3 rounded-xl border border-border/80 bg-bg-card/60 px-3.5 py-2.5">
              {children}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
