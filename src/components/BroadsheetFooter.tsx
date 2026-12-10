import Link from 'next/link'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'

export function BroadsheetFooter() {
  return (
    <footer className="mt-16 border-t border-[#E2DDD2] bg-white px-4 py-8 text-xs text-[#5C5952] sm:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-baseline gap-2.5">
            <span className="font-serif-display text-lg font-bold text-[#111210]">LITMUS</span>
            <span>
              Live Solana orderflow auditing, head-to-head comparison, and wallet exposure analysis.
            </span>
          </div>
          <CoinGeckoAttribution />
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono-tabular text-[11px]">
          <Link href="/" className="underline decoration-[#E2DDD2] hover:text-[#111210]">
            Desk
          </Link>
          <Link href="/compare" className="underline decoration-[#E2DDD2] hover:text-[#111210]">
            Compare
          </Link>
          <Link href="/wallet" className="underline decoration-[#E2DDD2] hover:text-[#111210]">
            Wallet Check
          </Link>
          <Link href="/docs" className="underline decoration-[#E2DDD2] hover:text-[#111210]">
            API Docs
          </Link>
          <Link href="/about" className="underline decoration-[#E2DDD2] hover:text-[#111210]">
            About
          </Link>
          <Link href="/methodology" className="underline decoration-[#E2DDD2] hover:text-[#111210]">
            Methodology
          </Link>
          <Link href="/embed/wire" className="underline decoration-[#E2DDD2] hover:text-[#111210]">
            Embed Wire
          </Link>
        </div>
      </div>
    </footer>
  )
}
