import { describe, expect, it } from 'vitest';
import { resolveAgentType } from './resolve-agent';

describe('resolveAgentType', () => {
  it('maps aliases to canonical agent ids', () => {
    expect(resolveAgentType('secbot-cli')).toBe('superhackbot');
    expect(resolveAgentType('super')).toBe('superhackbot');
    expect(resolveAgentType('Hackbot')).toBe('superhackbot');
    expect(resolveAgentType('unknown')).toBe('superhackbot');
  });
});
