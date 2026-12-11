'use client'

import { fmtCompact, fmtPct, fmtPrice, fmtRatio, fmtUsd, isValidSolanaMint } from '@/src/lib/forensics/format'
import type { PoolSignal, WireEdition } from '@/src/lib/forensics/types'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { MirageMap } from './charts/MirageMap'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'
import { MacroBand } from './MacroBand'
import { PoolLedger } from './PoolLedger'
import { WireDispatchModal } from './WireDispatchModal'

const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

function SpotlightCard({
  kicker,
  accentColor,
  pool,
  metricLabel,
  metricValue,
}: {
  kicker: string
  accentColor: 'emerald' | 'vermilion' | 'cobalt'
  pool: PoolSignal
  metricLabel: string
  metricValue: string
}) {
  const borderCls =
    accentColor === 'emerald'
      ? 'border-t-[3px] border-t-[#0E7650]'
      : accentColor === 'vermilion'
        ? 'border-t-[3px] border-t-[#C12E26]'
        : 'border-t-[3px] border-t-[#1E4D8C]'

  const kickerCls =
    accentColor === 'emerald'
      ? 'text-[#0E7650]'
      : accentColor === 'vermilion'
        ? 'text-[#C12E26]'
        : 'text-[#1E4D8C]'

  return (
    <Link
      href={`/token/${pool.mint}`}
      className={`editorial-card group rounded-md p-4 transition hover:-translate-y-0.5 hover:border-[var(--text-primary)]/40 ${borderCls}`}
    >
      <div className="flex items-center justify-between">
        <span className={`font-mono-tabular text-[10px] font-bold uppercase tracking-widest ${kickerCls}`}>
          {kicker}
        </span>
        <span className="font-mono-tabular rounded bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-primary)]">
          Score {pool.quickScore}/100
        </span>
      </div>

      <div className="mt-2.5 flex items-baseline justify-between gap-2">
        <div className="truncate">
          <span className="font-serif-display text-2xl font-bold text-[var(--text-primary)] group-hover:underline">
            {pool.symbol}
          </span>
          <span className="ml-2 text-xs text-[var(--text-secondary)]">{pool.name}</span>
        </div>
        <span className="font-mono-tabular shrink-0 text-sm font-semibold text-[var(--text-primary)]">
          {fmtPrice(pool.priceUsd)}
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5 font-mono-tabular text-xs">
        <div>
          <span className="text-[var(--text-secondary)]">{metricLabel}: </span>
          <strong className="text-[var(--text-primary)]">{metricValue}</strong>
        </div>
        <span className="text-[var(--text-secondary)]">Vol {fmtUsd(pool.volume24h)}</span>
      </div>
    </Link>
  )
}

