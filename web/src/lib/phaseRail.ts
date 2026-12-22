const EXPLORE = new Set(['exploring', 'explore', 'recon'])
const PLAN = new Set(['planning', 'plan'])
const REPORT = new Set(['summarizing', 'summary', 'report', 'reporting'])
const EXEC = new Set(['executing', 'execute', 'acting', 'running'])

export function phasePillLabel(phase: string, busy: boolean): string {
  const key = phase.trim().toLowerCase()
  if (key === 'paused') return '已暂停'
  if (key === 'awaiting_user') return '等待确认'
  if (EXPLORE.has(key)) return '探索'
  if (PLAN.has(key)) return '规划'
  if (EXEC.has(key)) return '执行'
  if (REPORT.has(key)) return '报告'
  return busy ? '执行' : '就绪'
}
