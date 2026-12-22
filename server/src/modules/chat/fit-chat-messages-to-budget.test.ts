import { describe, expect, it } from 'vitest';
import {
  estimateMessagesTokens,
  fitChatMessagesToBudget,
} from './fit-chat-messages-to-budget';
import { getModelWindow } from './model-context-window';

describe('fitChatMessagesToBudget', () => {
  it('returns messages unchanged when under budget', () => {
    const messages = [
      { role: 'system' as const, content: 'policy' },
      { role: 'user' as const, content: 'task' },
    ];
    expect(fitChatMessagesToBudget(messages, 'deepseek-v4-pro')).toBe(messages);
  });

  it('drops older react steps and inserts compress marker', () => {
    const heavy = 'x'.repeat(20_000);
    const messages = [
      { role: 'system' as const, content: 'sys' },
      { role: 'user' as const, content: 'goal' },
      { role: 'assistant' as const, content: heavy },
      { role: 'user' as const, content: `Observation: ${heavy}` },
      { role: 'assistant' as const, content: 'recent thought' },
      { role: 'user' as const, content: 'Observation: ok' },
    ];
    const window = getModelWindow('llama3');
    const maxTokens = Math.max(
      2_048,
      window.context - window.reserveForOutput - Math.floor(window.reserveForSystem * 0.5),
    );
    expect(estimateMessagesTokens(messages)).toBeGreaterThan(maxTokens);
    const fitted = fitChatMessagesToBudget(messages, 'llama3');
    expect(fitted).not.toBe(messages);
    expect(fitted.some((m) => m.content.includes('上下文已压缩'))).toBe(true);
    expect(fitted.some((m) => m.role === 'assistant' && m.content === heavy)).toBe(false);
    expect(fitted[fitted.length - 1]?.content).toContain('Observation: ok');
    expect(estimateMessagesTokens(fitted)).toBeLessThan(estimateMessagesTokens(messages));
  });
});