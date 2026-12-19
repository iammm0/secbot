import { describe, expect, it } from 'vitest'
import { latestContextUsage, parseContextUsage } from './contextUsage'
import { parseContextUsage as parseTui, latestContextUsage as latestTui } from '../../../terminal-ui/src/chat/contextUsage'

for (const [client, parse, latest] of [
  ['Web', parseContextUsage, latestContextUsage], ['TUI', parseTui, latestTui],
] as const) {
  describe(`${client} context statistics`, () => {
    const wire = { model: 'test', context_window: 8192, prompt_budget: 4000,
      used_tokens: 1000, reserved_tokens: 500, updated_at: 123,
      stage: 'execute', parts: [{ id: 'tools', label: '工具', tokens: 1000 }] }
    it('normalizes live SSE and persisted data identically', () => {
      const snapshot = parse({ ...wire, checkpoints: [wire] })
      expect(snapshot?.updatedAt).toBe(123)
      expect(snapshot?.ratio).toBe(1000 / 8192)
      expect(snapshot?.checkpoints?.[0].stage).toBe('execute')
      expect(parse(JSON.parse(JSON.stringify(snapshot)))).toEqual(snapshot)
    })
    it('handles old, absent, and invalid statistics', () => {
      expect(parse(undefined)).toBeNull()
      expect(parse({})).toBeNull()
      const value = parse({ ...wire, used_tokens: Infinity, parts: [null, { tokens: -1 }], checkpoints: [null] })
      expect(value?.usedTokens).toBe(0)
      expect(value?.parts).toEqual([])
      expect(value?.checkpoints).toEqual([])
    })
    it('chooses current local statistics over an older history response', () => {
      const old = parse(wire)
      const current = parse({ ...wire, updated_at: 124, used_tokens: 2000 })
      expect(latest(null, current, old)).toEqual(current)
      expect(latest(null, null)).toBeNull()
    })
  })
}
