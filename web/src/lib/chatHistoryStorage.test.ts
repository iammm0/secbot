import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyMessageEdit,
  HISTORY_PREFIX,
  HISTORY_TTL_MS,
  initialStreamState,
  loadHistory,
  resetStreamState,
  saveHistory,
} from './chatHistoryStorage'
import type { HistoryItem } from './types'

function makeMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v)
    },
    removeItem: (k: string) => {
      store.delete(k)
    },
    clear: () => store.clear(),
    _store: store,
  }
}

describe('web chatHistoryStorage', () => {
  let storage: ReturnType<typeof makeMemoryStorage>

  beforeEach(() => {
    storage = makeMemoryStorage()
    vi.stubGlobal('localStorage', storage)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('preserves contextUsage across resetStreamState', () => {
    const ctx = {
      model: 'gpt-test',
      contextWindow: 128000,
      promptBudget: 64000,
      usedTokens: 1000,
      reservedTokens: 2000,
      ratio: 0.01,
      focus: [],
      pinned: 0,
      parts: [],
      updatedAt: 100,
    }
    const next = resetStreamState({ ...initialStreamState, response: 'old', contextUsage: ctx })
    expect(next.response).toBeNull()
    expect(next.contextUsage).toEqual(ctx)
  })

  it('applies user and assistant message edits accurately', () => {
    const state = {
      ...initialStreamState,
      currentUserMessage: 'orig user',
      response: 'orig reply',
      timeline: [{ id: 'final-summary', type: 'final' as const, title: '回复', body: 'orig reply', status: 'done' as const }],
    }
    expect(
      applyMessageEdit(state, { turnKey: 't1', role: 'user', conversationId: 1 }, 'new user', 'orig user').currentUserMessage,
    ).toBe('new user')

    const edited = applyMessageEdit(
      state,
      { turnKey: 't1', role: 'assistant', conversationId: 1, blockId: 'final-summary' },
      'new reply',
      'orig reply',
    )
    expect(edited.response).toBe('new reply')
    expect(edited.timeline[0].body).toBe('new reply')
  })

  it('saves and loads history while expiring stale entries', () => {
    const item: HistoryItem = {
      userMessage: 'hi',
      sentAt: 1000,
      completedAt: 1100,
      streamState: { ...initialStreamState, response: 'hello' },
    }
    saveHistory('s1', [item])
    const loaded = loadHistory('s1')
    expect(loaded).toHaveLength(1)
    expect(loaded[0].streamState.response).toBe('hello')
    expect(loaded[0].streamState.thoughtChunks).toBeInstanceOf(Map)

    storage._store.set(
      `${HISTORY_PREFIX}s-expired`,
      JSON.stringify({ savedAt: Date.now() - HISTORY_TTL_MS - 1000, items: [item] }),
    )
    expect(loadHistory('s-expired')).toEqual([])
  })
})
