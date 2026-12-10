'use client'

import {
  fmtCompact,
  fmtPct,
  fmtPrice,
  fmtRatio,
  fmtUsd,
  shortAddr,
} from '@/src/lib/forensics/format'
import type { PoolSignal, RegimeId } from '@/src/lib/forensics/types'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { CoinGeckoAttribution } from '../CoinGeckoAttribution'
import { RegimeBadge } from '../RegimeBadge'
import { ScoreGauge } from '../ScoreGauge'

const TONE_HEX: Record<RegimeId, string> = {
  ORGANIC_CONVICTION: '#0E7650',
  STEALTH_ACCUMULATION: '#1E4D8C',
  CROWDED_MOMENTUM: '#B5680A',
  THIN_BOOK_PUMP: '#C12E26',
  MIRAGE_WASH_RISK: '#C12E26',
  WHALE_DISTRIBUTION: '#B5680A',
}

const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

function describePoolDiagnosis(pool: PoolSignal): string {
  if (pool.regime === 'MIRAGE_WASH_RISK') {
    return `${fmtRatio(pool.txsPerTrader)} trades per wallet across ${fmtCompact(pool.uniqueTraders24h)} wallets points to repetitive churn outpacing broad buyer depth.`
  }
  if (pool.regime === 'THIN_BOOK_PUMP') {
    return `${fmtRatio(pool.turnover24h)} turnover against ${fmtUsd(pool.reserveUsd)} pool depth signals fragile liquidity under exit stress.`
  }
  if (pool.regime === 'ORGANIC_CONVICTION') {
    return `Broad ${fmtCompact(pool.uniqueTraders24h)}-wallet participation (${fmtRatio(pool.txsPerTrader)}/wallet) backed by ${fmtUsd(pool.reserveUsd)} book depth.`
  }
  if (pool.regime === 'STEALTH_ACCUMULATION') {
    return `Measured ${fmtRatio(pool.txsPerTrader)} churn with steady spot buying across ${fmtCompact(pool.uniqueTraders24h)} participants.`
  }
  if (pool.regime === 'WHALE_DISTRIBUTION') {
    return `Sell flow (${fmtCompact(pool.sells24h)} sells) outweighs buyer breadth while book depth stands at ${fmtUsd(pool.reserveUsd)}.`
  }
  return `Active ${fmtCompact(pool.uniqueTraders24h)} traders pushing ${fmtRatio(pool.turnover24h)} 24h turnover relative to depth.`
}

function formatPoolListedDate(poolCreatedAt: string | null): string | null {
  if (!poolCreatedAt || poolCreatedAt.length < 10) return null
  return `Pool since ${poolCreatedAt.slice(0, 10)}`
}

interface MirageMapProps {
  pools: PoolSignal[]
}

