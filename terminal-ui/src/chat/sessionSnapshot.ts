import type { ChatMode, StreamState } from './types.js';

/** 已完成的一轮对话（用户消息 + 完整 Secbot 响应） */
export interface HistoryItem {
  /** 用户发送的消息文本 */
  userMessage: string;
  /** 用户发送时刻（Date.now()） */
  sentAt: number;
  /** Secbot 响应的完整流状态快照 */
  streamState: StreamState;
  /** 流式响应完成时刻（Date.now()），0 表示异常中断 / 暂停 */
  completedAt: number;
  /** 该轮请求使用的模式（旧历史缺省按 agent） */
  chatMode?: ChatMode;
  /** 运行中被用户暂停，可继续原任务 */
  paused?: boolean;
}

export interface ChatSessionSnapshot {
  history: HistoryItem[];
  streamState: StreamState;
  currentUserMessage: string;
  currentSentAt: number;
  currentCompletedAt: number;
  apiOutput: string | null;
  /** 当前轮请求使用的模式（用于 ask 下去重等） */
  currentRoundChatMode: ChatMode;
}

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
};

export function resetStreamState(prev?: StreamState | null): StreamState {
  /** 跨轮保留 contextUsage，让右下角上下文存量在两轮之间不闪烁 */
  return {
    ...initialStreamState,
    thoughtChunks: new Map(),
    actions: [],
    timeline: [],
    contextUsage: prev?.contextUsage ?? null,
  };
}

export function cloneStreamState(s: StreamState): StreamState {
  return {
    ...s,
    thoughtChunks: new Map(s.thoughtChunks),
    actions: s.actions.map((a) => ({ ...a })),
    timeline: s.timeline.map((t) => ({
      ...t,
      ...(t.todos ? { todos: t.todos.map((x) => ({ ...x })) } : {}),
      ...(t.browserSteps ? { browserSteps: t.browserSteps.map((x) => ({ ...x })) } : {}),
    })),
    planning: s.planning
      ? {
          ...s.planning,
          todos: s.planning.todos.map((x) => ({ ...x })),
        }
      : null,
  };
}

export function cloneHistory(items: HistoryItem[]): HistoryItem[] {
  return items.map((h) => ({
    ...h,
    streamState: cloneStreamState(h.streamState),
  }));
}

export function takeSnapshot(
  history: HistoryItem[],
  streamState: StreamState,
  currentUserMessage: string,
  currentSentAt: number,
  currentCompletedAt: number,
  apiOutput: string | null,
  currentRoundChatMode: ChatMode,
): ChatSessionSnapshot {
  return {
    history: cloneHistory(history),
    streamState: cloneStreamState(streamState),
    currentUserMessage,
    currentSentAt,
    currentCompletedAt,
    apiOutput,
    currentRoundChatMode,
  };
}
