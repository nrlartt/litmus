import Link from 'next/link'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'
import { LitmusLogo } from './LitmusLogo'

export function BroadsheetFooter() {
  return (
    <footer className="mt-16 w-full border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-8 text-xs text-[var(--text-secondary)] sm:px-6 lg:px-8 xl:px-10">
      <div className="flex w-full flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <LitmusLogo showTagline={false} />
            <span>
              Solana wash-volume auditing, token comparison, and wallet risk exposure analysis.
            </span>
          </div>
          <CoinGeckoAttribution />
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono-tabular text-[11px]">
          <Link href="/" className="underline decoration-[var(--border-hairline)] hover:text-[var(--text-primary)]">
            Desk
          </Link>
          <Link href="/compare" className="underline decoration-[var(--border-hairline)] hover:text-[var(--text-primary)]">
            Compare
          </Link>
          <Link href="/wallet" className="underline decoration-[var(--border-hairline)] hover:text-[var(--text-primary)]">
            Wallet Check
          </Link>
          <Link href="/docs" className="underline decoration-[var(--border-hairline)] hover:text-[var(--text-primary)]">
            API Docs
          </Link>
          <Link href="/about" className="underline decoration-[var(--border-hairline)] hover:text-[var(--text-primary)]">
            About
          </Link>
          <Link href="/methodology" className="underline decoration-[var(--border-hairline)] hover:text-[var(--text-primary)]">
            Methodology
          </Link>
          <Link href="/embed/wire" className="underline decoration-[var(--border-hairline)] hover:text-[var(--text-primary)]">
            Embed Wire
          </Link>
        </div>
      </div>
    </footer>
  )
}
