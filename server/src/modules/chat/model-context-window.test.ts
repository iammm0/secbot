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

  it('honors SECBOT_CONTEXT_WINDOW override', () => {
    process.env.SECBOT_CONTEXT_WINDOW = '64000';
    resetModelWindowEnvCacheForTests();
    expect(getModelWindow('unknown-model').context).toBe(64_000);
    expect(computePromptBudget(getModelWindow('unknown-model'))).toBeGreaterThan(30_000);
  });
});