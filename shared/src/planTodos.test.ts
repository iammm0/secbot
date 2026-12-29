import { describe, expect, it } from 'vitest';
import {
  failureEnding,
  mergePlanTodos,
  normalizePlanStatus,
  normalizePlanTodos,
  settlePlanTodos,
  withPlanTodos,
  withSettledPlan,
} from './planTodos.js';

describe('shared planTodos helpers', () => {
  it('normalizes English and Chinese status aliases', () => {
    expect(normalizePlanStatus('done')).toBe('completed');
    expect(normalizePlanStatus('完成')).toBe('completed');
    expect(normalizePlanStatus('running')).toBe('in_progress');
    expect(normalizePlanStatus('超时')).toBe('timed_out');
    expect(normalizePlanStatus('failure')).toBe('failed');
    expect(normalizePlanStatus('canceled')).toBe('cancelled');
    expect(normalizePlanStatus('暂停')).toBe('paused');
    expect(normalizePlanStatus('unknown_status')).toBe('pending');
  });

  it('normalizes raw todo arrays and filters invalid entries', () => {
    expect(
      normalizePlanTodos([
        { id: '1', content: 'Scan ports', status: 'running' },
        { id: '2', content: '   ' },
        null,
      ]),
    ).toEqual([{ id: '1', content: 'Scan ports', status: 'in_progress' }]);
  });

  it('merges todos by id and settles unfinished items on completion/failure', () => {
    const base = [
      { id: 'a', content: 'Step A', status: 'in_progress' },
      { id: 'b', content: 'Step B', status: 'pending' },
    ];
    const merged = mergePlanTodos(base, [{ id: 'a', content: 'Step A', status: 'completed' }]);
    expect(merged).toEqual([
      { id: 'a', content: 'Step A', status: 'completed' },
      { id: 'b', content: 'Step B', status: 'pending' },
    ]);

    expect(settlePlanTodos(base, 'success').map((t) => t.status)).toEqual([
      'completed',
      'completed',
    ]);
    expect(settlePlanTodos(base, 'timed_out').map((t) => t.status)).toEqual([
      'timed_out',
      'pending',
    ]);
    expect(failureEnding('Request ETIMEDOUT after 30s')).toBe('timed_out');
    expect(failureEnding('Connection refused')).toBe('failed');
  });

  it('updates and settles planning blocks inside stream state', () => {
    const state = {
      planning: {
        content: 'Plan',
        todos: [{ id: 't1', content: 'Recon', status: 'pending' }],
      },
      timeline: [
        {
          type: 'planning',
          todos: [{ id: 't1', content: 'Recon', status: 'pending' }],
        },
      ],
    };

    const updated = withPlanTodos(state, [{ id: 't1', content: 'Recon', status: 'in_progress' }]);
    expect(updated.planning?.todos[0].status).toBe('in_progress');
    expect(updated.timeline[0].todos?.[0].status).toBe('in_progress');

    const settled = withSettledPlan(updated, 'paused');
    expect(settled.planning?.todos[0].status).toBe('paused');
    expect(settled.timeline[0].todos?.[0].status).toBe('paused');
  });
});
