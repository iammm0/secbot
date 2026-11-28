import type { StreamTimelineItem } from '@/lib/types'
import { presentTimeline } from '@/lib/presentTimeline'
import { ActionBlock } from './ActionBlock'
import { BlockRouter } from './BlockRouter'

export function TimelineList({ items }: { items: StreamTimelineItem[] }) {
  const rows = presentTimeline(items)
  return (
    <div className="space-y-0.5">
      {rows.map((row) =>
        row.item.type === 'action' ? (
          <ActionBlock key={row.item.id} item={row.item} observation={row.observation} />
        ) : (
          <BlockRouter key={row.item.id} item={row.item} />
        ),
      )}
    </div>
  )
}
