import { useEffect, useState } from 'react'
import {
  getStoredTheme,
  setStoredTheme,
  type ThemePreference,
  watchSystemTheme,
} from '@/lib/theme'

const THEMES: Array<{ id: ThemePreference; name: string; hint: string; swatches: string[] }> = [
  {
    id: 'system',
    name: '跟随系统',
    hint: '自动匹配操作系统深浅色',
    swatches: ['#71717a', '#00ff88', '#059669'],
  },
  {
    id: 'hacker',
    name: '黑客绿',
    hint: '深色 · 霓虹绿',
    swatches: ['#00ff88', '#00d4ff', '#c084fc'],
  },
  {
    id: 'light',
    name: '浅色',
    hint: '亮底 · 翠绿点缀',
    swatches: ['#059669', '#2563eb', '#7c3aed'],
  },
]

export function AppearanceConfig() {
  const [active, setActive] = useState<ThemePreference>(() => getStoredTheme())

  useEffect(() => {
    setStoredTheme(active)
  }, [active])

  useEffect(() => watchSystemTheme(), [])

  return (
    <div className="space-y-6">
      <div>
        <h3 className="mb-3 text-xs uppercase tracking-wider text-text-dim">主题</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              onClick={() => setActive(theme.id)}
              className={`rounded-lg border p-4 text-left transition-all ${
                active === theme.id
                  ? 'border-primary bg-primary/10'
                  : 'border-border bg-hover hover:border-text-dim/40'
              }`}
            >
              <div className="mb-2 flex gap-1">
                {theme.swatches.map((color) => (
                  <span key={color} className="h-3 w-3 rounded-full" style={{ background: color }} />
                ))}
              </div>
              <div className="font-mono text-xs text-text">{theme.name}</div>
              <div className="mt-1 text-[10px] text-text-dim">{theme.hint}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
