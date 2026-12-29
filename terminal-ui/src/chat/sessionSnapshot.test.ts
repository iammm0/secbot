import { describe, expect, it } from 'vitest';
import {
  cloneStreamState,
  initialStreamState,
  resetStreamState,
  takeSnapshot,
} from './sessionSnapshot.js';
import type { StreamState } from './types.js';

describe('TUI sessionSnapshot helpers', () => {
  it('deep-clones stream state so mutations do not leak across sessions', () => {
    const original: StreamState = {
      ...initialStreamState,
      thoughtChunks: new Map([['step-1', 'thinking']]),
      actions: [{ tool: 'nmap', params: { target: '127.0.0.1' }, success: false }],
      planning: {
        content: 'Plan',
        todos: [{ id: 't1', content: 'Scan', status: 'pending' }],
      },
      timeline: [
        {
          id: 'b1',
          type: 'planning',
          title: 'Plan',
          body: 'Plan',
          status: 'running',
          todos: [{ id: 't1', content: 'Scan', status: 'pending' }],
          browserSteps: [{ index: 1, kind: 'action_start', tool: 'browser_session', ts: 1000 }],
        },
      ],
    };

    const cloned = cloneStreamState(original);
    cloned.thoughtChunks.set('step-1', 'mutated');
    cloned.actions[0].success = true;
    cloned.planning!.todos[0].status = 'completed';
    cloned.timeline[0].todos![0].status = 'completed';
    cloned.timeline[0].browserSteps![0].kind = 'action_error';

    expect(original.thoughtChunks.get('step-1')).toBe('thinking');
    expect(original.actions[0].success).toBe(false);
    expect(original.planning?.todos[0].status).toBe('pending');
    expect(original.timeline[0].todos?.[0].status).toBe('pending');
    expect(original.timeline[0].browserSteps?.[0].kind).toBe('action_start');
  });

  it('captures isolated session snapshots and preserves contextUsage on reset', () => {
    const ctx = {
      model: 'claude-test',
      contextWindow: 200000,
      promptBudget: 120000,
      usedTokens: 4200,
      reservedTokens: 8000,
      ratio: 0.021,
      focus: ['recon'],
      pinned: 1,
      parts: [],
      updatedAt: 999,
    };
    const state: StreamState = { ...initialStreamState, response: 'done', contextUsage: ctx };
    const snap = takeSnapshot([], state, 'scan target', 100, 200, null, 'agent');
    expect(snap.currentUserMessage).toBe('scan target');
    expect(snap.streamState.response).toBe('done');

    const reset = resetStreamState(state);
    expect(reset.response).toBeNull();
    expect(reset.contextUsage).toEqual(ctx);
  });
});
