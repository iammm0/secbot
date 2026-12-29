import { useEffect, useRef, useState } from 'react'
import { InputModelPicker } from '@/components/InputModelPicker'
import { MESSAGE_PLACEHOLDER } from '@/lib/copy'
import { formatElapsed } from '@/lib/formatElapsed'
import { registerChatQuote, type ChatQuote } from '@/lib/chatQuote'

interface Props {
  onSubmit: (message: string) => void
  onStop?: () => void
  placeholder?: string
  disabled?: boolean
  autoFocus?: boolean
  streaming?: boolean
  paused?: boolean
  elapsedMs?: number
}

type ActionMode = 'send' | 'stop' | 'continue'

export function ChatInput({
  onSubmit,
  onStop,
  placeholder = MESSAGE_PLACEHOLDER,
  disabled = false,
  autoFocus = false,
  streaming = false,
  paused = false,
  elapsedMs = 0,
}: Props) {
  const [value, setValue] = useState('')
  const [quotes, setQuotes] = useState<Array<ChatQuote & { id: string }>>([])
  const [burst, setBurst] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)

  const hasText = value.trim().length > 0 || quotes.length > 0

  const actionMode: ActionMode = streaming ? 'stop' : paused ? 'continue' : 'send'
  const actionEnabled =
    actionMode === 'stop' ||
    (!disabled && (actionMode === 'continue' || (actionMode === 'send' && hasText)))

  useEffect(() => {
    registerChatQuote((quote) => {
      setQuotes((current) => {
        if (
          current.some(
            (item) =>
              item.code === quote.code &&
              item.language === quote.language &&
              item.kind === quote.kind &&
              item.label === quote.label,
          )
        ) return current
        const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`
        return [...current, { ...quote, id }]
      })
      ref.current?.focus()
    })
    return () => registerChatQuote(null)
  }, [])

  useEffect(() => {
    if (autoFocus && ref.current) ref.current.focus()
  }, [autoFocus])

  const resetTextareaHeight = () => {
    if (ref.current) ref.current.style.height = 'auto'
  }

  const submit = (raw: string) => {
    const trimmed = raw.trim()
    if (streaming) return
    if (!trimmed && quotes.length === 0 && !paused) return
    const cited = quotes.map(formatQuote).join('\n\n')
    onSubmit([cited, trimmed].filter(Boolean).join('\n\n') || '继续任务')
    setValue('')
    setQuotes([])
    resetTextareaHeight()
    setBurst(true)
    window.setTimeout(() => setBurst(false), 420)
  }

  const handleAction = () => {
    if (actionMode === 'stop') {
      onStop?.()
      return
    }
    if (!disabled) submit(value)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      if (streaming) {
        onStop?.()
        return
      }
      if (!disabled) submit(value)
    }
  }

  const actionLabel =
    actionMode === 'stop' ? '暂停任务' : actionMode === 'continue' ? '继续任务' : '发送'

  return (
    <div className="relative">
      <div
        className={`gpt-composer overflow-visible px-4 pt-3.5 pb-2.5 transition-all duration-200 ${
          streaming ? 'border-warning/35' : paused ? 'border-primary/35' : ''
        }`}
      >
        {quotes.length > 0 ? (
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {quotes.map((quote) => (
              <span
                key={quote.id}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-hover/80 px-2.5 py-1 text-xs text-text"
              >
                <span className="shrink-0 font-mono text-[10px] uppercase tracking-wide text-text-dim">
                  {quote.kind === 'message' ? quote.label || '消息' : quote.language || 'code'}
                </span>
                <span className="min-w-0 truncate">{quote.code.replace(/\s+/g, ' ')}</span>
                <button
                  type="button"
                  aria-label="移除引用"
                  className="shrink-0 text-text-dim hover:text-text"
                  onClick={() => setQuotes((current) => current.filter((item) => item.id !== quote.id))}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        ) : null}

        <textarea
          ref={ref}
          value={value}
          onChange={event => setValue(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            streaming
              ? '任务进行中… Enter 可暂停'
              : paused
                ? '补充说明后点继续，或直接回车'
                : placeholder
          }
          disabled={disabled && !streaming}
          rows={1}
          className="w-full resize-none bg-transparent px-0.5 text-[15px] leading-6 text-text outline-none placeholder:text-text-dim/75 disabled:opacity-50"
          style={{ minHeight: '2rem', maxHeight: '12rem' }}
          onInput={event => {
            const target = event.currentTarget
            target.style.height = 'auto'
            target.style.height = `${Math.min(target.scrollHeight, 192)}px`
          }}
        />

        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {streaming ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/10 px-2.5 py-0.5 font-mono text-[11px] text-warning">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-warning" />
                运行中
                {elapsedMs > 0 ? (
                  <span className="tabular-nums opacity-85">{formatElapsed(elapsedMs)}</span>
                ) : null}
              </span>
            ) : paused ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 font-mono text-[11px] text-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                已暂停
                {elapsedMs > 0 ? (
                  <span className="tabular-nums opacity-85">{formatElapsed(elapsedMs)}</span>
                ) : null}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <InputModelPicker disabled={streaming} />
            <button
              type="button"
              onClick={handleAction}
              disabled={!actionEnabled}
              aria-label={actionLabel}
              title={actionLabel}
              className={`composer-action relative inline-flex h-8 w-8 items-center justify-center rounded-full transition-all duration-150 ${
                actionMode === 'stop'
                  ? 'bg-text text-bg hover:opacity-85'
                  : actionMode === 'continue'
                    ? 'bg-primary text-bg hover:brightness-110'
                    : actionEnabled
                      ? 'bg-text text-bg hover:opacity-85'
                      : 'bg-text/25 text-bg'
              } ${burst ? 'composer-action-burst' : ''} ${streaming ? 'composer-action-busy' : ''} disabled:cursor-not-allowed`}
            >
              {actionMode === 'stop' ? (
                <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                  <rect x="1.5" y="1.5" width="9" height="9" rx="2" />
                </svg>
              ) : actionMode === 'continue' ? (
                <svg width="12" height="12" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true" className="translate-x-[0.5px]">
                  <path d="M3.5 2.4a.8.8 0 0 1 1.21-.68l7.3 4.6a.8.8 0 0 1 0 1.36l-7.3 4.6A.8.8 0 0 1 3.5 11.6V2.4Z" />
                </svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M8 12.75V3.5M8 3.5L4.25 7.25M8 3.5L11.75 7.25"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function fenceQuote(language: string | undefined, code: string): string {
  const run = code.match(/`+/g)?.reduce((longest, ticks) => Math.max(longest, ticks.length), 0) ?? 0
  const fence = '`'.repeat(Math.max(3, run + 1))
  return `${fence}${language ?? ''}\n${code}\n${fence}`
}

function formatQuote(quote: ChatQuote): string {
  if (quote.kind !== 'message') return fenceQuote(quote.language, quote.code)
  const header = `> 引用${quote.label ? `（${quote.label}）` : ''}`
  return `${header}\n${quote.code.split('\n').map(line => `> ${line}`).join('\n')}`
}
