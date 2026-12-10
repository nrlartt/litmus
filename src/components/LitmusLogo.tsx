export function LitmusLogo({ showTagline = true }: { showTagline?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      {/* Geometric Litmus Reagent-Bar Mark */}
      <svg
        width="32"
        height="32"
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="34"
          height="34"
          rx="8"
          fill="#101211"
          stroke="#2A2F2C"
          strokeWidth="1.5"
        />
        <rect x="7.5" y="7" width="6" height="22" rx="2" fill="#10B981" />
        <rect x="15" y="11" width="6" height="14" rx="2" fill="#F5F3EE" />
        <rect x="22.5" y="7" width="6" height="22" rx="2" fill="#EF4444" />
      </svg>

      <span className="flex items-baseline gap-2">
        <span className="font-serif-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--text-primary)] leading-none">
          LITMUS
        </span>
        {showTagline && (
          <span className="hidden rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[var(--text-secondary)] xl:inline-block">
            Solana Audit
          </span>
        )}
      </span>
    </span>
  )
}
