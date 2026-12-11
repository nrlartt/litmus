'use client'

import { fmtPct, fmtPrice, fmtRatio, fmtUsd, isValidSolanaMint, shortAddr } from '@/src/lib/forensics/format'
import type { WalletRiskReport } from '@/src/lib/forensics/types'
import { WalletAdapterNetwork } from '@solana/wallet-adapter-base'
import { ConnectionProvider, useWallet, WalletProvider } from '@solana/wallet-adapter-react'
import { WalletModalProvider, WalletMultiButton } from '@solana/wallet-adapter-react-ui'
import '@solana/wallet-adapter-react-ui/styles.css'
import { PhantomWalletAdapter } from '@solana/wallet-adapter-phantom'
import { SolflareWalletAdapter } from '@solana/wallet-adapter-solflare'
import { clusterApiUrl } from '@solana/web3.js'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'
import { RegimeBadge } from './RegimeBadge'
import { ScoreGauge } from './ScoreGauge'

const SAMPLE_WALLETS = [
  { label: 'Solana Active Wallet', address: 'vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg' },
  { label: 'Raydium Authority Vault', address: '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1' },
]

function ConnectedWalletJump() {
  const { publicKey } = useWallet()
  const router = useRouter()
  if (!publicKey) return null
  return (
    <button
      type="button"
      onClick={() => router.push(`/wallet/${publicKey.toBase58()}`)}
      className="rounded-md border border-[#34D399]/40 bg-[#0E2E23] px-3 py-2 font-mono-tabular text-xs font-semibold text-[#34D399] hover:bg-[#0E7650] hover:text-white"
    >
      Scan My Wallet ({shortAddr(publicKey.toBase58())}) -&gt;
    </button>
  )
}

