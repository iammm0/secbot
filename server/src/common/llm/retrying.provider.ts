import type { ChatMessage } from '../types';
import type { LLMProvider } from './llm.interface';

const DEFAULT_MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 500;

export interface LlmRetryOptions {
  maxAttempts?: number;
  wait?: (ms: number) => Promise<void>;
}

function defaultWait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function errorText(error: unknown): string {
  const parts: string[] = [];
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && !seen.has(current)) {
    seen.add(current);
    if (current instanceof Error) {
      parts.push(current.name, current.message);
      current = (current as Error & { cause?: unknown }).cause;
    } else if (typeof current === 'object') {
      const value = current as Record<string, unknown>;
      if (typeof value.code === 'string') parts.push(value.code);
      if (typeof value.message === 'string') parts.push(value.message);
      current = value.cause;
    } else {
      parts.push(String(current));
      break;
    }
  }
  return parts.join(' ').toLowerCase();
}

export function isRetryableLlmError(error: unknown): boolean {
  const text = errorText(error);
  if (/\b(aborterror|aborted|abort_err)\b/.test(text)) return false;
  if (/\bhttp\s+(408|425|429|5\d{2})\b/.test(text)) return true;
  return (
    /\b(econnrefused|econnreset|ehostunreach|enetunreach|eai_again|enotfound|etimedout|epipe|und_err_connect_timeout)\b/.test(
      text,
    ) ||
    text.includes('fetch failed') ||
    text.includes('socket hang up') ||
    text.includes('networkerror')
  );
}

async function retryRequest<T>(
  run: () => Promise<T>,
  maxAttempts: number,
  wait: (ms: number) => Promise<void>,
  canRetry: (error: unknown) => boolean = isRetryableLlmError,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= maxAttempts || !canRetry(error)) throw error;
      await wait(BASE_DELAY_MS * 2 ** (attempt - 1));
    }
  }
}

/** Retry transient connection and upstream failures while preserving provider fields. */
export function withLlmRetries<T extends LLMProvider>(
  provider: T,
  options: LlmRetryOptions = {},
): T {
  const maxAttempts = Math.max(1, Math.floor(options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS));
  const wait = options.wait ?? defaultWait;
  return new Proxy(provider, {
    get(target, property, receiver) {
      if (property === 'chat') {
        return (messages: ChatMessage[]) =>
          retryRequest(() => target.chat(messages), maxAttempts, wait);
      }
      if (property === 'chatStream') {
        return (messages: ChatMessage[], onChunk: (chunk: string) => void) => {
          let emittedContent = false;
          return retryRequest(
            () =>
              target.chatStream(messages, (chunk) => {
                if (chunk) emittedContent = true;
                onChunk(chunk);
              }),
            maxAttempts,
            wait,
            (error) => !emittedContent && isRetryableLlmError(error),
          );
        };
      }
      return Reflect.get(target, property, receiver) as unknown;
    },
  });
}
