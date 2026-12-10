'use client'

import { fmtCompact, fmtPct, fmtPrice, fmtRatio, fmtUsd } from '@/src/lib/forensics/format'
import { formatDexLabel } from '@/src/lib/forensics/scoring'
import type { PoolSignal } from '@/src/lib/forensics/types'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'
import { RegimeBadge } from './RegimeBadge'

type SortKey = 'quickScore' | 'volume24h' | 'txsPerTrader' | 'turnover24h' | 'reserveUsd' | 'priceChange24h'

const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'

export function PoolLedger({
  pools,
  rwaPools,
  activeTab,
  onTabChange,
}: {
  pools: PoolSignal[]
  rwaPools: PoolSignal[]
  activeTab: 'all' | 'organic' | 'mirage' | 'rwa'
  onTabChange: (t: 'all' | 'organic' | 'mirage' | 'rwa') => void
}) {
  const [sortBy, setSortBy] = useState<SortKey>('volume24h')
  const [desc, setDesc] = useState(true)
  const [textFilter, setTextFilter] = useState('')
  const [showAll, setShowAll] = useState(false)

  const filtered = useMemo(() => {
    const base =
      activeTab === 'rwa'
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
            p.dexId.toLowerCase().includes(q),
        )
      : base

    return [...matched].sort((a, b) => {
      const av = a[sortBy]
      const bv = b[sortBy]
      return desc ? bv - av : av - bv
    })
  }, [pools, rwaPools, activeTab, sortBy, desc, textFilter])

  const visibleRows = showAll ? filtered : filtered.slice(0, 12)

  function toggleSort(key: SortKey) {
    if (sortBy === key) setDesc(d => !d)
    else {
      setSortBy(key)
      setDesc(true)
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
            onChange={e => setTextFilter(e.target.value)}
            placeholder="Filter symbol or DEX..."
            aria-label="Filter screener by symbol or DEX"
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 font-mono-tabular text-xs text-[var(--text-primary)] placeholder-[var(--text-secondary)] focus:border-[var(--text-primary)] focus:outline-none"
          />

          <div className="flex flex-wrap gap-1.5 text-xs font-medium">
            {[
              { id: 'all', label: `All (${pools.length})` },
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
                onClick={() => onTabChange(tab.id as typeof activeTab)}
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
                  No pools matched this filter in the current live snapshot.
                </td>
              </tr>
            ) : (
              visibleRows.map(p => (
                <tr
                  key={p.poolAddress}
                  className="border-b border-[var(--border-hairline)] transition hover:bg-[var(--bg-subtle)] last:border-b-0"
                >
                  <td className="py-2.5 pr-3">
                    <Link href={`/token/${p.mint}`} className="group flex items-center gap-2.5">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.imageUrl}
                          alt={p.symbol}
                          className="h-7 w-7 rounded-full border border-[var(--border-hairline)] object-cover"
                        />
                      ) : (
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E8EFF8] text-[10px] font-bold text-[#1E4D8C]">
                          {p.symbol.slice(0, 2)}
                        </div>
                      )}
                      <div>
                        <div className="font-semibold text-[var(--text-primary)] group-hover:underline">
                          {p.symbol}{' '}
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
                              ? 'bg-[#0E7650]'
                              : p.quickScore >= 46
                                ? 'bg-[#B5680A]'
                                : 'bg-[#C12E26]'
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
                    <div className={p.priceChange24h >= 0 ? 'text-[#0E7650]' : 'text-[#C12E26]'}>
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
                      p.txsPerTrader >= 15 ? 'text-[#C12E26]' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {fmtRatio(p.txsPerTrader)}
                  </td>
                  <td
                    className={`py-2.5 pr-3 text-right font-mono-tabular ${
                      p.turnover24h >= 20 ? 'font-semibold text-[#C12E26]' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {fmtRatio(p.turnover24h)}
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        href={`/token/${p.mint}`}
                        className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--text-primary)]"
                      >
                        Audit
                      </Link>
                      {p.mint !== JUP_MINT && (
                        <Link
                          href={`/compare?a=${JUP_MINT}&b=${p.mint}`}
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
        {filtered.length > 12 ? (
          <button
            type="button"
            onClick={() => setShowAll(s => !s)}
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)]"
          >
            {showAll ? 'Show top 12 rows' : `Show all ${filtered.length} audited pools`}
          </button>
        ) : (
          <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
            Showing {visibleRows.length} pools
          </span>
        )}
        <CoinGeckoAttribution />
      </div>
    </section>
  )
}
