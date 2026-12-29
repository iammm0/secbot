import type { MessageEditTarget } from '@/lib/chatResubmit'
import type { HistoryItem, StreamState } from '@/lib/types'

export const HISTORY_PREFIX = 'secbot-history-'
export const HISTORY_TTL_MS = 5 * 60 * 1000

export const initialStreamState: StreamState = {
  phase: '',
  detail: '',
  planning: null,
  thought: null,
  thoughtChunks: new Map(),
  actions: [],
  content: '',
  report: '',
  error: null,
  response: null,
  timeline: [],
  contextUsage: null,
}

export function resetStreamState(prev?: StreamState | null): StreamState {
  return {
    ...initialStreamState,
    thoughtChunks: new Map(),
    actions: [],
    timeline: [],
    contextUsage: prev?.contextUsage ?? null,
  }
}

export function applyMessageEdit(
  state: StreamState,
  target: MessageEditTarget,
  text: string,
  previous: string,
): StreamState {
  if (target.role === 'user') return { ...state, currentUserMessage: text }
  const replacesResponse =
    target.blockId === 'final-summary' ||
    target.blockId?.startsWith('persisted-final') ||
    state.response === previous
  return {
    ...state,
    response: replacesResponse ? text : state.response,
    report: target.blockId === 'report' || state.report === previous ? text : state.report,
    timeline: state.timeline.map((block) =>
      block.id === target.blockId ? { ...block, body: text } : block,
    ),
  }
}

export function loadHistory(sessionId: string): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_PREFIX + sessionId)
    if (!raw) return []
    const parsed = JSON.parse(raw) as { savedAt?: number; items?: HistoryItem[] } | HistoryItem[]
    const items = Array.isArray(parsed) ? parsed : parsed.items
    const savedAt = Array.isArray(parsed) ? 0 : parsed.savedAt
    if (savedAt && Date.now() - savedAt > HISTORY_TTL_MS) return []
    if (!Array.isArray(items)) return []
    for (const item of items) {
      if (item.streamState) item.streamState.thoughtChunks = new Map()
    }
    return items.filter((item) => {
      const state = item.streamState
      return Boolean(
        state?.timeline?.length ||
          state?.response?.trim() ||
          state?.report?.trim() ||
          state?.error,
      )
    })
  } catch {
    return []
  }
}

export function saveHistory(sessionId: string, history: HistoryItem[]): void {
  const serializable = history.map((item) => ({
    ...item,
    streamState: { ...item.streamState, thoughtChunks: {} },
  }))
  try {
    localStorage.setItem(
      HISTORY_PREFIX + sessionId,
      JSON.stringify({ savedAt: Date.now(), items: serializable }),
    )
  } catch {
    try {
      const compact = serializable.map((item) => ({
        ...item,
        streamState: {
          ...item.streamState,
          actions: [],
          timeline: (item.streamState.timeline ?? []).map((block) => ({
            ...block,
            result: undefined,
            body: (block.body ?? '').slice(0, 4000),
          })),
        },
      }))
      localStorage.setItem(
        HISTORY_PREFIX + sessionId,
        JSON.stringify({ savedAt: Date.now(), items: compact }),
      )
    } catch {
      /* quota exceeded — ignore */
    }
  }
}
