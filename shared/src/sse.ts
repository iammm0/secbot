export interface SharedSSEEvent {
  event: string;
  data: Record<string, unknown>;
}

export interface SharedSSECallbacks {
  onEvent: (event: SharedSSEEvent) => void;
  onError?: (error: Error) => void;
  onDone?: () => void;
}

export interface ConnectSSEOptions {
  url: string;
  body: Record<string, unknown>;
  connectionTimeoutMs: number;
  readStallTimeoutMs: number;
  connectionTimeoutMessage?: string;
  readStallMessage?: string;
  httpErrorPrefix?: string;
  callbacks: SharedSSECallbacks;
}

export function normalizeSSEText(text: string): string {
  return text.replace(/\r\n/g, '\n');
}

export function parseSSESegment(segment: string): { event: string; data: string } | null {
  const lines = segment.split('\n');
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of lines) {
    if (line.startsWith('event:')) {
      event = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trim());
    }
  }
  if (dataLines.length === 0) return null;
  return { event, data: dataLines.join('\n') };
}

export function parseSSEPayload(rawData: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(rawData) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { value: parsed };
  } catch {
    return { raw: rawData };
  }
}

export function connectSSEStream(options: ConnectSSEOptions): AbortController {
  const {
    url,
    body,
    connectionTimeoutMs,
    readStallTimeoutMs,
    connectionTimeoutMessage = '连接超时，请确认后端已启动',
    readStallMessage = '读取超时：服务端长时间无响应',
    httpErrorPrefix = 'SSE 请求失败',
    callbacks,
  } = options;

  const controller = new AbortController();
  let connectionTimeoutId: ReturnType<typeof setTimeout> | null = null;
  let readStallId: ReturnType<typeof setTimeout> | null = null;

  const clearConnectionTimeout = () => {
    if (connectionTimeoutId != null) {
      clearTimeout(connectionTimeoutId);
      connectionTimeoutId = null;
    }
  };
  const clearReadStall = () => {
    if (readStallId != null) {
      clearTimeout(readStallId);
      readStallId = null;
    }
  };

  void (async () => {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`${httpErrorPrefix}（HTTP ${response.status}）：${text.slice(0, 200)}`);
      }

      const reader = response.body?.getReader();
      let hasDoneEvent = false;

      const emitParsedEvent = (eventName: string, rawData: string) => {
        callbacks.onEvent({ event: eventName, data: parseSSEPayload(rawData) });
        if (eventName === 'done' && !hasDoneEvent) {
          hasDoneEvent = true;
          callbacks.onDone?.();
        }
      };

      if (reader) {
        const decoder = new TextDecoder();
        let buffer = '';
        let hasReceivedEvent = false;

        const resetReadStall = () => {
          clearReadStall();
          readStallId = setTimeout(() => {
            controller.abort();
            callbacks.onError?.(new Error(readStallMessage));
          }, readStallTimeoutMs);
        };

        connectionTimeoutId = setTimeout(() => {
          if (hasReceivedEvent) return;
          controller.abort();
          callbacks.onError?.(new Error(connectionTimeoutMessage));
        }, connectionTimeoutMs);

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          resetReadStall();
          buffer += decoder.decode(value, { stream: true });
          const normalized = normalizeSSEText(buffer);
          const parts = normalized.split('\n\n');
          buffer = parts.pop() ?? '';
          for (const segment of parts) {
            const parsed = parseSSESegment(segment);
            if (!parsed) continue;
            hasReceivedEvent = true;
            clearConnectionTimeout();
            emitParsedEvent(parsed.event, parsed.data);
          }
        }
        clearReadStall();
        if (buffer.trim()) {
          const parsed = parseSSESegment(normalizeSSEText(buffer));
          if (parsed) emitParsedEvent(parsed.event, parsed.data);
        }
        clearConnectionTimeout();
        if (!hasDoneEvent) callbacks.onDone?.();
      } else {
        const fullText = await response.text();
        const parts = normalizeSSEText(fullText).split('\n\n');
        for (const segment of parts) {
          const parsed = parseSSESegment(segment);
          if (!parsed) continue;
          emitParsedEvent(parsed.event, parsed.data);
        }
        if (!hasDoneEvent) callbacks.onDone?.();
      }
    } catch (err: unknown) {
      clearConnectionTimeout();
      clearReadStall();
      if (err instanceof Error && err.name !== 'AbortError') {
        callbacks.onError?.(err);
      }
    }
  })();

  return controller;
}
