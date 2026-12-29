import { useState } from 'react'
import type { StreamTimelineItem } from '@/lib/types'
import { MarkdownBody } from '@/components/MarkdownBody'
import { MessageActions } from '@/components/MessageActions'

interface Props { item: StreamTimelineItem }

export function ReportBlock({ item }: Props) {
  const [expanded, setExpanded] = useState(true)

  return (
    <MessageActions
      content={item.body}
      quoteLabel="Secbot"
      blockId={item.id}
      className="trace-enter pb-2"
    >
      <div className="overflow-hidden rounded-2xl border border-border bg-bg-card shadow-sm">
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="flex w-full items-center gap-2 border-b border-border/80 bg-hover/50 px-4 py-2.5 text-left transition-colors hover:bg-hover"
        >
          <span className="h-2 w-2 rounded-full bg-primary" />
          <span className="text-xs font-semibold text-text">安全报告</span>
          <svg
            width="13"
            height="13"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className={`ml-auto text-text-dim transition-transform duration-200 ${expanded ? 'rotate-90' : ''}`}
          >
            <path
              d="M6.25 4.25L10 8L6.25 11.75"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        {expanded ? (
          <div className="px-5 py-4">
            <MarkdownBody>{item.body}</MarkdownBody>
          </div>
        ) : null}
      </div>
    </MessageActions>
  )
}
