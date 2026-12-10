import Link from 'next/link'

export function BroadsheetFooter() {
  return (
    <footer className="mt-16 border-t border-[#DDD7CA] bg-[#FDFBF7] px-4 py-8 text-xs text-[#5C5952] sm:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="font-serif-display text-base font-bold text-[#141412]">LITMUS</span>
          <span className="ml-2">
            Real-time Solana market integrity, wash-flow separation, and live embeddable journalism.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono-tabular">
          <a
            href="https://www.coingecko.com"
            target="_blank"
            rel="noreferrer"
            className="hover:text-[#141412] underline decoration-[#DDD7CA]"
          >
            Market &amp; Onchain Data by CoinGecko &amp; GeckoTerminal
          </a>
          <Link href="/methodology" className="hover:text-[#141412] underline decoration-[#DDD7CA]">
            Scoring Formula
          </Link>
          <Link href="/embed/pulse" className="hover:text-[#141412] underline decoration-[#DDD7CA]">
            Live Pulse Widget
          </Link>
        </div>
      </div>
    </footer>
  )
}
