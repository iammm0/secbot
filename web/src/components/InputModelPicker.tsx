import { useEffect, useRef, useState } from 'react'

type Config = {
  llm_provider: string
  current_provider_model: string | null
}

async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options)
  const payload = await response.json()
  if (!response.ok) {
    throw new Error(payload?.message ?? `请求失败：HTTP ${response.status}`)
  }
  return (payload.data ?? payload) as T
}

function shortModel(name: string): string {
  if (name.length <= 24) return name
  return `${name.slice(0, 12)}…${name.slice(-9)}`
}

export function InputModelPicker({ disabled = false }: { disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const [provider, setProvider] = useState('')
  const [model, setModel] = useState('')
  const [models, setModels] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const config = await api<Config>('/api/system/config')
      const active = config.llm_provider
      setProvider(active)
      setModel(config.current_provider_model ?? '')
      if (active) {
        const list = await api<{ models: string[] }>(`/api/system/config/provider/${active}/models`)
        setModels(list.models ?? [])
      } else {
        setModels([])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  useEffect(() => {
    if (!open) return
    void load()
    const onDoc = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const selectModel = async (next: string) => {
    if (!provider || next === model) {
      setOpen(false)
      return
    }
    setSaving(true)
    setError('')
    try {
      await api('/api/system/config/provider-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, model: next }),
      })
      setModel(next)
      setOpen(false)
      window.dispatchEvent(new CustomEvent('secbot-model-changed', { detail: { model: next } }))
    } catch (err) {
      setError(err instanceof Error ? err.message : '切换失败')
    } finally {
      setSaving(false)
    }
  }

  const label = model ? shortModel(model) : loading ? '加载中' : '选择模型'

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled || saving}
        onClick={() => setOpen(value => !value)}
        className={`inline-flex h-8 max-w-[13rem] items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-all ${
          open
            ? 'border-text/30 bg-hover text-text ring-2 ring-text/10'
            : 'border-transparent bg-transparent text-text-dim hover:border-border hover:bg-hover hover:text-text'
        } disabled:opacity-50`}
        title={model || '切换模型'}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="truncate">{label}</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 opacity-65 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        >
          <path
            d="M4.25 6.25L8 10L11.75 6.25"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open ? (
        <div className="absolute right-0 bottom-full z-50 mb-2 w-64 overflow-hidden rounded-2xl border border-border bg-popover shadow-xl animate-fade-in-up">
          <div className="border-b border-border px-3.5 py-2 text-[11px] font-medium text-text-dim">
            模型 · {provider || '—'}
          </div>
          <div className="max-h-60 overflow-y-auto p-1.5" role="listbox">
            {loading ? (
              <div className="px-3 py-3 text-xs text-text-dim">探测模型中…</div>
            ) : models.length === 0 ? (
              <div className="px-3 py-3 text-xs text-text-dim">
                暂无模型，请先在设置中配置。
              </div>
            ) : (
              models.map(item => {
                const active = item === model
                return (
                  <button
                    key={item}
                    type="button"
                    role="option"
                    aria-selected={active}
                    disabled={saving}
                    onClick={() => void selectModel(item)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? 'bg-hover font-medium text-text'
                        : 'text-text-dim hover:bg-hover/70 hover:text-text'
                    }`}
                  >
                    <span className="min-w-0 truncate">{item}</span>
                    {active ? (
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0 text-primary">
                        <path
                          d="M3.5 8.5L6.5 11.5L12.5 5"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ) : null}
                  </button>
                )
              })
            )}
          </div>
          {error ? (
            <div className="border-t border-border px-3.5 py-2 text-[11px] text-warning">{error}</div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