export function WalletScannerView({ report }: { report?: WalletRiskReport | null }) {
  const router = useRouter()
  const [input, setInput] = useState(report?.address ?? '')
  const [error, setError] = useState<string | null>(null)

  const endpoint = useMemo(
    () => process.env.NEXT_PUBLIC_SOLANA_RPC_MAINNET || clusterApiUrl(WalletAdapterNetwork.Mainnet),
    [],
  )
  const wallets = useMemo(() => [new PhantomWalletAdapter(), new SolflareWalletAdapter()], [])

  function submitAddress(e: React.FormEvent) {
    e.preventDefault()
    const clean = input.trim()
    if (!isValidSolanaMint(clean)) {
      setError('Enter a valid base58 Solana wallet address.')
      return
    }
    setError(null)
    router.push(`/wallet/${clean}`)
  }

  const totalDenom = Math.max(
    1,
    report?.totalValueUsd ?? 0,
    (report?.coreValueUsd ?? 0) +
      (report?.organicValueUsd ?? 0) +
      (report?.crowdedValueUsd ?? 0) +
      (report?.mirageValueUsd ?? 0),
  )

  return (
    <main className="w-full space-y-6 px-4 py-8 sm:px-6 lg:px-8 xl:px-10">
      {/* Theme-Adaptive Scanner Hero */}
      <section className="obsidian-panel rounded-lg p-5 sm:p-7 space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[var(--cobalt)]">
              Solana Wallet Exposure Check
            </span>
            <h1 className="font-serif-display text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">
              Audit Wallet Holdings for Wash-Churn &amp; Thin Liquidity
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
              Connect a Solana wallet or paste any public address to measure portfolio quality, wash-risk exposure, and modeled exit slippage per position.
            </p>
          </div>

          <ConnectionProvider endpoint={endpoint}>
            <WalletProvider wallets={wallets} autoConnect={false}>
              <WalletModalProvider>
                <div className="flex flex-wrap items-center gap-2.5">
                  <WalletMultiButton />
                  <ConnectedWalletJump />
                  {!report && (
                    <Link
                      href={`/wallet/${SAMPLE_WALLETS[0].address}`}
                      prefetch={false}
                      className="rounded-md bg-[var(--btn-primary-bg)] px-3.5 py-2.5 font-mono-tabular text-xs font-bold text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)]"
                    >
                      Run Live Demo Wallet -&gt;
                    </Link>
                  )}
                </div>
              </WalletModalProvider>
            </WalletProvider>
          </ConnectionProvider>
        </div>

        <form onSubmit={submitAddress} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder="Paste any Solana wallet address (e.g. vines1vzr...)..."
            className="w-full rounded-md border border-[var(--panel-border)] bg-[var(--panel-inset)] px-4 py-2.5 font-mono-tabular text-sm text-[var(--text-primary)] placeholder-[var(--text-secondary)] focus:border-[var(--text-primary)] focus:outline-none"
          />
          <button
            type="submit"
            className="shrink-0 rounded-md bg-[var(--btn-primary-bg)] px-5 py-2.5 font-mono-tabular text-sm font-bold text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)]"
          >
            Scan Wallet -&gt;
          </button>
        </form>

        {error && <div className="text-xs font-medium text-[var(--vermilion)]">{error}</div>}

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[var(--text-secondary)]">Try live address:</span>
          {SAMPLE_WALLETS.map(s => (
            <Link
              key={s.address}
              href={`/wallet/${s.address}`}
              prefetch={false}
              className="rounded border border-[var(--panel-border)] bg-[var(--panel-inset)] px-2.5 py-1 font-mono-tabular text-[var(--text-primary)] hover:border-[var(--text-primary)]"
            >
              {s.label} ({shortAddr(s.address)})
            </Link>
          ))}
        </div>
      </section>

      {report && (
        <>
          {/* Risk Overview Card */}
          <section className="editorial-card rounded-lg p-5 sm:p-6 space-y-5">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-2">
                <div className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                  Wallet: <strong className="text-[var(--text-primary)]">{report.address}</strong>
                </div>
                <div className="font-mono-tabular text-4xl font-extrabold text-[var(--text-primary)]">
                  {fmtUsd(report.totalValueUsd)}
                </div>
                <p className="font-serif-display text-xl font-semibold text-[var(--text-primary)]">
                  {report.headline}
                </p>
              </div>

              <div className="flex shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-6 py-4">
                <ScoreGauge score={report.portfolioScore} label="Wallet Score" size={140} surface="light" />
              </div>
            </div>

            {/* Stacked Exposure Breakdown */}
            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
              <div className="flex h-3.5 w-full overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
                <div
                  style={{ width: `${(report.coreValueUsd / totalDenom) * 100}%` }}
                  className="bg-[#1E4D8C]"
                  title="Core (SOL / Stables)"
                />
                <div
                  style={{ width: `${(report.organicValueUsd / totalDenom) * 100}%` }}
                  className="bg-[#0E7650]"
                  title="Organic SPL Tokens"
                />
                <div
                  style={{ width: `${(report.crowdedValueUsd / totalDenom) * 100}%` }}
                  className="bg-[#B5680A]"
                  title="Crowded Momentum"
                />
                <div
                  style={{ width: `${(report.mirageValueUsd / totalDenom) * 100}%` }}
                  className="bg-[#C12E26]"
                  title="Mirage / Thin Exposure"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1 font-mono-tabular text-xs sm:grid-cols-4">
                <div>
                  <span className="text-[10px] uppercase text-[#1E4D8C]">SOL &amp; Stables</span>
                  <div className="font-bold text-[var(--text-primary)]">{fmtUsd(report.coreValueUsd)}</div>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#0E7650]">Organic SPL</span>
                  <div className="font-bold text-[var(--text-primary)]">{fmtUsd(report.organicValueUsd)}</div>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#B5680A]">Crowded</span>
                  <div className="font-bold text-[var(--text-primary)]">{fmtUsd(report.crowdedValueUsd)}</div>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#C12E26]">Mirage / Thin Risk</span>
                  <div className="font-bold text-[#C12E26]">
                    {fmtUsd(report.mirageValueUsd)} ({report.mirageExposurePct.toFixed(1)}%)
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
              <div className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                Weighted Full-Position Exit Impact:{' '}
                <strong className="text-[var(--text-primary)]">{report.avgExitImpactPct.toFixed(2)}%</strong>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={`/api/og/wallet/${report.address}`}
                  download={`litmus-wallet-${report.address.slice(0, 6)}.png`}
                  className="rounded-md border border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
                >
                  Download Wallet PNG ↓
                </a>
                <CoinGeckoAttribution compact />
              </div>
            </div>
          </section>

          {/* Holdings Table */}
          <section className="editorial-card rounded-lg p-4 sm:p-6">
            <h2 className="font-serif-display mb-3 text-xl font-semibold text-[var(--text-primary)]">
              Holdings Breakdown &amp; Exit Stress
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-[var(--border-hairline)] font-mono-tabular text-[10px] uppercase text-[var(--text-secondary)]">
                    <th className="py-2 pr-3">Asset</th>
                    <th className="py-2 pr-3">Classification</th>
                    <th className="py-2 pr-3 text-right">Value / Weight</th>
                    <th className="py-2 pr-3 text-right">24h %</th>
                    <th className="py-2 pr-3 text-right">Pool Depth</th>
                    <th className="py-2 pr-3 text-right">Churn</th>
                    <th className="py-2 pr-3 text-right">Exit Slip</th>
                    <th className="py-2 text-right">Audit</th>
                  </tr>
                </thead>
                <tbody>
                  {report.holdings.map(h => (
                    <tr key={h.mint} className="border-b border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)] last:border-b-0">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[var(--text-primary)]">{h.symbol}</div>
                        <div className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                          {h.balance.toLocaleString('en-US', { maximumFractionDigits: 4 })} @ {fmtPrice(h.priceUsd)}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        {h.classification === 'core' ? (
                          <span className="inline-block rounded border border-[#1E4D8C]/30 bg-[#E8EFF8] px-2 py-0.5 text-[11px] font-semibold uppercase text-[#1E4D8C]">
                            Core / Stable
                          </span>
                        ) : h.regime ? (
                          <RegimeBadge regime={h.regime} short />
                        ) : (
                          <span className="font-mono-tabular text-[var(--text-secondary)]">Unrated</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-tabular">
                        <div className="font-semibold text-[var(--text-primary)]">{fmtUsd(h.valueUsd)}</div>
                        <div className="text-[10px] text-[var(--text-secondary)]">{h.portfolioWeightPct.toFixed(1)}%</div>
                      </td>
                      <td
                        className={`py-2.5 pr-3 text-right font-mono-tabular ${
                          (h.priceChange24h ?? 0) >= 0 ? 'text-[#0E7650]' : 'text-[#C12E26]'
                        }`}
                      >
                        {fmtPct(h.priceChange24h)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-tabular text-[var(--text-secondary)]">
                        {fmtUsd(h.totalReserveUsd)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-tabular">
                        {fmtRatio(h.txsPerTrader)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-tabular font-semibold">
                        <div className="inline-flex items-center gap-2">
                          <span className="hidden h-1.5 w-10 overflow-hidden rounded-full bg-[var(--border-hairline)] sm:inline-block">
                            <span
                              className={`block h-full ${h.exitSlippagePct >= 5 ? 'bg-[#C12E26]' : 'bg-[#0E7650]'}`}
                              style={{ width: `${Math.min(100, Math.max(4, h.exitSlippagePct * 4))}%` }}
                            />
                          </span>
                          <span className={h.exitSlippagePct >= 5 ? 'text-[#C12E26]' : 'text-[var(--text-primary)]'}>
                            {h.exitSlippagePct.toFixed(2)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 text-right">
                        {h.mint !== '11111111111111111111111111111111' && (
                          <Link
                            href={`/token/${h.mint}`}
                            className="inline-block rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)]"
                          >
                            Audit -&gt;
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  )
}
