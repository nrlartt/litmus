'use client'

import { fmtCompact, fmtPct, fmtPrice, fmtRatio, fmtUsd } from '@/src/lib/forensics/format'
import { REGIME_META } from '@/src/lib/forensics/scoring'
import type { PoolSignal, RegimeId } from '@/src/lib/forensics/types'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { CoinGeckoAttribution } from '../CoinGeckoAttribution'
import { RegimeBadge } from '../RegimeBadge'

const TONE_HEX: Record<RegimeId, string> = {
  ORGANIC_CONVICTION: '#0E7650',
  STEALTH_ACCUMULATION: '#1E4D8C',
  CROWDED_MOMENTUM: '#B5680A',
  THIN_BOOK_PUMP: '#C12E26',
  MIRAGE_WASH_RISK: '#C12E26',
  WHALE_DISTRIBUTION: '#B5680A',
}

const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'

interface MirageMapProps {
  pools: PoolSignal[]
}

export function MirageMap({ pools }: MirageMapProps) {
  const router = useRouter()
  const [zoom, setZoom] = useState<'full' | 'organic'>('full')
  const [selected, setSelected] = useState<PoolSignal | null>(null)

  const activePool = selected ?? pools[0] ?? null

  const W = 780
  const H = 430
  const PAD = { top: 38, right: 34, bottom: 52, left: 62 }
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom

  const xTicks = zoom === 'organic' ? [1, 2, 3, 5, 8, 12] : [1, 2, 5, 10, 25, 50, 100]
  const yTicks = zoom === 'organic' ? [0.2, 0.5, 1, 2, 5, 12] : [0.2, 1, 5, 25, 100]

  const xMinLog = zoom === 'organic' ? Math.log10(0.85) : Math.log10(0.75)
  const xMaxLog = zoom === 'organic' ? Math.log10(15) : Math.log10(210)
  const yMinLog = zoom === 'organic' ? Math.log10(0.14) : Math.log10(0.14)
  const yMaxLog = zoom === 'organic' ? Math.log10(18) : Math.log10(280)

  function scaleX(txsPerTrader: number): number {
    const lo = zoom === 'organic' ? 0.9 : 0.85
    const hi = zoom === 'organic' ? 14 : 130
    const clamped = Math.max(lo, Math.min(hi, txsPerTrader))
    return PAD.left + ((Math.log10(clamped) - xMinLog) / (xMaxLog - xMinLog)) * plotW
  }

  function scaleY(turnover: number): number {
    const hi = zoom === 'organic' ? 16 : 125
    const clamped = Math.max(0.18, Math.min(hi, turnover))
    return PAD.top + plotH - ((Math.log10(clamped) - yMinLog) / (yMaxLog - yMinLog)) * plotH
  }

  const visiblePools = useMemo(() => {
    if (zoom === 'organic') {
      return pools.filter(p => p.txsPerTrader <= 14 && p.turnover24h <= 16)
    }
    return pools
  }, [pools, zoom])

  const maxVol = useMemo(() => Math.max(1, ...visiblePools.map(p => p.volume24h)), [visiblePools])

  const plotted = useMemo(() => {
    const items = visiblePools.map(p => {
      const cx = scaleX(p.txsPerTrader)
      const cy = scaleY(p.turnover24h)
      const ratio = Math.sqrt(Math.max(0, p.volume24h) / maxVol)
      const r = 6 + ratio * 20
      return { pool: p, cx, cy, r }
    })

    const candidates = [...items].sort((a, b) => b.pool.volume24h - a.pool.volume24h)
    const boxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = []
    const labeledIds = new Set<string>()

    for (const item of candidates) {
      if (labeledIds.size >= 8) break
      const labelW = Math.max(42, item.pool.symbol.length * 8.5 + 14)
      const labelH = 18
      const lx1 = item.cx - labelW / 2
      const ly1 = item.cy - item.r - labelH - 4
      const lx2 = lx1 + labelW
      const ly2 = ly1 + labelH
      if (lx1 < PAD.left + 4 || lx2 > W - PAD.right - 4 || ly1 < PAD.top + 2) continue
      const collides = boxes.some(b => !(lx2 < b.x1 || lx1 > b.x2 || ly2 < b.y1 || ly1 > b.y2))
      if (!collides) {
        boxes.push({ x1: lx1, y1: ly1, x2: lx2, y2: ly2 })
        labeledIds.add(item.pool.poolAddress)
      }
    }

    return items.map(it => ({ ...it, showLabel: labeledIds.has(it.pool.poolAddress) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visiblePools, maxVol, zoom])

  const thresholdX = scaleX(12)
  const thresholdY = scaleY(15)

  return (
    <div className="broadsheet-card rounded-md p-4 sm:p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[#5C5952]">
            Spot Dispersion Map
          </span>
          <h2 className="font-serif-display text-2xl font-semibold text-[#141412]">
            Where Volume Is Real vs. Recirculated
          </h2>
          <p className="text-xs text-[#5C5952]">
            Bubble size tracks 24h USD volume. Further left means broader unique wallet breadth; higher up means faster turnover against pool depth.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded border border-[#DDD7CA] bg-[#F6F3EC] p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setZoom('full')}
              className={`rounded px-2.5 py-1 transition ${
                zoom === 'full' ? 'bg-[#141412] text-[#FDFBF7]' : 'text-[#5C5952] hover:text-[#141412]'
              }`}
            >
              Full View
            </button>
            <button
              type="button"
              onClick={() => setZoom('organic')}
              className={`rounded px-2.5 py-1 transition ${
                zoom === 'organic' ? 'bg-[#141412] text-[#FDFBF7]' : 'text-[#5C5952] hover:text-[#141412]'
              }`}
            >
              Zoom Organic Zone
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-9 overflow-x-auto">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto w-full min-w-[540px] select-none"
            role="img"
            aria-label="Solana Mirage Map comparing trades per trader and liquidity turnover"
          >
            {/* Shading */}
            {zoom === 'full' && (
              <>
                <rect
                  x={PAD.left}
                  y={thresholdY}
                  width={Math.max(0, thresholdX - PAD.left)}
                  height={Math.max(0, PAD.top + plotH - thresholdY)}
                  fill="#E4F3EC"
                  fillOpacity={0.36}
                />
                <rect
                  x={thresholdX}
                  y={PAD.top}
                  width={Math.max(0, PAD.left + plotW - thresholdX)}
                  height={Math.max(0, thresholdY - PAD.top)}
                  fill="#FCEAE8"
                  fillOpacity={0.4}
                />
              </>
            )}

            {/* Grid */}
            {xTicks.map(t => {
              const x = scaleX(t)
              return (
                <g key={`x-${t}`}>
                  <line x1={x} y1={PAD.top} x2={x} y2={PAD.top + plotH} stroke="#DDD7CA" strokeDasharray="3 3" />
                  <text
                    x={x}
                    y={PAD.top + plotH + 18}
                    textAnchor="middle"
                    className="fill-[#5C5952] text-[10px]"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {t}x
                  </text>
                </g>
              )
            })}
            {yTicks.map(t => {
              const y = scaleY(t)
              return (
                <g key={`y-${t}`}>
                  <line x1={PAD.left} y1={y} x2={PAD.left + plotW} y2={y} stroke="#DDD7CA" strokeDasharray="3 3" />
                  <text
                    x={PAD.left - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-[#5C5952] text-[10px]"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {t}x
                  </text>
                </g>
              )
            })}

            {zoom === 'full' && (
              <>
                <line x1={thresholdX} y1={PAD.top} x2={thresholdX} y2={PAD.top + plotH} stroke="#C12E26" strokeOpacity={0.35} strokeDasharray="5 4" />
                <line x1={PAD.left} y1={thresholdY} x2={PAD.left + plotW} y2={thresholdY} stroke="#C12E26" strokeOpacity={0.35} strokeDasharray="5 4" />
              </>
            )}

            <text x={PAD.left + plotW / 2} y={H - 10} textAnchor="middle" className="fill-[#5C5952] text-[11px] font-medium">
              Trades per Unique Wallet (24h, log scale) -&gt;
            </text>
            <text
              x={16}
              y={PAD.top + plotH / 2}
              textAnchor="middle"
              transform={`rotate(-90 16 ${PAD.top + plotH / 2})`}
              className="fill-[#5C5952] text-[11px] font-medium"
            >
              24h Volume / Pool Liquidity (log) -&gt;
            </text>

            <rect x={PAD.left} y={PAD.top} width={plotW} height={plotH} fill="none" stroke="#141412" strokeOpacity={0.25} />

            {plotted.map(({ pool, cx, cy, r, showLabel }) => {
              const fill = TONE_HEX[pool.regime]
              const isSelected = activePool?.poolAddress === pool.poolAddress
              return (
                <g
                  key={pool.poolAddress}
                  className="cursor-pointer"
                  onMouseEnter={() => setSelected(pool)}
                  onClick={() => router.push(`/token/${pool.mint}`)}
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill={fill}
                    fillOpacity={isSelected ? 0.92 : 0.62}
                    stroke={isSelected ? '#141412' : '#FDFBF7'}
                    strokeWidth={isSelected ? 2.4 : 1.2}
                  />
                  {showLabel && (
                    <text
                      x={cx}
                      y={cy - r - 5}
                      textAnchor="middle"
                      className="pointer-events-none fill-[#141412] text-[10px] font-semibold"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {pool.symbol}
                    </text>
                  )}
                </g>
              )
            })}

            {zoom === 'full' && (
              <g className="pointer-events-none">
                <rect x={PAD.left + 6} y={PAD.top + plotH - 24} width={174} height={18} rx={3} fill="#FDFBF7" fillOpacity={0.9} />
                <text x={PAD.left + 12} y={PAD.top + plotH - 11} className="fill-[#0E7650] text-[10px] font-bold tracking-wider" style={{ fontFamily: 'var(--font-mono)' }}>
                  DEEP ORGANIC CONVICTION
                </text>
                <rect x={W - PAD.right - 134} y={PAD.top + 6} width={128} height={18} rx={3} fill="#FDFBF7" fillOpacity={0.92} />
                <text x={W - PAD.right - 12} y={PAD.top + 19} textAnchor="end" className="fill-[#C12E26] text-[10px] font-bold tracking-wider" style={{ fontFamily: 'var(--font-mono)' }}>
                  MIRAGE WASH ZONE
                </text>
              </g>
            )}
          </svg>
        </div>

        {/* Pinned Live Inspector Card */}
        <aside className="flex flex-col justify-between rounded-md border border-[#DDD7CA] bg-[#F6F3EC] p-4 lg:col-span-3">
          {activePool ? (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2 border-b border-[#DDD7CA] pb-2.5">
                <div>
                  <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#5C5952]">
                    Hovered Pool Focus
                  </div>
                  <div className="font-serif-display text-2xl font-bold text-[#141412]">
                    {activePool.symbol}
                  </div>
                  <div className="text-xs text-[#5C5952]">{activePool.name}</div>
                </div>
                <div className="font-mono-tabular text-right">
                  <div className="text-2xl font-extrabold text-[#141412]">{activePool.quickScore}</div>
                  <div className="text-[10px] text-[#5C5952]">/100</div>
                </div>
              </div>

              <RegimeBadge regime={activePool.regime} />

              <dl className="grid grid-cols-2 gap-2.5 pt-1 font-mono-tabular text-xs">
                <div>
                  <dt className="text-[10px] uppercase text-[#5C5952]">Price / 24h</dt>
                  <dd className="font-semibold text-[#141412]">
                    {fmtPrice(activePool.priceUsd)}{' '}
                    <span className={activePool.priceChange24h >= 0 ? 'text-[#0E7650]' : 'text-[#C12E26]'}>
                      {fmtPct(activePool.priceChange24h)}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-[#5C5952]">24h Volume</dt>
                  <dd className="font-semibold text-[#141412]">{fmtUsd(activePool.volume24h)}</dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-[#5C5952]">Pool Depth</dt>
                  <dd className="font-semibold text-[#141412]">{fmtUsd(activePool.reserveUsd)}</dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-[#5C5952]">Txs / Wallet</dt>
                  <dd className="font-semibold text-[#141412]">{fmtRatio(activePool.txsPerTrader)}</dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-[#5C5952]">Unique Traders</dt>
                  <dd className="font-semibold text-[#141412]">{fmtCompact(activePool.uniqueTraders24h)}</dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase text-[#5C5952]">Vol / Liq</dt>
                  <dd className="font-semibold text-[#141412]">{fmtRatio(activePool.turnover24h)}</dd>
                </div>
              </dl>

              <div className="flex flex-col gap-2 pt-2">
                <Link
                  href={`/token/${activePool.mint}`}
                  className="w-full rounded border border-[#141412] bg-[#141412] px-3 py-2 text-center font-mono-tabular text-xs font-semibold text-[#FDFBF7] hover:bg-[#2a2a26]"
                >
                  Open Full Audit -&gt;
                </Link>
                {activePool.mint !== JUP_MINT && (
                  <Link
                    href={`/compare?a=${JUP_MINT}&b=${activePool.mint}`}
                    className="w-full rounded border border-[#DDD7CA] bg-[#FDFBF7] px-3 py-1.5 text-center font-mono-tabular text-xs font-medium text-[#141412] hover:border-[#141412]"
                  >
                    Compare vs JUP
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="text-xs text-[#5C5952]">Hover any pool dot to inspect metrics.</div>
          )}

          <div className="mt-4 border-t border-[#DDD7CA] pt-2.5 flex items-center justify-between">
            <span className="text-[10px] text-[#5C5952]">{REGIME_META.ORGANIC_CONVICTION.shortLabel}: low churn</span>
            <CoinGeckoAttribution compact />
          </div>
        </aside>
      </div>
    </div>
  )
}
