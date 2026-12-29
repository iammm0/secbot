import { API_BASE_URL, CONNECTION_TIMEOUT_MS, READ_STALL_TIMEOUT_MS } from './constants'
import { connectSSEStream, type SharedSSECallbacks } from '@shared/sse'

export type SSECallbacks = SharedSSECallbacks

export function connectSSE(
  path: string,
  body: Record<string, unknown>,
  callbacks: SSECallbacks,
): AbortController {
  return connectSSEStream({
    url: `${API_BASE_URL}${path}`,
    body,
    connectionTimeoutMs: CONNECTION_TIMEOUT_MS,
    readStallTimeoutMs: READ_STALL_TIMEOUT_MS,
    connectionTimeoutMessage: '连接超时，请确认后端已启动',
    readStallMessage: '读取超时：服务端长时间无响应',
    httpErrorPrefix: 'SSE 请求失败',
    callbacks,
  })
}