export function WireDesk({ edition }: { edition: WireEdition }) {
  const router = useRouter()
  const [liveEdition, setLiveEdition] = useState<WireEdition>(edition)
  const [activeTab, setActiveTab] = useState<'all' | 'new' | 'organic' | 'mirage' | 'rwa'>('all')
  const [ledgerFilter, setLedgerFilter] = useState('')
  const [heroInput, setHeroInput] = useState('')
  const [heroSearching, setHeroSearching] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [autoRefresh, setAutoRefresh] = useState(false)
  const [dispatchOpen, setDispatchOpen] = useState(false)

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    try {
      const res = await fetch('/api/wire?refresh=1')
      if (res.ok) {
        const next = (await res.json()) as WireEdition
        if (next && Array.isArray(next.pools)) {
          setLiveEdition(next)
        }
      }
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    if (!autoRefresh) return
    const timer = setInterval(() => {
      void handleRefresh()
    }, 60_000)
    return () => clearInterval(timer)
  }, [autoRefresh, handleRefresh])

  const mapPools = useMemo(() => {
    if (activeTab === 'new') return liveEdition.newPools.slice(0, 55)
    if (activeTab === 'rwa') return liveEdition.rwaPools.slice(0, 55)
    if (activeTab === 'organic')
      return liveEdition.pools.filter(p => p.regime === 'ORGANIC_CONVICTION').slice(0, 55)
    if (activeTab === 'mirage')
      return liveEdition.pools
        .filter(p => p.regime === 'MIRAGE_WASH_RISK' || p.regime === 'THIN_BOOK_PUMP')
        .slice(0, 55)
    const organicSlice = liveEdition.pools
      .filter(p => p.regime === 'ORGANIC_CONVICTION' || p.regime === 'STEALTH_ACCUMULATION')
      .slice(0, 28)
    const mirageSlice = liveEdition.pools
      .filter(p => p.regime !== 'ORGANIC_CONVICTION' && p.regime !== 'STEALTH_ACCUMULATION')
      .slice(0, 27)
    const seen = new Set<string>()
    const combined: typeof liveEdition.pools = []
    for (const p of [...organicSlice, ...mirageSlice, ...liveEdition.pools]) {
      if (combined.length >= 55) break
      if (!seen.has(p.mint)) {
        seen.add(p.mint)
        combined.push(p)
      }
    }
    return combined
  }, [liveEdition, activeTab])

  const topOrganic = useMemo(
    () =>
      [...liveEdition.pools]
        .filter(p => p.regime === 'ORGANIC_CONVICTION')
        .sort((a, b) => b.volume24h - a.volume24h)[0] ?? null,
    [liveEdition.pools],
  )
  const topMirage = useMemo(
    () =>
      [...liveEdition.pools]
        .filter(p => p.regime === 'MIRAGE_WASH_RISK' || p.regime === 'THIN_BOOK_PUMP')
        .sort((a, b) => b.volume24h - a.volume24h)[0] ?? null,
    [liveEdition.pools],
  )
  const topRwa = liveEdition.rwaPools[0] ?? null

  const totalVol = Math.max(1, liveEdition.summary.totalAuditedVolume24h)
  const orgPct = (liveEdition.summary.organicVolumeUsd / totalVol) * 100
  const crdPct = (liveEdition.summary.crowdedVolumeUsd / totalVol) * 100
  const mirPct = (liveEdition.summary.mirageVolumeUsd / totalVol) * 100

  function focusCloneTicker(symbol: string) {
    setActiveTab('all')
    setLedgerFilter(symbol)
    document.getElementById('pool-ledger')?.scrollIntoView({ behavior: 'smooth' })
  }

  function focusNewLaunches() {
    setActiveTab('new')
    setLedgerFilter('')
    document.getElementById('pool-ledger')?.scrollIntoView({ behavior: 'smooth' })
  }

  async function submitHeroAudit(e: React.FormEvent) {
    e.preventDefault()
    const q = heroInput.trim()
    if (!q) return
    if (isValidSolanaMint(q)) {
      router.push(`/token/${q}`)
      return
    }
    setHeroSearching(true)
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`)
      if (res.ok) {
        const json = (await res.json()) as { results?: Array<{ mint: string }> }
        if (json.results && json.results.length > 0) {
          router.push(`/token/${json.results[0].mint}`)
          return
        }
      }
    } finally {
      setHeroSearching(false)
    }
  }

  return (
    <main className="w-full space-y-7 px-4 py-8 sm:px-6 lg:px-8 xl:px-10">
      {/* Clear Hero Pitch + Live Market Proof Panel */}
      <section className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
        <div className="double-rule-top flex flex-col justify-between pt-5 lg:col-span-7">
          <div className="space-y-4">
            <div className="font-mono-tabular flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-[#0E7650]">
              <span>Solana Flow Integrity &amp; On-Chain Proof Desk</span>
              <span className="text-[var(--border-hairline)]">|</span>
              <span className="text-[var(--text-secondary)]">
                Live CoinGecko + Solana Mainnet RPC
              </span>
            </div>

            <h1 className="font-serif-display text-4xl font-bold leading-[1.05] tracking-[-0.025em] text-[var(--text-primary)] sm:text-5xl">
              Audit real liquidity. Spot mirage volume before you trade.
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
              Five-pillar token forensics, wallet exposure scanning, clone-ticker alerts, and
              verifiable Solana proofs across 100+ live DEX pools.
            </p>

            {/* Direct Hero Audit Form */}
            <form onSubmit={submitHeroAudit} className="flex max-w-2xl flex-col gap-2 pt-1 sm:flex-row">
              <input
                type="text"
                value={heroInput}
                onChange={e => setHeroInput(e.target.value)}
                placeholder="Enter token symbol or paste Solana mint (e.g. JUP, BONK)..."
                aria-label="Hero token audit input"
                className="flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--text-primary)] placeholder-[var(--text-secondary)] shadow-xs focus:border-[var(--text-primary)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={heroSearching}
                className="shrink-0 rounded-md bg-[var(--btn-primary-bg)] px-5 py-3 font-mono-tabular text-xs font-bold uppercase tracking-wider text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)] disabled:opacity-60"
              >
                {heroSearching ? 'Searching...' : 'Audit Token ->'}
              </button>
            </form>

            {/* Quick Action Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link
                href={`/token/${JUP_MINT}`}
                className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--text-primary)]"
              >
                Try JUP Audit
              </Link>
              <Link
                href={`/compare?a=${JUP_MINT}&b=${BONK_MINT}`}
                className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--text-primary)]"
              >
                Compare JUP vs BONK
              </Link>
              <Link
                href="/wallet"
                className="rounded-md border border-[var(--cobalt)]/45 bg-[#1E4D8C]/10 px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--cobalt)] transition hover:bg-[#1E4D8C] hover:text-white"
              >
                Scan Wallet Exposure
              </Link>
              <button
                type="button"
                onClick={() => setDispatchOpen(o => !o)}
                className="rounded-md border border-[var(--emerald)]/45 bg-[var(--emerald-bg)] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--emerald)] transition hover:border-[var(--emerald)]"
              >
                Publish Daily Dispatch
              </button>
              <Link
                href="/docs"
                className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 font-mono-tabular text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                API &amp; Embeds
              </Link>
            </div>
          </div>

          {/* 3 Clear Capabilities */}
          <div className="mt-6 grid grid-cols-1 gap-3 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-3">
            <div>
              <div className="font-mono-tabular text-[11px] font-bold uppercase text-[var(--emerald)]">
                01. Wash-Bot Check
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Separates wide unique-wallet buying from repetitive circular churn.
              </p>
            </div>
            <div>
              <div className="font-mono-tabular text-[11px] font-bold uppercase text-[var(--cobalt)]">
                02. Whale vs. Retail
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Tracks 30d holder growth and net flows by trade size tier.
              </p>
            </div>
            <div>
              <div className="font-mono-tabular text-[11px] font-bold uppercase text-[var(--ochre)]">
                03. Exit &amp; Share
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Simulates exit slippage, exports share cards, and stamps Solana proofs.
              </p>
            </div>
          </div>
        </div>

        {/* Theme-Adaptive Market Proof Panel */}
        <div className="obsidian-panel flex flex-col justify-between rounded-lg p-5 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--panel-border)] pb-3">
              <div>
                <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
                  Live 24h Solana Audit ({liveEdition.pools.length} Spot + {liveEdition.newPools.length} New)
                </span>
                <div className="font-mono-tabular mt-0.5 text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
                  {fmtUsd(liveEdition.summary.totalAuditedVolume24h)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="flex cursor-pointer items-center gap-1.5 rounded border border-[var(--panel-border)] bg-[var(--panel-inset)] px-2 py-1 font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={autoRefresh}
                    onChange={e => setAutoRefresh(e.target.checked)}
                    className="h-3 w-3 accent-[var(--emerald)]"
                  />
                  Auto 60s
                </label>
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  className="rounded border border-[var(--panel-border)] bg-[var(--panel-inset)] px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--text-primary)] disabled:opacity-50"
                >
                  {refreshing ? 'Syncing...' : 'Refresh'}
                </button>
                <a
                  href="/api/og/wire"
                  download="litmus-solana-wire.png"
                  className="rounded border border-[var(--panel-border)] bg-[var(--panel-inset)] px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--text-primary)]"
                >
                  Share PNG ↓
                </a>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex justify-between font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                <span>Real Breadth Share</span>
                <strong className="text-[var(--emerald)]">{fmtPct(orgPct, false)}</strong>
              </div>
              <div className="flex h-3.5 w-full overflow-hidden rounded bg-[var(--panel-track)]">
                <div
                  style={{ width: `${Math.max(1.5, orgPct)}%` }}
                  className="bg-[#10B981]"
                  title={`Real Buying: ${fmtUsd(liveEdition.summary.organicVolumeUsd)}`}
                />
                <div
                  style={{ width: `${Math.max(1.5, crdPct)}%` }}
                  className="bg-[#F59E0B]"
                  title={`Crowded: ${fmtUsd(liveEdition.summary.crowdedVolumeUsd)}`}
                />
                <div
                  style={{ width: `${Math.max(1.5, mirPct)}%` }}
                  className="bg-[#EF4444]"
                  title={`Bot / Thin Churn: ${fmtUsd(liveEdition.summary.mirageVolumeUsd)}`}
                />
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 font-mono-tabular text-xs">
                <div>
                  <span className="flex items-center gap-1.5 text-[10px] uppercase text-[var(--emerald)]">
                    <span className="h-2 w-2 rounded-sm bg-[#10B981]" /> Real Breadth
                  </span>
                  <strong className="text-[var(--text-primary)]">{fmtUsd(liveEdition.summary.organicVolumeUsd)}</strong>
                  <div className="text-[10px] text-[var(--text-secondary)]">{fmtPct(orgPct, false)}</div>
                </div>
                <div>
                  <span className="flex items-center gap-1.5 text-[10px] uppercase text-[var(--ochre)]">
                    <span className="h-2 w-2 rounded-sm bg-[#F59E0B]" /> Crowded
                  </span>
                  <strong className="text-[var(--text-primary)]">{fmtUsd(liveEdition.summary.crowdedVolumeUsd)}</strong>
                  <div className="text-[10px] text-[var(--text-secondary)]">{fmtPct(crdPct, false)}</div>
                </div>
                <div>
                  <span className="flex items-center gap-1.5 text-[10px] uppercase text-[var(--vermilion)]">
                    <span className="h-2 w-2 rounded-sm bg-[#EF4444]" /> Mirage / Thin
                  </span>
                  <strong className="text-[var(--text-primary)]">{fmtUsd(liveEdition.summary.mirageVolumeUsd)}</strong>
                  <div className="text-[10px] text-[var(--text-secondary)]">{fmtPct(mirPct, false)}</div>
                </div>
              </div>
            </div>

            {liveEdition.treasury && liveEdition.treasury.totalHoldingsSol > 0 && (
              <div className="rounded border border-[var(--panel-border)] bg-[var(--panel-inset)] px-3 py-2 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                Institutional SOL Treasuries:{' '}
                <strong className="text-[var(--text-primary)]">
                  {fmtCompact(liveEdition.treasury.totalHoldingsSol)} SOL
                </strong>{' '}
                held across {liveEdition.treasury.companies.length} public companies.
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-end justify-between gap-2 border-t border-[var(--panel-border)] pt-3.5 font-mono-tabular text-xs">
            <div className="flex gap-5">
              <div>
                <span className="block text-[10px] uppercase text-[var(--text-secondary)]">Flagged Pools</span>
                <strong className="text-base text-[var(--vermilion)]">
                  {liveEdition.summary.mirageAlertCount} / {liveEdition.pools.length}
                </strong>
              </div>
              <div>
                <span className="block text-[10px] uppercase text-[var(--text-secondary)]">Median Churn</span>
                <strong className="text-base text-[var(--text-primary)]">
                  {fmtRatio(liveEdition.summary.medianTxsPerTrader)} / wallet
                </strong>
              </div>
              <div className="hidden sm:block">
                <span className="block text-[10px] uppercase text-[var(--text-secondary)]">Snapshot</span>
                <strong className="text-xs text-[var(--text-secondary)]">
                  {liveEdition.asOf.slice(11, 19)} UTC
                </strong>
              </div>
            </div>
            <CoinGeckoAttribution compact />
          </div>
        </div>
      </section>

      {dispatchOpen && (
        <WireDispatchModal edition={liveEdition} onClose={() => setDispatchOpen(false)} />
      )}

      {/* 3 Spotlight Cards */}
      <section className="grid gap-4 md:grid-cols-3">
        {topOrganic && (
          <SpotlightCard
            kicker="Cleanest Organic Flow"
            accentColor="emerald"
            pool={topOrganic}
            metricLabel="Unique Traders"
            metricValue={fmtCompact(topOrganic.uniqueTraders24h)}
          />
        )}
        {topMirage && (
          <SpotlightCard
            kicker="Highest Churn Flag"
            accentColor="vermilion"
            pool={topMirage}
            metricLabel="Txs / Wallet"
            metricValue={fmtRatio(topMirage.txsPerTrader)}
          />
        )}
        {topRwa && (
          <SpotlightCard
            kicker="Top Tokenized Equity (RWA)"
            accentColor="cobalt"
            pool={topRwa}
            metricLabel="Liquidity"
            metricValue={fmtUsd(topRwa.reserveUsd)}
          />
        )}
      </section>

      {/* Risk Drivers & Clone Ticker Surveillance Strip */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="editorial-card rounded-lg p-4 sm:p-5 lg:col-span-6">
          <div className="mb-3 flex items-baseline justify-between">
            <div>
              <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[var(--vermilion)]">
                Hard Integrity Triggers
              </span>
              <h2 className="font-serif-display text-lg font-semibold text-[var(--text-primary)]">
                Flagged Risk Drivers
              </h2>
            </div>
            <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
              Across {liveEdition.pools.length + liveEdition.newPools.length} active pools
            </span>
          </div>
          <div className="space-y-2.5">
            {liveEdition.flagBreakdown.map(item => (
              <div key={item.id} className="space-y-1">
                <div className="flex justify-between font-mono-tabular text-xs">
                  <span className="text-[var(--text-primary)]">{item.label}</span>
                  <span className="text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">{item.count}</strong> (
                    {item.sharePct.toFixed(0)}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--cobalt)] transition-all"
                    style={{ width: `${Math.min(100, Math.max(3, item.sharePct))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="editorial-card flex flex-col justify-between rounded-lg p-4 sm:p-5 lg:col-span-6">
          <div>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[var(--ochre)]">
                  Impersonation Watch
                </span>
                <h2 className="font-serif-display text-lg font-semibold text-[var(--text-primary)]">
                  Clone Ticker Radar
                </h2>
              </div>
              <button
                type="button"
                onClick={focusNewLaunches}
                className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--text-primary)]"
              >
                Scout New Launches ({liveEdition.newPools.length}) -&gt;
              </button>
            </div>

            {liveEdition.copycatTickers.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {liveEdition.copycatTickers.map(c => (
                  <button
                    key={c.symbol}
                    type="button"
                    onClick={() => focusCloneTicker(c.symbol)}
                    title={`Filter ledger for ${c.symbol} (${c.mintCount} distinct mints, ${fmtUsd(c.totalVolume24h)} vol)`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--vermilion)]/30 bg-[var(--vermilion-bg)] px-2.5 py-1 font-mono-tabular text-xs font-semibold text-[var(--vermilion)] transition hover:border-[var(--vermilion)]"
                  >
                    <span>{c.symbol}</span>
                    <span className="rounded bg-[var(--bg-surface)] px-1 text-[10px] text-[var(--text-primary)]">
                      x{c.mintCount}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 font-mono-tabular text-xs text-[var(--text-secondary)]">
                No duplicate tickers detected across active snapshot.
              </p>
            )}
          </div>

          <p className="mt-3 border-t border-[var(--border-hairline)] pt-2.5 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
            Click any cloned ticker pill to isolate duplicate SPL mints in the screener below.
          </p>
        </div>
      </section>

      {/* Interactive Spot Dispersion Map */}
      <MirageMap pools={mapPools} />

      {/* Sortable & Filterable Screener */}
      <div id="pool-ledger">
        <PoolLedger
          pools={liveEdition.pools}
          newPools={liveEdition.newPools}
          rwaPools={liveEdition.rwaPools}
          cloneSymbols={liveEdition.copycatTickers.map(c => c.symbol)}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          textFilter={ledgerFilter}
          onTextFilterChange={setLedgerFilter}
        />
      </div>

      {/* Institutional Treasuries + Sector Flows */}
      <MacroBand treasury={liveEdition.treasury} categories={liveEdition.categories} />
    </main>
  )
}
