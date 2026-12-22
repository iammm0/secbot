import type { ChatMessage } from '../../common/types';
import { approxTokens, getModelWindow } from './model-context-window';

export function estimateMessagesTokens(messages: ChatMessage[]): number {
  return messages.reduce((sum, message) => sum + approxTokens(message.content), 0);
}

const COMPRESS_MARKER: ChatMessage = {
  role: 'user',
  content:
    '【上下文已压缩】较早的 Thought/Observation 轮次已从 prompt 中移除，请根据以下最近步骤继续。',
};

/**
 * 将多轮 ReAct messages 裁剪到模型预算内：保留 system、首条 user，再从尾部回填。
 * 仅在超预算时插入一条压缩提示，避免无限膨胀挤爆未知模型的静态窗口估计。
 */
export function fitChatMessagesToBudget(
  messages: ChatMessage[],
  modelName?: string | null,
): ChatMessage[] {
  if (messages.length <= 2) return messages;

  const window = getModelWindow(modelName);
  const maxTokens = Math.max(
    2_048,
    window.context - window.reserveForOutput - Math.floor(window.reserveForSystem * 0.5),
  );
  if (estimateMessagesTokens(messages) <= maxTokens) return messages;

  const system = messages[0]?.role === 'system' ? [messages[0]] : [];
  const rest = system.length > 0 ? messages.slice(1) : messages;
  const head = rest.length > 0 && rest[0].role === 'user' ? [rest[0]] : [];
  const middle = rest.slice(head.length);

  let used = estimateMessagesTokens([...system, ...head, COMPRESS_MARKER]);
  const keptTail: ChatMessage[] = [];
  for (let i = middle.length - 1; i >= 0; i--) {
    const step = middle[i];
    const stepTokens = approxTokens(step.content);
    if (used + stepTokens > maxTokens) break;
    keptTail.unshift(step);
    used += stepTokens;
  }

  if (keptTail.length >= middle.length) return messages;

  return [...system, ...head, COMPRESS_MARKER, ...keptTail];
}
