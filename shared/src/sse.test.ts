import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  connectSSEStream,
  normalizeSSEText,
  parseSSEPayload,
  parseSSESegment,
  type SharedSSEEvent,
} from './sse.js';

describe('shared SSE parser & stream client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes CRLF and parses single/multi-line SSE segments', () => {
    expect(normalizeSSEText('event: phase\r\ndata: {"a":1}\r\n\r\n')).toBe(
      'event: phase\ndata: {"a":1}\n\n',
    );
    expect(parseSSESegment('event: thought_chunk\ndata: {"text":"hi"}')).toEqual({
      event: 'thought_chunk',
      data: '{"text":"hi"}',
    });
    expect(parseSSESegment('data: line1\ndata: line2')).toEqual({
      event: 'message',
      data: 'line1\nline2',
    });
    expect(parseSSESegment(': keep-alive comment')).toBeNull();
  });

  it('parses JSON objects, primitives, and raw text payloads safely', () => {
    expect(parseSSEPayload('{"ok":true}')).toEqual({ ok: true });
    expect(parseSSEPayload('[1,2]')).toEqual({ value: [1, 2] });
    expect(parseSSEPayload('not-json')).toEqual({ raw: 'not-json' });
  });

  it('reassembles split chunks and fires onDone once', async () => {
    const encoder = new TextEncoder();
    const chunks = [
      encoder.encode('event: phase\r\ndata: {"phase":"pla'),
      encoder.encode('nning"}\r\n\r\nevent: done\r\ndata: {}\r\n\r\n'),
    ];
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(stream, { status: 200 })),
    );

    const events: SharedSSEEvent[] = [];
    let doneCount = 0;

    await new Promise<void>((resolve, reject) => {
      connectSSEStream({
        url: 'http://127.0.0.1:8000/api/chat',
        body: { message: 'hello' },
        connectionTimeoutMs: 5000,
        readStallTimeoutMs: 5000,
        callbacks: {
          onEvent: (ev) => events.push(ev),
          onError: reject,
          onDone: () => {
            doneCount += 1;
            resolve();
          },
        },
      });
    });

    expect(events).toEqual([
      { event: 'phase', data: { phase: 'planning' } },
      { event: 'done', data: {} },
    ]);
    expect(doneCount).toBe(1);
  });

  it('surfaces HTTP error responses via onError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('bad gateway', { status: 502 })),
    );

    const err = await new Promise<Error>((resolve) => {
      connectSSEStream({
        url: 'http://127.0.0.1:8000/api/chat',
        body: {},
        connectionTimeoutMs: 5000,
        readStallTimeoutMs: 5000,
        callbacks: {
          onEvent: () => undefined,
          onError: resolve,
        },
      });
    });

    expect(err.message).toContain('HTTP 502');
    expect(err.message).toContain('bad gateway');
  });
});
