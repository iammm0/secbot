import type { StreamTimelineItem } from '@/lib/types'

export interface TimelineRow {
  item: StreamTimelineItem
  observation?: StreamTimelineItem
}

/** Pair each tool call with the observation that follows it. Timeline data stays unchanged. */
export function presentTimeline(items: StreamTimelineItem[]): TimelineRow[] {
  const rows: TimelineRow[] = []
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]
    const next = items[index + 1]
    if (item.type === 'action' && next?.type === 'observation') {
      rows.push({ item, observation: next })
      index += 1
      continue
    }
    rows.push({ item })
  }
  return rows
}
