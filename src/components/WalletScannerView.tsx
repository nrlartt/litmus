'use client'

import { fmtPct, fmtPrice, fmtRatio, fmtUsd, isValidSolanaMint, shortAddr } from '@/src/lib/forensics/format'
import type { WalletRiskReport } from '@/src/lib/forensics/types'
import { WalletAdapterNetwork } from '@solana/wallet-adapter-base'
import { ConnectionProvider, useWallet, WalletProvider } from '@solana/wallet-adapter-react'
import { WalletModalProvider, WalletMultiButton } from '@solana/wallet-adapter-react-ui'
import '@solana/wallet-adapter-react-ui/styles.css'
import { PhantomWalletAdapter, SolflareWalletAdapter } from '@solana/wallet-adapter-wallets'
import { clusterApiUrl } from '@solana/web3.js'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'
import { RegimeBadge } from './RegimeBadge'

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
      className="rounded border border-[#0E7650] bg-[#E4F3EC] px-3 py-2 font-mono-tabular text-xs font-semibold text-[#0E7650] hover:bg-[#0E7650] hover:text-white"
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
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8">
      <section className="double-rule-top broadsheet-card rounded-md p-5 sm:p-6 space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[#1E4D8C]">
              Solana Wallet Exposure Check
            </span>
            <h1 className="font-serif-display text-3xl font-bold text-[#141412] sm:text-4xl">
              Audit Wallet Holdings for Wash-Churn &amp; Thin Liquidity
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[#5C5952]">
              Connect a Solana wallet or paste any public address to measure portfolio quality, wash-risk exposure, and exact exit slippage per token.
            </p>
          </div>

          <ConnectionProvider endpoint={endpoint}>
            <WalletProvider wallets={wallets} autoConnect={false}>
              <WalletModalProvider>
                <div className="flex flex-wrap items-center gap-2.5">
                  <WalletMultiButton />
                  <ConnectedWalletJump />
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
            className="w-full rounded border border-[#DDD7CA] bg-[#F6F3EC] px-4 py-2.5 font-mono-tabular text-sm focus:border-[#141412] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            className="shrink-0 rounded border border-[#141412] bg-[#141412] px-5 py-2.5 font-mono-tabular text-sm font-semibold text-[#FDFBF7] hover:bg-[#2a2a26]"
          >
            Scan Wallet -&gt;
          </button>
        </form>

        {error && <div className="text-xs font-medium text-[#C12E26]">{error}</div>}

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[#5C5952]">Try live address:</span>
          {SAMPLE_WALLETS.map(s => (
            <Link
              key={s.address}
              href={`/wallet/${s.address}`}
              className="rounded border border-[#DDD7CA] bg-[#F6F3EC] px-2.5 py-1 font-mono-tabular text-[#141412] hover:border-[#141412]"
            >
              {s.label} ({shortAddr(s.address)})
            </Link>
          ))}
        </div>
      </section>

      {report && (
        <>
          {/* Risk Overview Card */}
          <section className="broadsheet-card rounded-md p-5 sm:p-6 space-y-5">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-2">
                <div className="font-mono-tabular text-xs text-[#5C5952]">
                  Wallet: <strong className="text-[#141412]">{report.address}</strong>
                </div>
                <div className="text-4xl font-extrabold font-mono-tabular text-[#141412]">
                  {fmtUsd(report.totalValueUsd)}
                </div>
                <p className="font-serif-display text-xl font-semibold text-[#141412]">
                  {report.headline}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-4">
                <div className="rounded-md border-2 border-[#141412] bg-[#F6F3EC] px-7 py-4 text-center font-mono-tabular">
                  <span className="block text-[10px] uppercase tracking-wider text-[#5C5952]">
                    Wallet Score
                  </span>
                  <strong className="text-5xl font-extrabold text-[#141412]">
                    {report.portfolioScore}
                  </strong>
                  <span className="block text-[10px] text-[#5C5952]">/100</span>
                </div>
              </div>
            </div>

            {/* Stacked Exposure Breakdown */}
            <div className="space-y-2 border-t border-[#DDD7CA] pt-4">
              <div className="flex h-4 w-full overflow-hidden rounded border border-[#DDD7CA] bg-[#F6F3EC]">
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
                  <div className="font-bold text-[#141412]">{fmtUsd(report.coreValueUsd)}</div>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#0E7650]">Organic SPL</span>
                  <div className="font-bold text-[#141412]">{fmtUsd(report.organicValueUsd)}</div>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#B5680A]">Crowded</span>
                  <div className="font-bold text-[#141412]">{fmtUsd(report.crowdedValueUsd)}</div>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#C12E26]">Mirage / Thin Risk</span>
                  <div className="font-bold text-[#C12E26]">
                    {fmtUsd(report.mirageValueUsd)} ({report.mirageExposurePct.toFixed(1)}%)
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DDD7CA] pt-3">
              <div className="font-mono-tabular text-xs text-[#5C5952]">
                Weighted Full-Position Exit Impact:{' '}
                <strong className="text-[#141412]">{report.avgExitImpactPct.toFixed(2)}%</strong>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={`/api/og/wallet/${report.address}`}
                  download={`litmus-wallet-${report.address.slice(0, 6)}.png`}
                  className="rounded border border-[#141412] bg-[#141412] px-3 py-1 font-mono-tabular text-xs font-semibold text-[#FDFBF7]"
                >
                  Download Wallet PNG ↓
                </a>
                <CoinGeckoAttribution compact />
              </div>
            </div>
          </section>

          {/* Holdings Table */}
          <section className="broadsheet-card rounded-md p-4 sm:p-5">
            <h2 className="font-serif-display mb-3 text-xl font-semibold text-[#141412]">
              Holdings Breakdown &amp; Exit Stress
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-[#141412]/20 font-mono-tabular text-[10px] uppercase text-[#5C5952]">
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
                    <tr key={h.mint} className="border-b border-[#DDD7CA]/60 last:border-b-0">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[#141412]">{h.symbol}</div>
                        <div className="font-mono-tabular text-[10px] text-[#5C5952]">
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
                          <span className="font-mono-tabular text-[#5C5952]">Unrated</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-tabular">
                        <div className="font-semibold">{fmtUsd(h.valueUsd)}</div>
                        <div className="text-[10px] text-[#5C5952]">{h.portfolioWeightPct.toFixed(1)}%</div>
                      </td>
                      <td
                        className={`py-2.5 pr-3 text-right font-mono-tabular ${
                          (h.priceChange24h ?? 0) >= 0 ? 'text-[#0E7650]' : 'text-[#C12E26]'
                        }`}
                      >
                        {fmtPct(h.priceChange24h)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-tabular text-[#5C5952]">
                        {fmtUsd(h.totalReserveUsd)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-tabular">
                        {fmtRatio(h.txsPerTrader)}
                      </td>
                      <td
                        className={`py-2.5 pr-3 text-right font-mono-tabular font-semibold ${
                          h.exitSlippagePct >= 5 ? 'text-[#C12E26]' : 'text-[#141412]'
                        }`}
                      >
                        {h.exitSlippagePct.toFixed(2)}%
                      </td>
                      <td className="py-2.5 text-right">
                        {h.mint !== '11111111111111111111111111111111' && (
                          <Link
                            href={`/token/${h.mint}`}
                            className="inline-block rounded border border-[#141412] px-2 py-1 font-mono-tabular text-[11px] font-semibold text-[#141412] hover:bg-[#141412] hover:text-[#FDFBF7]"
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
