/** 对外唯一执行智能体为 superhackbot；hackbot / secbot-cli 等为兼容别名。 */
const CANONICAL_AGENT = 'superhackbot';

const AGENT_ALIASES: Record<string, string> = {
  hackbot: CANONICAL_AGENT,
  'secbot-cli': CANONICAL_AGENT,
  secbot: CANONICAL_AGENT,
  default: CANONICAL_AGENT,
  super: CANONICAL_AGENT,
  superhackbot: CANONICAL_AGENT,
};

export function resolveAgentType(raw?: string | null): string {
  const key = (raw ?? '').trim().toLowerCase();
  return AGENT_ALIASES[key] || CANONICAL_AGENT;
}

export const canonicalAgentType = CANONICAL_AGENT;
