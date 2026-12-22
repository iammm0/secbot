import { describe, expect, it, vi } from 'vitest';
import type { ChatMessage } from '../types';
import type { LLMProvider } from './llm.interface';
import { isRetryableLlmError, withLlmRetries } from './retrying.provider';

const messages: ChatMessage[] = [{ role: 'user', content: 'hello' }];
const noWait = vi.fn(async (_ms: number) => undefined);

function provider(overrides: Partial<LLMProvider> = {}): LLMProvider {
  return {
    model: 'test-model',
    chat: vi.fn().mockResolvedValue('answer'),
    chatStream: vi.fn().mockResolvedValue('answer'),
    ...overrides,
  };
}

describe('withLlmRetries', () => {
  it('retries connection and temporary upstream errors with exponential backoff', async () => {
    const chat = vi
      .fn()
      .mockRejectedValueOnce(
        Object.assign(new Error('fetch failed'), {
          cause: Object.assign(new Error('connection reset'), { code: 'ECONNRESET' }),
        }),
      )
      .mockRejectedValueOnce(new Error('HTTP 503 upstream unavailable'))
      .mockResolvedValue('answer');
    const llm = withLlmRetries(provider({ chat }), { wait: noWait });

    await expect(llm.chat(messages)).resolves.toBe('answer');
    expect(chat).toHaveBeenCalledTimes(3);
    expect(noWait.mock.calls.map(([ms]) => ms)).toEqual([500, 1000]);
    expect(llm.model).toBe('test-model');
  });

  it('does not retry authentication, invalid request, or aborted calls', async () => {
    noWait.mockClear();
    for (const error of [
      new Error('HTTP 401 invalid API key'),
      new Error('HTTP 400 malformed request'),
      Object.assign(new Error('request was aborted'), { name: 'AbortError' }),
    ]) {
      const chat = vi.fn().mockRejectedValue(error);
      await expect(
        withLlmRetries(provider({ chat }), { wait: noWait }).chat(messages),
      ).rejects.toBe(error);
      expect(chat).toHaveBeenCalledTimes(1);
    }
    expect(noWait).not.toHaveBeenCalled();
  });

  it('stops after the configured number of attempts', async () => {
    const error = new Error('HTTP 502 bad gateway');
    const chat = vi.fn().mockRejectedValue(error);
    await expect(
      withLlmRetries(provider({ chat }), { maxAttempts: 2, wait: noWait }).chat(messages),
    ).rejects.toBe(error);
    expect(chat).toHaveBeenCalledTimes(2);
  });

  it('retries a stream failure before content, but never duplicates partial output', async () => {
    const retryBeforeOutput = vi
      .fn()
      .mockRejectedValueOnce(new Error('fetch failed'))
      .mockImplementationOnce(async (_messages, onChunk) => {
        onChunk('answer');
        return 'answer';
      });
    const llm = withLlmRetries(provider({ chatStream: retryBeforeOutput }), { wait: noWait });
    const chunks: string[] = [];
    await expect(llm.chatStream(messages, (chunk) => chunks.push(chunk))).resolves.toBe('answer');
    expect(retryBeforeOutput).toHaveBeenCalledTimes(2);
    expect(chunks).toEqual(['answer']);

    const partialError = new Error('fetch failed');
    const failAfterOutput = vi.fn().mockImplementation(async (_messages, onChunk) => {
      onChunk('partial');
      throw partialError;
    });
    await expect(
      withLlmRetries(provider({ chatStream: failAfterOutput }), { wait: noWait }).chatStream(
        messages,
        () => undefined,
      ),
    ).rejects.toBe(partialError);
    expect(failAfterOutput).toHaveBeenCalledTimes(1);
  });

  it('recognizes common transport failures while excluding configuration errors', () => {
    expect(isRetryableLlmError(new Error('connect ETIMEDOUT'))).toBe(true);
    expect(isRetryableLlmError(new Error('HTTP 429 rate limit'))).toBe(true);
    expect(isRetryableLlmError(new Error('HTTP 404 incorrect endpoint'))).toBe(false);
  });
});
