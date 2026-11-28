export const PHASE_STAGES = [
  { id: 'exploring', label: '探索' },
  { id: 'planning', label: '规划' },
  { id: 'executing', label: '执行' },
  { id: 'summarizing', label: '报告' },
] as const

const EXPLORE = new Set(['exploring', 'explore', 'recon'])
const PLAN = new Set(['planning', 'plan'])
const REPORT = new Set(['summarizing', 'summary', 'report', 'reporting'])
const EXEC = new Set(['executing', 'execute', 'acting', 'running'])
const QUIET = new Set(['', 'ready', 'idle', 'paused', 'awaiting_user'])

export function stageIndexFromPhase(phase: string, busy: boolean): number {
  const key = phase.trim().toLowerCase()
  if (EXPLORE.has(key)) return 0
  if (PLAN.has(key)) return 1
  if (REPORT.has(key)) return 3
  if (EXEC.has(key)) return 2
  if (QUIET.has(key)) return -1
  return busy ? 2 : -1
}

export function resolvePhaseIndex(
  phase: string,
  timeline: Array<{ type: string }>,
  hasReport: boolean,
  busy: boolean,
): number {
  if (hasReport) return 3
  const fromPhase = stageIndexFromPhase(phase, busy)
  if (fromPhase >= 0) return fromPhase
  if (timeline.some((item) => item.type === 'action' || item.type === 'thought' || item.type === 'observation')) return 2
  if (timeline.some((item) => item.type === 'planning')) return 1
  if (timeline.some((item) => item.type === 'browser_event')) return 0
  return busy ? 2 : -1
}

export function phasePillLabel(phase: string, busy: boolean): string {
  const key = phase.trim().toLowerCase()
  if (key === 'paused') return '已暂停'
  if (key === 'awaiting_user') return '等待确认'
  const index = stageIndexFromPhase(phase, busy)
  if (index >= 0) return PHASE_STAGES[index].label
  return busy ? '执行' : '就绪'
}
