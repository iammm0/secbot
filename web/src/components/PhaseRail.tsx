import { formatElapsed } from '@/lib/formatElapsed'
import { PHASE_STAGES, resolvePhaseIndex } from '@/lib/phaseRail'

interface Props {
  phase?: string
  timeline?: Array<{ type: string }>
  hasReport?: boolean
  elapsedMs?: number
  busy?: boolean
  paused?: boolean
  awaiting?: boolean
}

export function PhaseRail({
  phase = '',
  timeline = [],
  hasReport = false,
  elapsedMs = 0,
  busy = false,
  paused = false,
  awaiting = false,
}: Props) {
  const hold = paused || awaiting
  const index = resolvePhaseIndex(phase, timeline, hasReport, busy || hold)
  if (index < 0 && !busy && !hold) return null

  const current = hasReport ? PHASE_STAGES.length : Math.max(index, 0)
  const note = awaiting ? '等待确认' : paused ? '已暂停' : ''

  return (
    <div className="flex items-center gap-4 border-b border-border bg-bg px-4 py-2">
      <ol className="flex min-w-0 flex-1 items-center">
        {PHASE_STAGES.map((stage, stageIndex) => {
          const done = stageIndex < current || hasReport
          const active = !hasReport && stageIndex === current
          return (
            <li key={stage.id} className="flex min-w-0 flex-1 items-center gap-2">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  active
                    ? hold
                      ? 'bg-warning'
                      : 'bg-primary phase-pulse'
                    : done
                      ? 'bg-primary'
                      : 'bg-border'
                }`}
              />
              <span
                className={`shrink-0 text-[12px] ${
                  active ? (hold ? 'text-warning' : 'text-text') : done ? 'text-text-dim' : 'text-text-dim/50'
                }`}
              >
                {stage.label}
              </span>
              {stageIndex < PHASE_STAGES.length - 1 ? (
                <span className={`mx-2 h-px min-w-3 flex-1 ${done ? 'bg-primary/50' : 'bg-border'}`} />
              ) : null}
            </li>
          )
        })}
      </ol>
      <div className="flex shrink-0 items-center gap-2 text-[11px] text-text-dim">
        {note ? <span className="text-warning">{note}</span> : null}
        {elapsedMs > 0 ? <span className="tabular-nums">{formatElapsed(elapsedMs)}</span> : null}
      </div>
    </div>
  )
}
