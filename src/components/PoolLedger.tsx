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

    return [...base].sort((a, b) => {
      const av = a[sortBy]
      const bv = b[sortBy]
      return desc ? bv - av : av - bv
    })
  }, [pools, rwaPools, activeTab, sortBy, desc])

  function toggleSort(key: SortKey) {
    if (sortBy === key) setDesc(d => !d)
    else {
      setSortBy(key)
      setDesc(true)
    }
  }

  return (
    <section className="broadsheet-card rounded-md p-4 sm:p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[#5C5952]">
            Audited Solana Screener
          </span>
          <h2 className="font-serif-display text-2xl font-semibold text-[#141412]">
            Pool Integrity &amp; Wash-Churn Ledger
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs font-medium">
          {[
            { id: 'all', label: `All Active (${pools.length})` },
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
              className={`rounded border px-3 py-1.5 transition ${
                activeTab === tab.id
                  ? 'border-[#141412] bg-[#141412] text-[#FDFBF7]'
                  : 'border-[#DDD7CA] bg-[#F6F3EC] text-[#141412] hover:border-[#141412]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b-2 border-[#141412]/20 font-mono-tabular text-[10px] uppercase tracking-wider text-[#5C5952]">
              <th className="py-2 pr-3">Token / Pool</th>
              <th className="py-2 pr-3">
                <button type="button" onClick={() => toggleSort('quickScore')} className="hover:text-[#141412]">
                  Score {sortBy === 'quickScore' ? (desc ? '↓' : '↑') : ''}
                </button>
              </th>
              <th className="py-2 pr-3">Regime</th>
              <th className="py-2 pr-3 text-right">
                <button type="button" onClick={() => toggleSort('priceChange24h')} className="hover:text-[#141412]">
                  Price / 24h {sortBy === 'priceChange24h' ? (desc ? '↓' : '↑') : ''}
                </button>
              </th>
              <th className="py-2 pr-3 text-right">
                <button type="button" onClick={() => toggleSort('volume24h')} className="hover:text-[#141412]">
                  24h Vol {sortBy === 'volume24h' ? (desc ? '↓' : '↑') : ''}
                </button>
              </th>
              <th className="py-2 pr-3 text-right">
                <button type="button" onClick={() => toggleSort('reserveUsd')} className="hover:text-[#141412]">
                  Liquidity {sortBy === 'reserveUsd' ? (desc ? '↓' : '↑') : ''}
                </button>
              </th>
              <th className="py-2 pr-3 text-right">
                <button type="button" onClick={() => toggleSort('txsPerTrader')} className="hover:text-[#141412]">
                  Txs/Trader {sortBy === 'txsPerTrader' ? (desc ? '↓' : '↑') : ''}
                </button>
              </th>
              <th className="py-2 pr-3 text-right">
                <button type="button" onClick={() => toggleSort('turnover24h')} className="hover:text-[#141412]">
                  Vol/Liq {sortBy === 'turnover24h' ? (desc ? '↓' : '↑') : ''}
                </button>
              </th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-[#5C5952]">
                  No pools matched this filter in the current live snapshot.
                </td>
              </tr>
            ) : (
              filtered.map(p => (
                <tr
                  key={p.poolAddress}
                  className="border-b border-[#DDD7CA]/60 hover:bg-[#F6F3EC]/70 last:border-b-0"
                >
                  <td className="py-2.5 pr-3">
                    <Link href={`/token/${p.mint}`} className="group flex items-center gap-2.5">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.imageUrl}
                          alt={p.symbol}
                          className="h-7 w-7 rounded-full border border-[#DDD7CA] object-cover"
                        />
                      ) : (
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E8EFF8] text-[10px] font-bold text-[#1E4D8C]">
                          {p.symbol.slice(0, 2)}
                        </div>
                      )}
                      <div>
                        <div className="font-semibold text-[#141412] group-hover:underline">
                          {p.symbol}{' '}
                          <span className="font-normal text-[#5C5952]">| {p.name}</span>
                        </div>
                        <div className="font-mono-tabular text-[10px] text-[#5C5952]">
                          {formatDexLabel(p.dexId)} | {fmtCompact(p.uniqueTraders24h)} traders
                        </div>
                      </div>
                    </Link>
                  </td>
                  <td className="py-2.5 pr-3 font-mono-tabular font-bold text-[#141412]">
                    {p.quickScore}
                    <span className="font-normal text-[#5C5952]">/100</span>
                  </td>
                  <td className="py-2.5 pr-3">
                    <RegimeBadge regime={p.regime} short />
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono-tabular">
                    <div className="font-semibold text-[#141412]">{fmtPrice(p.priceUsd)}</div>
                    <div className={p.priceChange24h >= 0 ? 'text-[#0E7650]' : 'text-[#C12E26]'}>
                      {fmtPct(p.priceChange24h)}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono-tabular font-medium">
                    {fmtUsd(p.volume24h)}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono-tabular text-[#5C5952]">
                    {fmtUsd(p.reserveUsd)}
                  </td>
                  <td
                    className={`py-2.5 pr-3 text-right font-mono-tabular font-semibold ${
                      p.txsPerTrader >= 15 ? 'text-[#C12E26]' : 'text-[#141412]'
                    }`}
                  >
                    {fmtRatio(p.txsPerTrader)}
                  </td>
                  <td
                    className={`py-2.5 pr-3 text-right font-mono-tabular ${
                      p.turnover24h >= 20 ? 'font-semibold text-[#C12E26]' : 'text-[#5C5952]'
                    }`}
                  >
                    {fmtRatio(p.turnover24h)}
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        href={`/token/${p.mint}`}
                        className="rounded border border-[#141412] px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-[#141412] hover:bg-[#141412] hover:text-[#FDFBF7]"
                      >
                        Audit
                      </Link>
                      {p.mint !== JUP_MINT && (
                        <Link
                          href={`/compare?a=${JUP_MINT}&b=${p.mint}`}
                          className="rounded border border-[#DDD7CA] bg-[#F6F3EC] px-2 py-1 font-mono-tabular text-[11px] text-[#5C5952] hover:border-[#141412] hover:text-[#141412]"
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

      <div className="mt-3 flex justify-end border-t border-[#DDD7CA]/60 pt-2.5">
        <CoinGeckoAttribution />
      </div>
    </section>
  )
}
