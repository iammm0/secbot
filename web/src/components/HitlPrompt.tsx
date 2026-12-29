import { useMemo, useState } from 'react'
import type { HitlConfirmRequest, HitlUserInputRequest } from '@/lib/types'

type Props =
  | {
      kind: 'confirm'
      request: HitlConfirmRequest
      busy?: boolean
      onRespond: (action: 'allow' | 'deny' | 'always_allow') => void
    }
  | {
      kind: 'user_input'
      request: HitlUserInputRequest
      busy?: boolean
      onRespond: (payload: { selected: string[]; text: string }) => void
    }

export function HitlPrompt(props: Props) {
  if (props.kind === 'confirm') {
    return <ConfirmCard request={props.request} busy={props.busy} onRespond={props.onRespond} />
  }
  return <DecisionCard request={props.request} busy={props.busy} onRespond={props.onRespond} />
}

function ConfirmCard({
  request,
  busy,
  onRespond,
}: {
  request: HitlConfirmRequest
  busy?: boolean
  onRespond: (action: 'allow' | 'deny' | 'always_allow') => void
}) {
  const paramsPreview = useMemo(() => {
    try {
      return JSON.stringify(request.params ?? {}, null, 2)
    } catch {
      return String(request.params ?? '')
    }
  }, [request.params])

  return (
    <div className="trace-enter mb-3 overflow-hidden rounded-2xl border border-border bg-bg-card shadow-lg">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-xs font-medium text-text">
        <span className="h-2 w-2 rounded-full bg-warning" />
        <span>敏感操作确认</span>
      </div>
      <div className="space-y-3 px-4 py-3.5">
        <div className="text-sm text-text">
          请求执行{' '}
          <code className="rounded-md bg-hover px-1.5 py-0.5 font-mono text-xs text-warning">
            {request.tool}
          </code>
        </div>
        {request.risk_summary ? (
          <p className="text-xs leading-relaxed text-text-dim">{request.risk_summary}</p>
        ) : null}
        <pre className="max-h-28 overflow-auto rounded-xl border border-border bg-bg/60 p-3 font-mono text-[11px] leading-relaxed text-text-dim">
          {paramsPreview}
        </pre>
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => onRespond('allow')}
            className="rounded-full bg-text px-3.5 py-1.5 text-xs font-medium text-bg transition-opacity hover:opacity-85 disabled:opacity-50"
          >
            批准一次
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onRespond('always_allow')}
            className="rounded-full border border-border bg-hover/60 px-3.5 py-1.5 text-xs font-medium text-text transition-colors hover:bg-hover disabled:opacity-50"
          >
            本会话始终允许
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onRespond('deny')}
            className="rounded-full px-3.5 py-1.5 text-xs font-medium text-text-dim transition-colors hover:bg-hover hover:text-text disabled:opacity-50"
          >
            拒绝
          </button>
        </div>
      </div>
    </div>
  )
}

function DecisionCard({
  request,
  busy,
  onRespond,
}: {
  request: HitlUserInputRequest
  busy?: boolean
  onRespond: (payload: { selected: string[]; text: string }) => void
}) {
  const multi = request.input_type === 'multi_select'
  const textOnly = request.input_type === 'text'
  const [selected, setSelected] = useState<string[]>([])
  const [text, setText] = useState('')

  const toggle = (id: string) => {
    setSelected((prev) => {
      if (multi) {
        return prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      }
      return prev[0] === id ? [] : [id]
    })
  }

  const canSubmit = textOnly
    ? text.trim().length > 0
    : selected.length > 0 || (request.allow_free_text && text.trim().length > 0)

  return (
    <div className="trace-enter mb-3 overflow-hidden rounded-2xl border border-border bg-bg-card shadow-lg">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-xs font-medium text-text">
        <span className="h-2 w-2 rounded-full bg-primary" />
        <span>需要你的确认</span>
      </div>
      <div className="space-y-3 px-4 py-3.5">
        <p className="text-sm leading-relaxed text-text">{request.prompt}</p>
        {!textOnly && request.options.length > 0 ? (
          <div className="space-y-1.5">
            {request.options.map((opt) => {
              const active = selected.includes(opt.id)
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={busy}
                  onClick={() => toggle(opt.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors ${
                    active
                      ? 'border-text/30 bg-hover font-medium text-text'
                      : 'border-border text-text-dim hover:bg-hover/60 hover:text-text'
                  }`}
                >
                  <span
                    className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center border ${
                      multi ? 'rounded' : 'rounded-full'
                    } ${active ? 'border-text bg-text' : 'border-border'}`}
                  />
                  <span className="min-w-0 flex-1">{opt.label}</span>
                </button>
              )
            })}
          </div>
        ) : null}
        {(textOnly || request.allow_free_text) && (
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={busy}
            rows={2}
            placeholder={textOnly ? '请描述你的决定…' : '可选：补充说明…'}
            className="w-full resize-none rounded-xl border border-border bg-bg/60 px-3.5 py-2 text-xs text-text outline-none placeholder:text-text-dim focus:border-text/30"
          />
        )}
        <button
          type="button"
          disabled={busy || !canSubmit}
          onClick={() => onRespond({ selected, text: text.trim() })}
          className="rounded-full bg-text px-4 py-1.5 text-xs font-medium text-bg transition-opacity hover:opacity-85 disabled:opacity-40"
        >
          确认并继续
        </button>
      </div>
    </div>
  )
}
