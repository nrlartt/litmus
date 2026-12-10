import Link from 'next/link'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'
import { LitmusLogo } from './LitmusLogo'

const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const SAMPLE_WALLET = 'vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg'

export function BroadsheetFooter() {
  return (
    <footer className="mt-14 w-full border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-8 text-xs text-[var(--text-secondary)] sm:px-6 lg:px-8 xl:px-10">
      <div className="w-full space-y-6">
        <div className="grid gap-8 md:grid-cols-12">
          {/* Brand Column */}
          <div className="space-y-3 md:col-span-5">
            <LitmusLogo />
            <p className="max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
              Solana DEX wash-volume auditing, multi-pool liquidity stress simulation, head-to-head
              token comparison, and on-chain SPL Memo verification.
            </p>
            <CoinGeckoAttribution />
          </div>

          {/* Platform Links */}
          <div className="space-y-2.5 md:col-span-2">
            <div className="font-mono-tabular text-[10px] font-bold uppercase tracking-widest text-[var(--text-primary)]">
              Platform
            </div>
            <ul className="space-y-1.5 font-mono-tabular text-[11px]">
              <li>
                <Link href="/" className="hover:text-[var(--text-primary)] hover:underline">
                  Today&apos;s Desk
                </Link>
              </li>
              <li>
                <Link href="/compare" className="hover:text-[var(--text-primary)] hover:underline">
                  Compare Arena
                </Link>
              </li>
              <li>
                <Link href="/wallet" className="hover:text-[var(--text-primary)] hover:underline">
                  Wallet Check
                </Link>
              </li>
              <li>
                <Link href="/methodology" className="hover:text-[var(--text-primary)] hover:underline">
                  Methodology
                </Link>
              </li>
            </ul>
          </div>

          {/* Developers Links */}
          <div className="space-y-2.5 md:col-span-2">
            <div className="font-mono-tabular text-[10px] font-bold uppercase tracking-widest text-[var(--text-primary)]">
              Developers
            </div>
            <ul className="space-y-1.5 font-mono-tabular text-[11px]">
              <li>
                <Link href="/docs" className="hover:text-[var(--text-primary)] hover:underline">
                  API &amp; Embeds Docs
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-[var(--text-primary)] hover:underline">
                  About LITMUS
                </Link>
              </li>
              <li>
                <Link href="/embed/wire" prefetch={false} className="hover:text-[var(--text-primary)] hover:underline">
                  Live Wire Embed
                </Link>
              </li>
              <li>
                <a href="/actions.json" className="hover:text-[var(--text-primary)] hover:underline">
                  Solana Actions JSON
                </a>
              </li>
              <li>
                <a href="/api/health" className="hover:text-[var(--text-primary)] hover:underline">
                  System Health
                </a>
              </li>
            </ul>
          </div>

          {/* Quick Live Dossiers */}
          <div className="space-y-2.5 md:col-span-3">
            <div className="font-mono-tabular text-[10px] font-bold uppercase tracking-widest text-[var(--text-primary)]">
              Live Dossiers
            </div>
            <ul className="space-y-1.5 font-mono-tabular text-[11px]">
              <li>
                <Link href={`/token/${JUP_MINT}`} prefetch={false} className="hover:text-[var(--text-primary)] hover:underline">
                  JUP Flow Audit -&gt;
                </Link>
              </li>
              <li>
                <Link href={`/token/${BONK_MINT}`} prefetch={false} className="hover:text-[var(--text-primary)] hover:underline">
                  BONK Flow Audit -&gt;
                </Link>
              </li>
              <li>
                <Link
                  href={`/compare?a=${JUP_MINT}&b=${BONK_MINT}`}
                  prefetch={false}
                  className="hover:text-[var(--text-primary)] hover:underline"
                >
                  JUP vs BONK Battle -&gt;
                </Link>
              </li>
              <li>
                <Link
                  href={`/wallet/${SAMPLE_WALLET}`}
                  prefetch={false}
                  className="hover:text-[var(--text-primary)] hover:underline"
                >
                  Sample Wallet Scan -&gt;
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] pt-4 font-mono-tabular text-[11px] sm:flex-row sm:items-center sm:justify-between">
          <span className="font-semibold text-[var(--text-primary)]">
            LITMUS | Live Solana Liquidity &amp; Flow Integrity
          </span>
          <span>Powered by CoinGecko Analyst API &amp; Solana Mainnet RPC</span>
        </div>
      </div>
    </footer>
  )
}
