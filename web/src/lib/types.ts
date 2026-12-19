export interface SSEEvent {
  event: string
  data: Record<string, unknown>
}

export type ChatMode = 'agent'

export interface ChatRequest {
  message: string
  session_id?: string
  mode?: ChatMode
  agent?: string
  model?: string | null
  resume?: boolean
  resume_from?: string
  client_shell?: {
    platform?: string
    shell?: string
    comspec?: string
    terminal_profile?: string
  }
}

export type TimelineItemType =
  | 'thought'
  | 'action'
  | 'observation'
  | 'final'
  | 'planning'
  | 'browser_event'

export interface BrowserStep {
  index: number
  kind: 'start' | 'thought' | 'action_start' | 'action_result' | 'action_error' | 'sensitive_denied' | 'end'
  tool?: string
  target?: string
  detail?: string
  ok?: boolean
  ts: number
}

export interface ToolProgressSnapshot {
  status: 'running' | 'quiet' | 'possibly_stuck' | 'done' | 'failed' | 'timed_out'
  phase?: string
  progress?: number
  elapsedMs?: number
  lastOutputAgeMs?: number
  message?: string
  hint?: string
  command?: string
  raw?: string
  receivedAt: number
}

export interface StreamTimelineItem {
  id: string
  type: TimelineItemType
  title: string
  body: string
  todos?: Array<{ id?: string; content: string; status?: string }>
  planScope?: 'master' | 'adaptive'
  iteration?: number
  tool?: string
  success?: boolean
  error?: string
  result?: unknown
  status?: 'running' | 'done'
  progress?: ToolProgressSnapshot
  params?: Record<string, unknown>
  viewType?: 'raw' | 'summary'
  browserSteps?: BrowserStep[]
  focus?: string[]
  exploreSummary?: { factsCount?: number; unresolved?: string[]; summary?: string }
}

export interface ContextUsagePart {
  id: string
  label: string
  tokens: number
}

export interface ContextUsageCheckpoint {
  model: string | null
  contextWindow: number
  promptBudget: number
  usedTokens: number
  reservedTokens: number
  ratio: number
  focus: string[]
  pinned: number
  parts: ContextUsagePart[]
  updatedAt: number
  stage?: string
}

export interface ContextUsageSnapshot extends ContextUsageCheckpoint {
  checkpoints?: ContextUsageCheckpoint[]
}

export interface StreamState {
  phase: string
  detail: string
  planning: { content: string; todos: Array<{ id?: string; content: string; status?: string }> } | null
  thought: { iteration: number; content: string } | null
  thoughtChunks: Map<string, string>
  actions: Array<{ tool: string; params: Record<string, unknown>; result?: unknown; error?: string; success?: boolean; viewType?: 'raw' | 'summary' }>
  content: string
  report: string
  error: string | null
  response: string | null
  timeline: StreamTimelineItem[]
  contextUsage: ContextUsageSnapshot | null
  currentUserMessage?: string
  paused?: boolean
}

export interface HistoryItem {
  id?: string
  conversationId?: number
  userMessage: string
  sentAt: number
  streamState: StreamState
  completedAt: number | null
  paused?: boolean
}

export interface HitlConfirmRequest {
  request_id: string
  kind: string
  tool: string
  params: Record<string, unknown>
  risk_summary: string
  session_id?: string
}

export interface HitlUserInputOption {
  id: string
  label: string
}

export interface HitlUserInputRequest {
  request_id: string
  prompt: string
  input_type: 'single_select' | 'multi_select' | 'text'
  options: HitlUserInputOption[]
  allow_free_text: boolean
  session_id?: string
}

export type HitlPending =
  | { kind: 'confirm'; request: HitlConfirmRequest }
  | { kind: 'user_input'; request: HitlUserInputRequest }
