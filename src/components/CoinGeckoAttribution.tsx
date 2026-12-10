export function CoinGeckoAttribution({
  compact = false,
  inverted = false,
  className = '',
}: {
  compact?: boolean
  inverted?: boolean
  className?: string
}) {
  return (
    <a
      href="https://www.coingecko.com/en/api"
      target="_blank"
      rel="noreferrer"
      className={`inline-flex items-center gap-1.5 text-[11px] font-medium transition ${
        inverted
          ? 'text-[#A6A39B] hover:text-[#F5F3EE]'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
      } ${className}`}
      style={{ fontFamily: 'var(--font-sans)' }}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle cx="12" cy="12" r="10" fill="#8DC63F" />
        <circle cx="15" cy="9.5" r="2.2" fill="#FFFFFF" />
        <circle cx="15.4" cy="9.5" r="1" fill="#141412" />
        <path
          d="M7 14.5C8.5 16.5 11.5 17 14.5 15.5"
          stroke="#141412"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
      <span>{compact ? 'Powered by CoinGecko API' : 'Data provided by CoinGecko API'}</span>
    </a>
  )
}
