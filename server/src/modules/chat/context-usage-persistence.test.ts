import { afterEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseService } from '../database/database.service';
import { parseConversationMeta, stringifyConversationMeta } from './conversation-meta';
import type { ContextUsageSnapshot } from './context-usage';

const snapshot: ContextUsageSnapshot = {
  model: 'test',
  contextWindow: 8192,
  promptBudget: 4096,
  usedTokens: 100,
  reservedTokens: 500,
  ratio: 100 / 8192,
  focus: [],
  pinned: 0,
  parts: [{ id: 'system', label: '系统提示', tokens: 100 }],
  updatedAt: 123,
  stage: 'execute',
};

describe('SQLite context usage', () => {
  let root: string | undefined;
  const handles: Database.Database[] = [];
  afterEach(() => {
    for (const db of handles.splice(0)) if (db.open) db.close();
    if (root) rmSync(root, { recursive: true, force: true });
  });
  function open(file: string) {
    const db = new Database(file);
    handles.push(db);
    const service = new DatabaseService({ get: vi.fn() } as never);
    Object.assign(service, { db });
    (service as unknown as { initDatabase(): void }).initDatabase();
    return { service, db };
  }
  it('survives reopening the database and deletes only the selected session', () => {
    root = mkdtempSync(join(tmpdir(), 'secbot-context-'));
    const file = join(root, 'test.db');
    const first = open(file);
    first.service.saveSessionContextUsage(
      's1',
      JSON.stringify({ ...snapshot, checkpoints: [snapshot] }),
    );
    first.service.saveSessionContextUsage('s2', JSON.stringify(snapshot));
    first.service.saveSessionContextUsage('s1', JSON.stringify({ ...snapshot, usedTokens: 200 }));
    first.db.close();
    const second = open(file).service;
    expect(JSON.parse(second.getSessionContextUsage('s1')!)).toMatchObject({ usedTokens: 200 });
    second.deleteChatSession('s1');
    expect(second.getSessionContextUsage('s1')).toBeNull();
    expect(second.getSessionContextUsage('s2')).not.toBeNull();
  });
  it('keeps phase snapshots when rewriting conversation metadata', () => {
    const usage = { ...snapshot, checkpoints: [snapshot] };
    const before = stringifyConversationMeta({ title: 'old', contextUsage: usage });
    const after = stringifyConversationMeta({ ...parseConversationMeta(before), title: 'renamed' });
    expect(parseConversationMeta(after).contextUsage).toEqual(usage);
    expect(parseConversationMeta('{}').contextUsage).toBeUndefined();
  });
});
