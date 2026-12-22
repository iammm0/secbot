import { afterEach, describe, expect, it } from 'vitest';
import {
  computePromptBudget,
  getModelWindow,
  resetModelWindowEnvCacheForTests,
} from './model-context-window';

describe('getModelWindow', () => {
  afterEach(() => {
    delete process.env.SECBOT_CONTEXT_WINDOW;
    resetModelWindowEnvCacheForTests();
  });

  it('maps deepseek-v4-pro to 128k', () => {
    expect(getModelWindow('deepseek-v4-pro').context).toBe(128_000);
  });

  it('falls back to deepseek family for unknown deepseek ids', () => {
    expect(getModelWindow('ark-deepseek-custom-v9').context).toBe(128_000);
  });

  it('treats cc-switch style gpt-6 ids as large context', () => {
    expect(getModelWindow('gpt-6.2-astra').context).toBe(128_000);
    expect(getModelWindow('gpt-6.1-sol').context).toBe(128_000);
  });

  it('keeps legacy small models on 8k', () => {
    expect(getModelWindow('gpt-4').context).toBe(8_192);
    expect(getModelWindow('llama3.2').context).toBe(8_192);
  });

  it('honors SECBOT_CONTEXT_WINDOW override', () => {
    process.env.SECBOT_CONTEXT_WINDOW = '64000';
    resetModelWindowEnvCacheForTests();
    expect(getModelWindow('unknown-model').context).toBe(64_000);
    expect(computePromptBudget(getModelWindow('unknown-model'))).toBeGreaterThan(30_000);
  });
});
