/**
 * SSE 客户端 — 用于流式聊天（POST + ReadableStream）
 * 复用 shared/src/sse.ts 实现，保持与 Web/Desktop 端契约一致
 */
import { getBaseUrl, CONNECTION_TIMEOUT_MS } from './config.js';
import { connectSSEStream, type SharedSSECallbacks } from '../../../shared/dist/index.js';

const READ_STALL_TIMEOUT_MS = 120_000;

export type SSECallbacks = SharedSSECallbacks;

export function connectSSE(
  path: string,
  body: Record<string, unknown>,
  callbacks: SSECallbacks,
): AbortController {
  return connectSSEStream({
    url: `${getBaseUrl()}${path}`,
    body,
    connectionTimeoutMs: CONNECTION_TIMEOUT_MS,
    readStallTimeoutMs: READ_STALL_TIMEOUT_MS,
    connectionTimeoutMessage: '连接超时，请确认后端已启动且 SECBOT_API_URL 正确',
    readStallMessage: '读取超时：服务端长时间无响应',
    httpErrorPrefix: 'SSE HTTP',
    callbacks,
  });
}
