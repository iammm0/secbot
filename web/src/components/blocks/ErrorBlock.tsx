interface Props { message: string }

export function ErrorBlock({ message }: Props) {
  return (
    <div className="rounded-2xl border border-error/25 bg-error/5 px-4 py-3 animate-fade-in-up">
      <div className="flex items-start gap-2.5 text-sm leading-relaxed text-error">
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className="mt-0.5 shrink-0"
        >
          <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.4" />
          <path d="M8 4.75V8.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="8" cy="11" r="0.85" fill="currentColor" />
        </svg>
        <span className="whitespace-pre-wrap">{message}</span>
      </div>
    </div>
  )
}
