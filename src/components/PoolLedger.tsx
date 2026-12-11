'use client'

import { fmtCompact, fmtPct, fmtPrice, fmtRatio, fmtUsd } from '@/src/lib/forensics/format'
import { formatDexLabel } from '@/src/lib/forensics/scoring'
import type { PoolSignal } from '@/src/lib/forensics/types'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'
import { RegimeBadge } from './RegimeBadge'

type SortKey = 'quickScore' | 'volume24h' | 'txsPerTrader' | 'turnover24h' | 'reserveUsd' | 'priceChange24h'

const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const PAGE_SIZE = 25

export function PoolLedger({
  pools,
  newPools,
  rwaPools,
  cloneSymbols = [],
  activeTab,
  onTabChange,
  textFilter,
  onTextFilterChange,
}: {
  pools: PoolSignal[]
  newPools: PoolSignal[]
  rwaPools: PoolSignal[]
  cloneSymbols?: string[]
  activeTab: 'all' | 'new' | 'organic' | 'mirage' | 'rwa'
  onTabChange: (t: 'all' | 'new' | 'organic' | 'mirage' | 'rwa') => void
  textFilter: string
  onTextFilterChange: (q: string) => void
}) {
  const router = useRouter()
  const [sortBy, setSortBy] = useState<SortKey>('volume24h')
  const [desc, setDesc] = useState(true)
  const [page, setPage] = useState(1)
  const [showAll, setShowAll] = useState(false)
  const [remoteSearching, setRemoteSearching] = useState(false)
  const [remoteError, setRemoteError] = useState<string | null>(null)

  const cloneSet = useMemo(
    () => new Set(cloneSymbols.map(s => s.trim().toUpperCase())),
    [cloneSymbols],
  )

  const filtered = useMemo(() => {
    const base =
      activeTab === 'new'
        ? newPools
        : activeTab === 'rwa'
          ? rwaPools
          : activeTab === 'organic'
            ? pools.filter(p => p.regime === 'ORGANIC_CONVICTION')
            : activeTab === 'mirage'
              ? pools.filter(
                  p => p.regime === 'MIRAGE_WASH_RISK' || p.regime === 'THIN_BOOK_PUMP',
                )
              : pools

    const q = textFilter.trim().toLowerCase()
    const matched = q
      ? base.filter(
          p =>
            p.symbol.toLowerCase().includes(q) ||
            p.name.toLowerCase().includes(q) ||
            p.dexId.toLowerCase().includes(q) ||
            p.mint.toLowerCase().includes(q),
        )
      : base

    return [...matched].sort((a, b) => {
      const av = a[sortBy]
      const bv = b[sortBy]
      return desc ? bv - av : av - bv
    })
  }, [pools, newPools, rwaPools, activeTab, sortBy, desc, textFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const visibleRows = showAll
    ? filtered
    : filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  function toggleSort(key: SortKey) {
    setPage(1)
    if (sortBy === key) setDesc(d => !d)
    else {
      setSortBy(key)
      setDesc(true)
    }
  }

  async function handleRemoteSearch() {
    const q = textFilter.trim()
    if (q.length < 2 || remoteSearching) return
    setRemoteSearching(true)
    setRemoteError(null)
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`)
      const json = (await res.json()) as { results?: Array<{ mint?: string }> }
      const firstMint = json.results?.[0]?.mint
      if (firstMint) {
        router.push(`/token/${firstMint}`)
      } else {
        setRemoteError(`No Solana pool found for "${q}"`)
      }
    } catch {
      setRemoteError('Live search temporarily unavailable')
    } finally {
      setRemoteSearching(false)
    }
  }

  return (
    <section className="editorial-card rounded-lg p-4 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
            Audited Solana Screener
          </span>
          <h2 className="font-serif-display text-2xl font-semibold text-[var(--text-primary)]">
            Pool Integrity &amp; Wash-Churn Ledger
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={textFilter}
            onChange={e => {
              onTextFilterChange(e.target.value)
              setPage(1)
              setRemoteError(null)
            }}
            placeholder="Filter symbol, mint, or DEX..."
            aria-label="Filter screener by symbol or DEX"
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 font-mono-tabular text-xs text-[var(--text-primary)] placeholder-[var(--text-secondary)] focus:border-[var(--text-primary)] focus:outline-none"
          />

          <div className="flex flex-wrap gap-1.5 text-xs font-medium">
            {[
              { id: 'all', label: `All (${pools.length})` },
              { id: 'new', label: `New Launches (${newPools.length})` },
              { id: 'organic', label: `Organic (${pools.filter(p => p.regime === 'ORGANIC_CONVICTION').length})` },
              {
                id: 'mirage',
                label: `Mirage / Thin (${pools.filter(p => p.regime === 'MIRAGE_WASH_RISK' || p.regime === 'THIN_BOOK_PUMP').length})`,
              },
              { id: 'rwa', label: `Tokenized Stocks (${rwaPools.length})` },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setPage(1)
                  onTabChange(tab.id as typeof activeTab)
                }}
                className={`rounded-md border px-3 py-1.5 transition ${
                  activeTab === tab.id
                    ? 'border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b-2 border-[var(--border-hairline)] font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
              <th className="py-2 pr-3">Token / Pool</th>
              <th className="py-2 pr-3">
                <button type="button" onClick={() => toggleSort('quickScore')} className="hover:text-[var(--text-primary)]">
                  Score {sortBy === 'quickScore' ? (desc ? '↓' : '↑') : ''}
                </button>
              </th>
              <th className="py-2 pr-3">Regime</th>
              <th className="py-2 pr-3 text-right">
                <button type="button" onClick={() => toggleSort('priceChange24h')} className="hover:text-[var(--text-primary)]">
                  Price / 24h {sortBy === 'priceChange24h' ? (desc ? '↓' : '↑') : ''}
                </button>
              </th>
              <th className="py-2 pr-3 text-right">
                <button type="button" onClick={() => toggleSort('volume24h')} className="hover:text-[var(--text-primary)]">
                  24h Vol {sortBy === 'volume24h' ? (desc ? '↓' : '↑') : ''}
                </button>
              </th>
              <th className="py-2 pr-3 text-right">
                <button type="button" onClick={() => toggleSort('reserveUsd')} className="hover:text-[var(--text-primary)]">
                  Liquidity {sortBy === 'reserveUsd' ? (desc ? '↓' : '↑') : ''}
                </button>
              </th>
              <th className="py-2 pr-3 text-right">
                <button type="button" onClick={() => toggleSort('txsPerTrader')} className="hover:text-[var(--text-primary)]">
                  Txs/Trader {sortBy === 'txsPerTrader' ? (desc ? '↓' : '↑') : ''}
                </button>
              </th>
              <th className="py-2 pr-3 text-right">
                <button type="button" onClick={() => toggleSort('turnover24h')} className="hover:text-[var(--text-primary)]">
                  Vol/Liq {sortBy === 'turnover24h' ? (desc ? '↓' : '↑') : ''}
                </button>
              </th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-[var(--text-secondary)]">
                  <div className="flex flex-col items-center gap-3">
                    <span>No pools matched this filter in the current live snapshot.</span>
                    {textFilter.trim().length >= 2 && (
                      <button
                        type="button"
                        onClick={handleRemoteSearch}
                        disabled={remoteSearching}
                        className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--text-primary)] disabled:opacity-50"
                      >
                        {remoteSearching
                          ? `Searching Solana pools for "${textFilter.trim()}"...`
                          : `Search all Solana tokens for "${textFilter.trim()}"`}
                      </button>
                    )}
                    {remoteError && (
                      <span className="font-mono-tabular text-[11px] text-[var(--vermilion)]">
                        {remoteError}
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              visibleRows.map(p => (
                <tr
                  key={p.poolAddress}
                  className="border-b border-[var(--border-hairline)] transition hover:bg-[var(--bg-subtle)] last:border-b-0"
                >
                  <td className="py-2.5 pr-3">
                    <Link
                      href={`/token/${p.mint}`}
                      prefetch={false}
                      className="group flex items-center gap-2.5"
                    >
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.imageUrl}
                          alt={p.symbol}
                          className="h-7 w-7 rounded-full border border-[var(--border-hairline)] object-cover"
                        />
                      ) : (
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--cobalt-bg)] text-[10px] font-bold text-[var(--cobalt)]">
                          {p.symbol.slice(0, 2)}
                        </div>
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--text-primary)] group-hover:underline">
                          <span>{p.symbol}</span>
                          {cloneSet.has(p.symbol.trim().toUpperCase()) && (
                            <span className="rounded border border-[var(--vermilion)]/30 bg-[var(--vermilion-bg)] px-1.5 py-0.5 font-mono-tabular text-[9px] font-bold uppercase text-[var(--vermilion)]">
                              CLONE
                            </span>
                          )}
                          <span className="font-normal text-[var(--text-secondary)]">| {p.name}</span>
                        </div>
                        <div className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                          {formatDexLabel(p.dexId)} | {fmtCompact(p.uniqueTraders24h)} traders
                        </div>
                      </div>
                    </Link>
                  </td>
                  <td className="py-2.5 pr-3 font-mono-tabular">
                    <div className="flex items-center gap-2">
                      <span className="w-6 font-bold text-[var(--text-primary)]">{p.quickScore}</span>
                      <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-[var(--border-hairline)] sm:block">
                        <div
                          className={`h-full ${
                            p.quickScore >= 68
                              ? 'bg-[#10B981]'
                              : p.quickScore >= 46
                                ? 'bg-[#F59E0B]'
                                : 'bg-[#EF4444]'
                          }`}
                          style={{ width: `${p.quickScore}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <RegimeBadge regime={p.regime} short />
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono-tabular">
                    <div className="font-semibold text-[var(--text-primary)]">{fmtPrice(p.priceUsd)}</div>
                    <div className={p.priceChange24h >= 0 ? 'text-[var(--emerald)]' : 'text-[var(--vermilion)]'}>
                      {fmtPct(p.priceChange24h)}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono-tabular font-medium text-[var(--text-primary)]">
                    {fmtUsd(p.volume24h)}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono-tabular text-[var(--text-secondary)]">
                    {fmtUsd(p.reserveUsd)}
                  </td>
                  <td
                    className={`py-2.5 pr-3 text-right font-mono-tabular font-semibold ${
                      p.txsPerTrader >= 15 ? 'text-[var(--vermilion)]' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {fmtRatio(p.txsPerTrader)}
                  </td>
                  <td
                    className={`py-2.5 pr-3 text-right font-mono-tabular ${
                      p.turnover24h >= 20 ? 'font-semibold text-[var(--vermilion)]' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {fmtRatio(p.turnover24h)}
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        href={`/token/${p.mint}`}
                        prefetch={false}
                        className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--text-primary)]"
                      >
                        Audit
                      </Link>
                      {p.mint !== JUP_MINT && (
                        <Link
                          href={`/compare?a=${JUP_MINT}&b=${p.mint}`}
                          prefetch={false}
                          className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-1 font-mono-tabular text-[11px] text-[var(--text-secondary)] transition hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]"
                        >
                          Vs
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3">
        <div className="flex flex-wrap items-center gap-2">
          {filtered.length > PAGE_SIZE && !showAll && (
            <>
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)] disabled:opacity-40"
              >
                Prev
              </button>
              <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                Page {safePage} of {totalPages} ({filtered.length} pools)
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)] disabled:opacity-40"
              >
                Next
              </button>
            </>
          )}
          {filtered.length > PAGE_SIZE ? (
            <button
              type="button"
              onClick={() => {
                setShowAll(s => !s)
                setPage(1)
              }}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)]"
            >
              {showAll ? `Paginate (${PAGE_SIZE}/page)` : `Show All (${filtered.length})`}
            </button>
          ) : (
            <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
              Showing {visibleRows.length} pools
            </span>
          )}
        </div>
        <CoinGeckoAttribution />
      </div>
    </section>
  )
}
