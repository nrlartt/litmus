import Link from 'next/link'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'

export function BroadsheetFooter() {
  return (
    <footer className="mt-16 border-t border-[#DDD7CA] bg-[#FDFBF7] px-4 py-8 text-xs text-[#5C5952] sm:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div>
            <span className="font-serif-display text-base font-bold text-[#141412]">LITMUS</span>
            <span className="ml-2">
              Real-time Solana orderflow auditing, token comparison, and wallet exposure checks.
            </span>
          </div>
          <CoinGeckoAttribution />
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono-tabular">
          <Link href="/compare" className="underline decoration-[#DDD7CA] hover:text-[#141412]">
            Compare Tokens
          </Link>
          <Link href="/wallet" className="underline decoration-[#DDD7CA] hover:text-[#141412]">
            Wallet Check
          </Link>
          <Link href="/methodology" className="underline decoration-[#DDD7CA] hover:text-[#141412]">
            Methodology
          </Link>
          <Link href="/embed/wire" className="underline decoration-[#DDD7CA] hover:text-[#141412]">
            Embed Wire Widget
          </Link>
        </div>
      </div>
    </footer>
  )
}