export function MirageMap({ pools }: MirageMapProps) {
  const router = useRouter()
  const [zoom, setZoom] = useState<'full' | 'organic'>('full')
  const [hoveredAddress, setHoveredAddress] = useState<string | null>(null)
  const [pinnedPool, setPinnedPool] = useState<PoolSignal | null>(null)
  const [copiedMint, setCopiedMint] = useState(false)

  const activePool = pinnedPool ?? pools[0] ?? null
  const quickSwitchPools = useMemo(() => pools.slice(0, 4), [pools])

  const W = 780
  const H = 430
  const PAD = { top: 38, right: 34, bottom: 52, left: 62 }
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom

  const xTicks = zoom === 'organic' ? [1, 2, 3, 5, 8, 12] : [1, 2, 5, 10, 25, 50, 100]
  const yTicks = zoom === 'organic' ? [0.2, 0.5, 1, 2, 5, 12] : [0.2, 1, 5, 25, 100]

  const xMinLog = zoom === 'organic' ? Math.log10(0.85) : Math.log10(0.75)
  const xMaxLog = zoom === 'organic' ? Math.log10(15) : Math.log10(210)
  const yMinLog = Math.log10(0.14)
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
    <div className="editorial-card rounded-lg p-4 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
            Spot Dispersion Map
          </span>
          <h2 className="font-serif-display text-2xl font-semibold text-[var(--text-primary)]">
            Where Volume Is Real vs. Recirculated
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Hover any pool to isolate it; click to open its full flow dossier. Bubble area tracks 24h USD volume.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setZoom('full')}
              className={`rounded px-3 py-1 transition ${
                zoom === 'full' ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Full View
            </button>
            <button
              type="button"
              onClick={() => setZoom('organic')}
              className={`rounded px-3 py-1 transition ${
                zoom === 'organic' ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Zoom Organic Zone
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        <div
          className="min-w-0 overflow-x-auto lg:col-span-8"
          onMouseLeave={() => setHoveredAddress(null)}
        >
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto max-h-[540px] w-full min-w-[540px] select-none"
            role="img"
            aria-label="Solana Mirage Map comparing trades per trader and liquidity turnover"
          >
            {zoom === 'full' && (
              <>
                <rect
                  x={PAD.left}
                  y={thresholdY}
                  width={Math.max(0, thresholdX - PAD.left)}
                  height={Math.max(0, PAD.top + plotH - thresholdY)}
                  fill="#E4F3EC"
                  fillOpacity={0.34}
                />
                <rect
                  x={thresholdX}
                  y={PAD.top}
                  width={Math.max(0, PAD.left + plotW - thresholdX)}
                  height={Math.max(0, thresholdY - PAD.top)}
                  fill="#FCEAE8"
                  fillOpacity={0.38}
                />
              </>
            )}

            {xTicks.map(t => {
              const x = scaleX(t)
              return (
                <g key={`x-${t}`}>
                  <line x1={x} y1={PAD.top} x2={x} y2={PAD.top + plotH} stroke="var(--border-hairline)" strokeDasharray="3 3" />
                  <text
                    x={x}
                    y={PAD.top + plotH + 18}
                    textAnchor="middle"
                    fill="var(--text-secondary)"
                    className="text-[10px]"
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
                  <line x1={PAD.left} y1={y} x2={PAD.left + plotW} y2={y} stroke="var(--border-hairline)" strokeDasharray="3 3" />
                  <text
                    x={PAD.left - 8}
                    y={y + 3}
                    textAnchor="end"
                    fill="var(--text-secondary)"
                    className="text-[10px]"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {t}x
                  </text>
                </g>
              )
            })}

            {zoom === 'full' && (
              <>
                <line x1={thresholdX} y1={PAD.top} x2={thresholdX} y2={PAD.top + plotH} stroke="#C12E26" strokeOpacity={0.4} strokeDasharray="5 4" />
                <line x1={PAD.left} y1={thresholdY} x2={PAD.left + plotW} y2={thresholdY} stroke="#C12E26" strokeOpacity={0.4} strokeDasharray="5 4" />
              </>
            )}

            <text x={PAD.left + plotW / 2} y={H - 10} textAnchor="middle" fill="var(--text-secondary)" className="text-[11px] font-medium">
              Trades per Unique Wallet (24h, log scale) -&gt;
            </text>
            <text
              x={16}
              y={PAD.top + plotH / 2}
              textAnchor="middle"
              transform={`rotate(-90 16 ${PAD.top + plotH / 2})`}
              fill="var(--text-secondary)"
              className="text-[11px] font-medium"
            >
              24h Volume / Pool Liquidity (log) -&gt;
            </text>

            <rect x={PAD.left} y={PAD.top} width={plotW} height={plotH} fill="none" stroke="var(--text-primary)" strokeOpacity={0.22} />

            {plotted.map(({ pool, cx, cy, r, showLabel }) => {
              const fill = TONE_HEX[pool.regime]
              const isHovered = hoveredAddress === pool.poolAddress
              const dimmed = hoveredAddress !== null && !isHovered
              return (
                <g
                  key={pool.poolAddress}
                  className="cursor-pointer transition-opacity duration-150"
                  style={{ opacity: dimmed ? 0.25 : 1 }}
                  onMouseEnter={() => {
                    setHoveredAddress(pool.poolAddress)
                    setPinnedPool(pool)
                  }}
                  onClick={() => router.push(`/token/${pool.mint}`)}
                >
                  {isHovered && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r + 5}
                      fill="none"
                      stroke="var(--text-primary)"
                      strokeWidth={1.5}
                      strokeDasharray="3 2"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill={fill}
                    fillOpacity={isHovered ? 0.94 : 0.72}
                    stroke={isHovered ? 'var(--text-primary)' : 'var(--bg-surface)'}
                    strokeWidth={isHovered ? 2.2 : 1.2}
                  />
                  {(showLabel || isHovered) && (
                    <text
                      x={cx}
                      y={cy - r - 6}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      className="pointer-events-none text-[10px] font-bold"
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
                <rect x={PAD.left + 6} y={PAD.top + plotH - 24} width={174} height={18} rx={3} fill="var(--bg-surface)" fillOpacity={0.9} />
                <text x={PAD.left + 12} y={PAD.top + plotH - 11} fill="var(--emerald)" className="text-[10px] font-bold tracking-wider" style={{ fontFamily: 'var(--font-mono)' }}>
                  DEEP ORGANIC CONVICTION
                </text>
                <rect x={W - PAD.right - 134} y={PAD.top + 6} width={128} height={18} rx={3} fill="var(--bg-surface)" fillOpacity={0.9} />
                <text x={W - PAD.right - 12} y={PAD.top + 19} textAnchor="end" fill="var(--vermilion)" className="text-[10px] font-bold tracking-wider" style={{ fontFamily: 'var(--font-mono)' }}>
                  MIRAGE WASH ZONE
                </text>
              </g>
            )}
          </svg>
        </div>

        {/* Theme-Adaptive Zero-Gap Rich Focus Inspector */}
        <aside className="obsidian-panel self-start rounded-lg p-4 lg:col-span-4 space-y-3.5">
          {activePool ? (
            (() => {
              const totalTx = Math.max(1, activePool.buys24h + activePool.sells24h)
              const buyPct = (activePool.buys24h / totalTx) * 100
              const sellPct = 100 - buyPct
              const churnPct = Math.min(100, (activePool.txsPerTrader / 24) * 100)
              const turnoverPct = Math.min(100, (activePool.turnover24h / 30) * 100)
              const compareTarget = activePool.mint === JUP_MINT ? BONK_MINT : JUP_MINT
              const compareLabel = activePool.mint === JUP_MINT ? 'BONK' : 'JUP'
              const capVal = activePool.marketCapUsd ?? activePool.fdvUsd

              return (
                <div className="space-y-3">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-2 border-b border-[var(--panel-border)] pb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                        <span>Pool Inspector</span>
                        <span className="rounded border border-[var(--panel-border)] bg-[var(--panel-inset)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--text-primary)]">
                          {activePool.dexId || 'SOL DEX'}
                        </span>
                      </div>
                      <div className="font-serif-display mt-0.5 truncate text-2xl font-bold text-[var(--text-primary)]">
                        {activePool.symbol}
                      </div>
                      <div className="truncate text-xs text-[var(--text-secondary)]">{activePool.name}</div>
                    </div>
                    <ScoreGauge score={activePool.quickScore} label="Score" size={80} />
                  </div>

                  {/* Verdict & Automated Diagnosis */}
                  <div className="space-y-2 rounded-md border border-[var(--panel-border)] bg-[var(--panel-inset)] p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <RegimeBadge regime={activePool.regime} />
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(activePool.mint)
                          setCopiedMint(true)
                          setTimeout(() => setCopiedMint(false), 1400)
                        }}
                        className="rounded border border-[var(--panel-border)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono-tabular text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        {copiedMint ? 'Copied!' : shortAddr(activePool.mint, 4, 4)}
                      </button>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {describePoolDiagnosis(activePool)}
                    </p>
                  </div>

                  {/* 24h Buy vs Sell Orderflow */}
                  <div className="space-y-1.5 font-mono-tabular">
                    <div className="flex items-center justify-between text-[10px] uppercase tracking-wider">
                      <span className="text-[var(--text-secondary)]">24h Orderflow Split</span>
                      <span>
                        <strong className="text-[var(--emerald)]">{buyPct.toFixed(0)}% Buy</strong>
                        <span className="text-[var(--text-secondary)]"> / </span>
                        <strong className="text-[var(--vermilion)]">{sellPct.toFixed(0)}% Sell</strong>
                      </span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--panel-track)]">
                      <div style={{ width: `${buyPct}%` }} className="bg-[#10B981]" />
                      <div style={{ width: `${sellPct}%` }} className="bg-[#EF4444]" />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[var(--text-secondary)]">
                      <span>
                        {fmtCompact(activePool.buys24h)} buys ({fmtCompact(activePool.buyers24h)} wallets)
                      </span>
                      <span>
                        {fmtCompact(activePool.sells24h)} sells ({fmtCompact(activePool.sellers24h)} wallets)
                      </span>
                    </div>
                  </div>

                  {/* Forensic Stress Meters */}
                  <div className="space-y-2 rounded-md border border-[var(--panel-border)] bg-[var(--panel-inset)] p-2.5 font-mono-tabular">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="uppercase text-[var(--text-secondary)]">Churn Intensity</span>
                        <span
                          className={`font-bold ${
                            activePool.txsPerTrader >= 12
                              ? 'text-[var(--vermilion)]'
                              : activePool.txsPerTrader >= 6
                                ? 'text-[var(--ochre)]'
                                : 'text-[var(--emerald)]'
                          }`}
                        >
                          {fmtRatio(activePool.txsPerTrader)} / wallet
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--panel-track)]">
                        <div
                          className={`h-full ${
                            activePool.txsPerTrader >= 12
                              ? 'bg-[#EF4444]'
                              : activePool.txsPerTrader >= 6
                                ? 'bg-[#F59E0B]'
                                : 'bg-[#10B981]'
                          }`}
                          style={{ width: `${Math.max(4, churnPct)}%` }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="uppercase text-[var(--text-secondary)]">Depth Turnover</span>
                        <span
                          className={`font-bold ${
                            activePool.turnover24h >= 15
                              ? 'text-[var(--vermilion)]'
                              : activePool.turnover24h >= 6
                                ? 'text-[var(--ochre)]'
                                : 'text-[var(--emerald)]'
                          }`}
                        >
                          {fmtRatio(activePool.turnover24h)} vol/liq
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--panel-track)]">
                        <div
                          className={`h-full ${
                            activePool.turnover24h >= 15
                              ? 'bg-[#EF4444]'
                              : activePool.turnover24h >= 6
                                ? 'bg-[#F59E0B]'
                                : 'bg-[#10B981]'
                          }`}
                          style={{ width: `${Math.max(4, turnoverPct)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* 3x2 Inset Metric Grid */}
                  <dl className="grid grid-cols-2 gap-2 font-mono-tabular text-xs">
                    <div className="rounded border border-[var(--panel-border)] bg-[var(--panel-inset)] px-2.5 py-1.5">
                      <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Price / 24h</dt>
                      <dd className="font-semibold text-[var(--text-primary)]">
                        {fmtPrice(activePool.priceUsd)}{' '}
                        <span
                          className={
                            activePool.priceChange24h >= 0
                              ? 'text-[var(--emerald)]'
                              : 'text-[var(--vermilion)]'
                          }
                        >
                          {fmtPct(activePool.priceChange24h)}
                        </span>
                      </dd>
                    </div>
                    <div className="rounded border border-[var(--panel-border)] bg-[var(--panel-inset)] px-2.5 py-1.5">
                      <dt className="text-[10px] uppercase text-[var(--text-secondary)]">24h Volume</dt>
                      <dd className="font-semibold text-[var(--text-primary)]">{fmtUsd(activePool.volume24h)}</dd>
                    </div>
                    <div className="rounded border border-[var(--panel-border)] bg-[var(--panel-inset)] px-2.5 py-1.5">
                      <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Pool Depth</dt>
                      <dd className="font-semibold text-[var(--text-primary)]">{fmtUsd(activePool.reserveUsd)}</dd>
                    </div>
                    <div className="rounded border border-[var(--panel-border)] bg-[var(--panel-inset)] px-2.5 py-1.5">
                      <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Unique Traders</dt>
                      <dd className="font-semibold text-[var(--text-primary)]">
                        {fmtCompact(activePool.uniqueTraders24h)}
                      </dd>
                    </div>
                    <div className="rounded border border-[var(--panel-border)] bg-[var(--panel-inset)] px-2.5 py-1.5">
                      <dt className="text-[10px] uppercase text-[var(--text-secondary)]">Txs / Wallet</dt>
                      <dd className="font-semibold text-[var(--text-primary)]">
                        {fmtRatio(activePool.txsPerTrader)}
                      </dd>
                    </div>
                    <div className="rounded border border-[var(--panel-border)] bg-[var(--panel-inset)] px-2.5 py-1.5">
                      <dt className="text-[10px] uppercase text-[var(--text-secondary)]">MCap / FDV</dt>
                      <dd className="font-semibold text-[var(--text-primary)]">
                        {capVal ? fmtUsd(capVal) : '--'}
                      </dd>
                    </div>
                  </dl>

                  {/* Quick Switcher + Actions */}
                  {quickSwitchPools.length > 1 && (
                    <div className="space-y-1">
                      <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                        Quick Pin Pool
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {quickSwitchPools.map(p => (
                          <button
                            key={p.poolAddress}
                            type="button"
                            onClick={() => setPinnedPool(p)}
                            className={`truncate rounded border px-1.5 py-1 font-mono-tabular text-[10px] font-semibold transition ${
                              activePool.poolAddress === p.poolAddress
                                ? 'border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                                : 'border-[var(--panel-border)] bg-[var(--panel-inset)] text-[var(--text-primary)] hover:border-[var(--text-primary)]'
                            }`}
                          >
                            {p.symbol}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col gap-2 pt-0.5">
                    <Link
                      href={`/token/${activePool.mint}`}
                      className="w-full rounded-md bg-[var(--btn-primary-bg)] px-3 py-2 text-center font-mono-tabular text-xs font-bold text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)]"
                    >
                      Open Full Audit -&gt;
                    </Link>
                    <Link
                      href={`/compare?a=${compareTarget}&b=${activePool.mint}`}
                      className="w-full rounded-md border border-[var(--panel-border)] bg-[var(--panel-inset)] px-3 py-1.5 text-center font-mono-tabular text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--text-primary)]"
                    >
                      Compare vs {compareLabel}
                    </Link>
                  </div>
                </div>
              )
            })()
          ) : (
            <div className="text-xs text-[var(--text-secondary)]">
              Hover any pool dot to inspect metrics.
            </div>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-[var(--panel-border)] pt-2.5 font-mono-tabular text-[10px] text-[var(--text-secondary)]">
            <span>{activePool ? formatPoolListedDate(activePool.poolCreatedAt) ?? 'Live Spot Pool' : ''}</span>
            <CoinGeckoAttribution compact />
          </div>
        </aside>
      </div>
    </div>
  )
}
