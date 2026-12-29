export interface ContextUsagePart {
  id: string;
  label: string;
  tokens: number;
}

export interface ContextUsageCheckpoint {
  model: string | null;
  contextWindow: number;
  promptBudget: number;
  usedTokens: number;
  reservedTokens: number;
  ratio: number;
  focus: string[];
  pinned: number;
  parts: ContextUsagePart[];
  updatedAt: number;
  stage?: string;
}

export interface ContextUsageSnapshot extends ContextUsageCheckpoint {
  checkpoints?: ContextUsageCheckpoint[];
}

export function parseContextUsageParts(raw: unknown): ContextUsagePart[] {
  if (!Array.isArray(raw)) return [];
  const parts: ContextUsagePart[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const tokens = Number(rec.tokens ?? 0);
    if (!Number.isFinite(tokens) || tokens <= 0) continue;
    const id = typeof rec.id === 'string' && rec.id ? rec.id : 'other';
    const label = typeof rec.label === 'string' && rec.label ? rec.label : id;
    parts.push({ id, label, tokens: Math.round(tokens) });
  }
  return parts;
}

function parseCheckpoint(raw: unknown): ContextUsageCheckpoint | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const number = (camel: string, snake = camel) => {
    const value = Number(record[camel] ?? record[snake] ?? 0);
    return Number.isFinite(value) && value >= 0 ? value : 0;
  };
  const contextWindow = number('contextWindow', 'context_window');
  const promptBudget = number('promptBudget', 'prompt_budget');
  if (!contextWindow && !promptBudget) return null;
  const usedTokens = number('usedTokens', 'used_tokens');
  return {
    model: typeof record.model === 'string' ? record.model : null,
    contextWindow,
    promptBudget,
    usedTokens,
    reservedTokens: number('reservedTokens', 'reserved_tokens'),
    ratio: Math.min(1, usedTokens / (contextWindow || promptBudget)),
    focus: Array.isArray(record.focus)
      ? record.focus.filter((item): item is string => typeof item === 'string')
      : [],
    pinned: number('pinned'),
    parts: parseContextUsageParts(record.parts),
    updatedAt: number('updatedAt', 'updated_at') || Date.now(),
    stage: typeof record.stage === 'string' ? record.stage : undefined,
  };
}

export function parseContextUsage(raw: unknown): ContextUsageSnapshot | null {
  const checkpoint = parseCheckpoint(raw);
  if (!checkpoint) return null;
  const record = raw as Record<string, unknown>;
  const checkpoints = Array.isArray(record.checkpoints)
    ? record.checkpoints
        .slice(-64)
        .map(parseCheckpoint)
        .filter((item): item is ContextUsageCheckpoint => item !== null)
    : [];
  return { ...checkpoint, checkpoints };
}

export function contextStageLabel(stage?: string): string {
  const labels: Record<string, string> = {
    classify: '意图识别',
    explore: '探索',
    context_build: '上下文组装',
    plan: '规划',
    execute: '执行',
    summarize: '报告',
    conversational: '问答',
  };
  return stage ? (labels[stage] ?? stage) : '上下文';
}

export function latestContextUsage(
  ...snapshots: (ContextUsageSnapshot | null | undefined)[]
): ContextUsageSnapshot | null {
  return snapshots.reduce<ContextUsageSnapshot | null>(
    (latest, snapshot) =>
      snapshot && (!latest || snapshot.updatedAt > latest.updatedAt) ? snapshot : latest,
    null,
  );
}
