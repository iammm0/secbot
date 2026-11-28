import type { StreamTimelineItem } from '@/lib/types'
import { TraceBlock } from './TraceBlock'

interface Props { item: StreamTimelineItem }

export function BrowserTimelineBlock({ item }: Props) {
  const steps = item.browserSteps ?? []
  const lastKind = steps[steps.length - 1]?.kind
  const running = lastKind === 'start' || lastKind === 'action_start' || lastKind === 'thought'
  const headline = item.exploreSummary?.summary || `${steps.length} 步`

  return (
    <TraceBlock
      kind="探索"
      label={item.focus?.[0]}
      detail={headline}
      status={running ? 'running' : 'done'}
      defaultOpen={running}
    >
      <div className="space-y-1">
        {steps.map((step, i) => (
          <div key={i} className="flex flex-col gap-0.5 text-xs font-mono">
            <div className="flex items-center gap-2">
              <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                step.kind === 'end' ? 'bg-primary' :
                step.ok === false ? 'bg-error' :
                step.kind === 'action_start' ? 'bg-warning' : 'bg-text-dim/50'
              }`} />
              <span className="text-text-dim">{step.tool ?? step.kind}</span>
              {step.target && <span className="text-text truncate max-w-[300px]">{step.target}</span>}
            </div>
            {step.detail && (
              <div className="ml-4 text-text-dim/70 truncate max-w-[500px]">{step.detail}</div>
            )}
          </div>
        ))}
      </div>
      {item.exploreSummary && (
        <div className="mt-2 text-xs text-text-dim">
          已补充 {item.exploreSummary.factsCount} 条事实
          {item.exploreSummary.summary && <span> · {item.exploreSummary.summary}</span>}
        </div>
      )}
    </TraceBlock>
  )
}
