'use client'

import { fmtCompact, fmtPct, fmtPrice, fmtRatio, fmtUsd } from '@/src/lib/forensics/format'
import { REGIME_META } from '@/src/lib/forensics/scoring'
import type { PoolSignal, RegimeId } from '@/src/lib/forensics/types'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'

const TONE_HEX: Record<RegimeId, string> = {
  ORGANIC_CONVICTION: '#0E7650',
  STEALTH_ACCUMULATION: '#1E4D8C',
  CROWDED_MOMENTUM: '#B5680A',
  THIN_BOOK_PUMP: '#C12E26',
  MIRAGE_WASH_RISK: '#C12E26',
  WHALE_DISTRIBUTION: '#B5680A',
}

interface MirageMapProps {
  pools: PoolSignal[]
}

export function MirageMap({ pools }: MirageMapProps) {
  const router = useRouter()
  const [hovered, setHovered] = useState<PoolSignal | null>(null)

  const W = 820
  const H = 440
  const PAD = { top: 42, right: 36, bottom: 52, left: 64 }
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom

  const xTicks = [1, 2, 5, 10, 25, 50, 100]
  const yTicks = [0.2, 1, 5, 25, 100]

  const xMinLog = Math.log10(0.75)
  const xMaxLog = Math.log10(210)
  const yMinLog = Math.log10(0.14)
  const yMaxLog = Math.log10(280)

  function scaleX(txsPerTrader: number): number {
    const clamped = Math.max(0.85, Math.min(130, txsPerTrader))
    return PAD.left + ((Math.log10(clamped) - xMinLog) / (xMaxLog - xMinLog)) * plotW
  }

  function scaleY(turnover: number): number {
    const clamped = Math.max(0.18, Math.min(125, turnover))
    return PAD.top + plotH - ((Math.log10(clamped) - yMinLog) / (yMaxLog - yMinLog)) * plotH
  }

  const maxVol = useMemo(() => Math.max(1, ...pools.map(p => p.volume24h)), [pools])

  const plotted = useMemo(() => {
    const items = pools.map(p => {
      const cx = scaleX(p.txsPerTrader)
      const cy = scaleY(p.turnover24h)
      const ratio = Math.sqrt(Math.max(0, p.volume24h) / maxVol)
      const r = 6 + ratio * 21
      return { pool: p, cx, cy, r }
    })

    // Greedy collision-free label placement for top 8 highest-volume/most notable pools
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
  }, [pools, maxVol])

  const thresholdX = scaleX(12)
  const thresholdY = scaleY(15)

  return (
    <div className="broadsheet-card relative rounded-md p-4 sm:p-5">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[#5C5952]">
            Exhibit 01 · Cross-Pool Flow Dispersion
          </span>
          <h2 className="font-serif-display text-2xl font-semibold text-[#141412]">
            The Solana Mirage Map
          </h2>
          <p className="text-xs text-[#5C5952]">
            X-axis isolates repeat wallet churn (Trades / Unique Trader); Y-axis measures capital stress (24h Volume / Liquidity). Bubble area scales with 24h USD volume.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1.5 text-[#0E7650]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0E7650]" /> Organic
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#B5680A]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#B5680A]" /> Crowded / Dist.
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#C12E26]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#C12E26]" /> Mirage / Thin
          </span>
        </div>
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full min-w-[560px] select-none"
          role="img"
          aria-label="Solana Mirage Map comparing trades per trader and turnover"
        >
          {/* Quadrant shading */}
          <rect
            x={PAD.left}
            y={thresholdY}
            width={Math.max(0, thresholdX - PAD.left)}
            height={Math.max(0, PAD.top + plotH - thresholdY)}
            fill="#E4F3EC"
            fillOpacity={0.38}
          />
          <rect
            x={thresholdX}
            y={PAD.top}
            width={Math.max(0, PAD.left + plotW - thresholdX)}
            height={Math.max(0, thresholdY - PAD.top)}
            fill="#FCEAE8"
            fillOpacity={0.42}
          />

          {/* Grid lines */}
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
                  {t}×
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
                  {t}×
                </text>
              </g>
            )
          })}

          {/* Threshold reference lines */}
          <line x1={thresholdX} y1={PAD.top} x2={thresholdX} y2={PAD.top + plotH} stroke="#C12E26" strokeOpacity={0.35} strokeDasharray="5 4" />
          <line x1={PAD.left} y1={thresholdY} x2={PAD.left + plotW} y2={thresholdY} stroke="#C12E26" strokeOpacity={0.35} strokeDasharray="5 4" />

          {/* Axes titles */}
          <text
            x={PAD.left + plotW / 2}
            y={H - 10}
            textAnchor="middle"
            className="fill-[#5C5952] text-[11px] font-medium"
          >
            Trades per Unique Wallet (24h, log scale) →
          </text>
          <text
            x={16}
            y={PAD.top + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${PAD.top + plotH / 2})`}
            className="fill-[#5C5952] text-[11px] font-medium"
          >
            24h Volume / Liquidity (log) →
          </text>

          {/* Outer Plot Frame */}
          <rect
            x={PAD.left}
            y={PAD.top}
            width={plotW}
            height={plotH}
            fill="none"
            stroke="#141412"
            strokeOpacity={0.25}
          />

          {/* Bubbles */}
          {plotted.map(({ pool, cx, cy, r, showLabel }) => {
            const fill = TONE_HEX[pool.regime]
            const active = hovered?.poolAddress === pool.poolAddress
            return (
              <g
                key={pool.poolAddress}
                className="cursor-pointer"
                onMouseEnter={() => setHovered(pool)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => router.push(`/token/${pool.mint}`)}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={fill}
                  fillOpacity={active ? 0.88 : 0.62}
                  stroke={active ? '#141412' : '#FDFBF7'}
                  strokeWidth={active ? 2.2 : 1.2}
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

          {/* Crisp Quadrant Corner Labels rendered above bubbles */}
          <g className="pointer-events-none">
            <rect x={PAD.left + 6} y={PAD.top + plotH - 24} width={174} height={18} rx={3} fill="#FDFBF7" fillOpacity={0.88} />
            <text x={PAD.left + 12} y={PAD.top + plotH - 11} className="fill-[#0E7650] text-[10px] font-bold tracking-wider" style={{ fontFamily: 'var(--font-mono)' }}>
              DEEP ORGANIC CONVICTION
            </text>

            <rect x={PAD.left + 6} y={PAD.top + 6} width={178} height={18} rx={3} fill="#FDFBF7" fillOpacity={0.88} />
            <text x={PAD.left + 12} y={PAD.top + 19} className="fill-[#5C5952] text-[10px] font-semibold tracking-wider" style={{ fontFamily: 'var(--font-mono)' }}>
              HIGH-VELOCITY BROAD FLOW
            </text>

            <rect x={W - PAD.right - 132} y={PAD.top + 6} width={126} height={18} rx={3} fill="#FDFBF7" fillOpacity={0.92} />
            <text x={W - PAD.right - 12} y={PAD.top + 19} textAnchor="end" className="fill-[#C12E26] text-[10px] font-bold tracking-wider" style={{ fontFamily: 'var(--font-mono)' }}>
              MIRAGE WASH ZONE
            </text>

            <rect x={W - PAD.right - 190} y={PAD.top + plotH - 24} width={184} height={18} rx={3} fill="#FDFBF7" fillOpacity={0.88} />
            <text x={W - PAD.right - 12} y={PAD.top + plotH - 11} textAnchor="end" className="fill-[#B5680A] text-[10px] font-semibold tracking-wider" style={{ fontFamily: 'var(--font-mono)' }}>
              BOT-CHURNED / LOW TURNOVER
            </text>
          </g>
        </svg>

        {hovered && (
          <div className="pointer-events-none mt-2 flex flex-wrap items-center justify-between gap-4 rounded border border-[#141412]/25 bg-[#F6F3EC] px-3.5 py-2 text-xs">
            <div className="flex items-center gap-2.5">
              <strong className="text-sm text-[#141412]">{hovered.symbol}</strong>
              <span className="text-[#5C5952]">{hovered.name}</span>
              <span className="font-mono-tabular font-semibold text-[#141412]">
                {REGIME_META[hovered.regime].label} ({hovered.quickScore}/100)
              </span>
            </div>
            <div className="font-mono-tabular flex flex-wrap gap-4 text-[#141412]">
              <span>Price {fmtPrice(hovered.priceUsd)} ({fmtPct(hovered.priceChange24h)})</span>
              <span>Vol {fmtUsd(hovered.volume24h)}</span>
              <span>Liq {fmtUsd(hovered.reserveUsd)}</span>
              <span>Traders {fmtCompact(hovered.uniqueTraders24h)}</span>
              <span>Churn {fmtRatio(hovered.txsPerTrader)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
