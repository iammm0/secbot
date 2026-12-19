import { describe, expect, it, vi } from 'vitest';
import { runWithWorkflowTracer, WorkflowTracer, wrapLlmWithTrace } from './workflow-trace';

describe('WorkflowTracer', () => {
  it('samples the full prompt for each phase and includes growing tool observations', async () => {
    const events: Array<{ event: string; data: Record<string, unknown> }> = [];
    const tracer = new WorkflowTracer((event, data) => events.push({ event, data }), 'usage');
    const llm = wrapLlmWithTrace({
      model: 'gpt-4o',
      chat: vi.fn().mockResolvedValue('ok'),
      chatStream: vi.fn(),
    });
    try {
      await runWithWorkflowTracer(tracer, async () => {
        await tracer.stage('classify', () => llm.chat([{ role: 'user', content: 'hello' }]));
        await tracer.stage('execute', () =>
          llm.chat([
            { role: 'system', content: 'policy' },
            { role: 'user', content: 'scan host' },
            { role: 'assistant', content: 'observation '.repeat(100) },
            { role: 'user', content: 'continue' },
          ]),
        );
      });
    } finally {
      tracer.finish();
    }
    const samples = events
      .filter((item) => item.event === 'context_usage')
      .map((item) => item.data);
    expect(samples.map((item) => item.stage)).toEqual(['classify', 'execute']);
    expect(samples[1].used_tokens).toBeGreaterThan(samples[0].used_tokens as number);
    expect(samples[1].context_window).toBe(128000);
    const parts = samples[1].parts as Array<{ id: string; tokens: number }>;
    expect(parts.map((part) => part.id)).toEqual(['system', 'conversation', 'user']);
    expect(parts.reduce((total, part) => total + part.tokens, 0)).toBe(samples[1].used_tokens);
  });
  it('records stage durations and bottleneck', async () => {
    const events: Array<{ event: string; data: Record<string, unknown> }> = [];
    const tracer = new WorkflowTracer((event, data) => events.push({ event, data }), 's1');
    await runWithWorkflowTracer(tracer, async () => {
      await tracer.stage('classify', async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
      await tracer.stage('execute', async () => {
        await new Promise((resolve) => setTimeout(resolve, 40));
      });
    });
    const spans = tracer.finish();
    expect(spans.map((span) => span.name)).toEqual(['classify', 'execute']);
    expect(spans.every((span) => span.status === 'ok')).toBe(true);
    const bottleneck = tracer.bottleneck();
    expect(bottleneck?.name).toBe('execute');
    expect(events.some((item) => item.event === 'workflow_summary')).toBe(true);
  });

  it('prefers the longest LLM/tool span over wrapping stages', async () => {
    const inner = {
      model: 'test-model',
      chat: vi.fn().mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 30));
        return 'ok';
      }),
      chatStream: vi.fn(),
    };
    const llm = wrapLlmWithTrace(inner);
    const tracer = new WorkflowTracer(() => undefined, 's-leaf');
    await runWithWorkflowTracer(tracer, async () => {
      await tracer.stage('classify', async () => {
        await llm.chat([{ role: 'user', content: 'hi' }]);
      });
    });
    tracer.finish();
    expect(tracer.bottleneck()?.kind).toBe('llm');
    expect(tracer.bottleneck()?.name).toBe('chat');
  });

  it('wraps LLM chat when a tracer is active', async () => {
    const inner = {
      model: 'test-model',
      chat: vi.fn().mockResolvedValue('ok'),
      chatStream: vi.fn(),
    };
    const llm = wrapLlmWithTrace(inner);
    const events: Array<{ event: string; data: Record<string, unknown> }> = [];
    const tracer = new WorkflowTracer((event, data) => events.push({ event, data }), 's2');
    await runWithWorkflowTracer(tracer, async () => {
      await llm.chat([{ role: 'user', content: 'hi' }]);
    });
    tracer.finish();
    expect(inner.chat).toHaveBeenCalledTimes(1);
    expect(events.some((item) => item.event === 'workflow_trace' && item.data.kind === 'llm')).toBe(
      true,
    );
  });
});
