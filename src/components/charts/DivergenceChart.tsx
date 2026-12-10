'use client'

import { fmtPct, fmtPrice, fmtUsd } from '@/src/lib/forensics/format'
import type { DivergenceLabel, DivergencePoint } from '@/src/lib/forensics/types'
import { useMemo, useState } from 'react'

interface DivergenceChartProps {
  symbol: string
  mode: 'daily_30d' | 'intraday_48h'
  priceChangePct: number
  holderChangePct: number | null
  divergenceSpreadPct: number | null
  label: DivergenceLabel
  points: DivergencePoint[]
  compact?: boolean
}

export function DivergenceChart({
  symbol,
  mode,
  priceChangePct,
  holderChangePct,
  divergenceSpreadPct,
  label,
  points,
  compact = false,
}: DivergenceChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [scaleMode, setScaleMode] = useState<'dual' | 'indexed'>('dual')

  const W = 760
  const H = compact ? 250 : 320
  const PAD = { top: 24, right: 64, bottom: 38, left: 64 }
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom

  const validPoints = useMemo(
    () => points.filter(p => Number.isFinite(p.priceUsd) && p.priceUsd > 0),
    [points],
  )

  const indexedSeries = useMemo(() => {
    if (validPoints.length < 2) return []
    const baseP = validPoints[0].priceUsd
    const firstH = validPoints.find(p => p.holders !== null && p.holders > 0)?.holders ?? null
    return validPoints.map(p => ({
      ...p,
      priceIdx: baseP > 0 ? (p.priceUsd / baseP) * 100 : 100,
      holderIdx: firstH && p.holders !== null ? (p.holders / firstH) * 100 : null,
    }))
  }, [validPoints])

  const holderVals = validPoints
    .map(p => p.holders)
    .filter((h): h is number => h !== null && Number.isFinite(h))
  const hasHolders = holderVals.length >= 2

  const prices = validPoints.map(p => p.priceUsd)
  const minP = prices.length ? Math.min(...prices) : 0
  const maxP = prices.length ? Math.max(...prices) : 1
  const padP = (maxP - minP) * 0.1 || maxP * 0.1 || 1

  const minH = hasHolders ? Math.min(...holderVals) : 0
  const maxH = hasHolders ? Math.max(...holderVals) : 1
  const padH = (maxH - minH) * 0.15 || maxH * 0.05 || 1

  const allIdxVals = indexedSeries.flatMap(x =>
    x.holderIdx !== null ? [x.priceIdx, x.holderIdx] : [x.priceIdx],
  )
  const minIdx = allIdxVals.length ? Math.min(...allIdxVals) : 90
  const maxIdx = allIdxVals.length ? Math.max(...allIdxVals) : 110
  const padIdx = (maxIdx - minIdx) * 0.12 || 5

  function xAt(i: number): number {
    if (validPoints.length <= 1) return PAD.left + plotW / 2
    return PAD.left + (i / (validPoints.length - 1)) * plotW
  }

  function yPrice(p: number): number {
    const lo = minP - padP
    const hi = maxP + padP
    return PAD.top + plotH - ((p - lo) / (hi - lo)) * plotH
  }

  function yHolders(h: number): number {
    const lo = minH - padH
    const hi = maxH + padH
    return PAD.top + plotH - ((h - lo) / (hi - lo)) * plotH
  }

  function yIndexed(val: number): number {
    const lo = minIdx - padIdx
    const hi = maxIdx + padIdx
    return PAD.top + plotH - ((val - lo) / (hi - lo)) * plotH
  }

  const pricePath =
    scaleMode === 'indexed'
      ? indexedSeries
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yIndexed(pt.priceIdx).toFixed(1)}`)
          .join(' ')
      : validPoints
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yPrice(pt.priceUsd).toFixed(1)}`)
          .join(' ')

  const holderPointsIdx =
    scaleMode === 'indexed'
      ? indexedSeries
          .map((pt, i) => ({ yVal: pt.holderIdx, i }))
          .filter((x): x is { yVal: number; i: number } => x.yVal !== null)
      : validPoints
          .map((pt, i) => ({ yVal: pt.holders, i }))
          .filter((x): x is { yVal: number; i: number } => x.yVal !== null)

  const holderLinePath = holderPointsIdx
    .map((x, idx) => {
      const y = scaleMode === 'indexed' ? yIndexed(x.yVal) : yHolders(x.yVal)
      return `${idx === 0 ? 'M' : 'L'} ${xAt(x.i).toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')

  const holderAreaPath =
    holderPointsIdx.length >= 2
      ? `${holderLinePath} L ${xAt(holderPointsIdx[holderPointsIdx.length - 1].i).toFixed(1)} ${(PAD.top + plotH).toFixed(1)} L ${xAt(holderPointsIdx[0].i).toFixed(1)} ${(PAD.top + plotH).toFixed(1)} Z`
      : ''

  const activePoint =
    hoverIdx !== null && validPoints[hoverIdx]
      ? validPoints[hoverIdx]
      : validPoints[validPoints.length - 1] ?? null

  const labelIndices =
    validPoints.length <= 4
      ? validPoints.map((_, i) => i)
      : [0, Math.floor(validPoints.length / 3), Math.floor((validPoints.length * 2) / 3), validPoints.length - 1]

  return (
    <div className="editorial-card rounded-lg p-4 sm:p-5">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
            {mode === 'daily_30d' ? '30-Day Conviction Divergence' : '48-Hour Intraday Discovery'}
          </span>
          <h3 className="font-serif-display text-xl font-semibold text-[var(--text-primary)]">
            {symbol} Price vs. Holders: <span className="italic">{label}</span>
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasHolders && (
            <div className="flex rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setScaleMode('dual')}
                className={`rounded px-2 py-0.5 ${
                  scaleMode === 'dual' ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]' : 'text-[var(--text-secondary)]'
                }`}
              >
                Dual Axis
              </button>
              <button
                type="button"
                onClick={() => setScaleMode('indexed')}
                className={`rounded px-2 py-0.5 ${
                  scaleMode === 'indexed' ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]' : 'text-[var(--text-secondary)]'
                }`}
              >
                Base 100
              </button>
            </div>
          )}
          <div className="font-mono-tabular flex flex-wrap gap-2 text-xs">
            <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-1">
              Price:{' '}
              <strong className={priceChangePct >= 0 ? 'text-[#0E7650]' : 'text-[#C12E26]'}>
                {fmtPct(priceChangePct)}
              </strong>
            </span>
            {holderChangePct !== null && (
              <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-1">
                Holders:{' '}
                <strong className={holderChangePct >= 0 ? 'text-[#1E4D8C]' : 'text-[#C12E26]'}>
                  {fmtPct(holderChangePct)}
                </strong>
              </span>
            )}
            {divergenceSpreadPct !== null && (
              <span className="rounded border border-[#1E4D8C]/30 bg-[#E8EFF8] px-2 py-1 text-[#1E4D8C]">
                Spread: <strong>{fmtPct(divergenceSpreadPct)}</strong>
              </span>
            )}
          </div>
        </div>
      </div>

      {validPoints.length < 2 ? (
        <div className="flex h-44 items-center justify-center rounded border border-dashed border-[var(--border-hairline)] text-sm text-[var(--text-secondary)]">
          Insufficient historical candles available yet for this mint.
        </div>
      ) : (
        <>
          <div className="relative w-full">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="h-auto w-full select-none"
              onMouseLeave={() => setHoverIdx(null)}
            >
              {[0.25, 0.5, 0.75].map(frac => {
                const y = PAD.top + plotH * frac
                return (
                  <line
                    key={frac}
                    x1={PAD.left}
                    y1={y}
                    x2={PAD.left + plotW}
                    y2={y}
                    stroke="var(--border-hairline)"
                    strokeDasharray="3 3"
                  />
                )
              })}

              {scaleMode === 'indexed' && (
                <line
                  x1={PAD.left}
                  y1={yIndexed(100)}
                  x2={PAD.left + plotW}
                  y2={yIndexed(100)}
                  stroke="var(--text-secondary)"
                  strokeOpacity={0.35}
                />
              )}

              <text x={PAD.left - 8} y={PAD.top + 8} textAnchor="end" fill="var(--text-primary)" className="text-[10px]" style={{ fontFamily: 'var(--font-mono)' }}>
                {scaleMode === 'indexed' ? `${(maxIdx + padIdx).toFixed(0)}` : fmtPrice(maxP + padP)}
              </text>
              <text x={PAD.left - 8} y={PAD.top + plotH} textAnchor="end" fill="var(--text-primary)" className="text-[10px]" style={{ fontFamily: 'var(--font-mono)' }}>
                {scaleMode === 'indexed' ? `${Math.max(0, minIdx - padIdx).toFixed(0)}` : fmtPrice(Math.max(0, minP - padP))}
              </text>
              <text x={14} y={PAD.top + plotH / 2} textAnchor="middle" transform={`rotate(-90 14 ${PAD.top + plotH / 2})`} fill="var(--text-primary)" className="text-[10px] font-semibold">
                {scaleMode === 'indexed' ? 'Index (Day 1 = 100)' : 'Price (USD)'}
              </text>

              {hasHolders && scaleMode === 'dual' && (
                <>
                  <text x={PAD.left + plotW + 8} y={PAD.top + 8} textAnchor="start" fill="var(--cobalt)" className="text-[10px]" style={{ fontFamily: 'var(--font-mono)' }}>
                    {(Math.round(maxH + padH)).toLocaleString('en-US')}
                  </text>
                  <text x={PAD.left + plotW + 8} y={PAD.top + plotH} textAnchor="start" fill="var(--cobalt)" className="text-[10px]" style={{ fontFamily: 'var(--font-mono)' }}>
                    {Math.max(0, Math.round(minH - padH)).toLocaleString('en-US')}
                  </text>
                  <text x={W - 12} y={PAD.top + plotH / 2} textAnchor="middle" transform={`rotate(90 ${W - 12} ${PAD.top + plotH / 2})`} fill="var(--cobalt)" className="text-[10px] font-semibold">
                    Holders
                  </text>
                </>
              )}

              {labelIndices.map(idx => (
                <text
                  key={`d-${idx}`}
                  x={xAt(idx)}
                  y={PAD.top + plotH + 18}
                  textAnchor="middle"
                  fill="var(--text-secondary)"
                  className="text-[10px]"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {validPoints[idx].dateLabel}
                </text>
              ))}

              {hasHolders && holderAreaPath && (
                <>
                  <path d={holderAreaPath} fill="var(--cobalt)" fillOpacity={0.12} />
                  <path d={holderLinePath} fill="none" stroke="var(--cobalt)" strokeWidth={2} strokeDasharray="5 3" />
                </>
              )}

              <path d={pricePath} fill="none" stroke="var(--text-primary)" strokeWidth={2.5} strokeLinejoin="round" />

              {hoverIdx !== null && validPoints[hoverIdx] && (
                <>
                  <line x1={xAt(hoverIdx)} y1={PAD.top} x2={xAt(hoverIdx)} y2={PAD.top + plotH} stroke="var(--text-primary)" strokeOpacity={0.35} />
                  <circle
                    cx={xAt(hoverIdx)}
                    cy={
                      scaleMode === 'indexed'
                        ? yIndexed(indexedSeries[hoverIdx].priceIdx)
                        : yPrice(validPoints[hoverIdx].priceUsd)
                    }
                    r={4.5}
                    fill="var(--text-primary)"
                    stroke="var(--bg-surface)"
                    strokeWidth={1.5}
                  />
                  {hasHolders &&
                    validPoints[hoverIdx].holders !== null &&
                    (scaleMode === 'dual' || indexedSeries[hoverIdx]?.holderIdx !== null) && (
                      <circle
                        cx={xAt(hoverIdx)}
                        cy={
                          scaleMode === 'indexed'
                            ? yIndexed(indexedSeries[hoverIdx].holderIdx!)
                            : yHolders(validPoints[hoverIdx].holders!)
                        }
                        r={4.5}
                        fill="var(--cobalt)"
                        stroke="var(--bg-surface)"
                        strokeWidth={1.5}
                      />
                    )}
                </>
              )}

              {validPoints.map((_, i) => {
                const bandW = plotW / validPoints.length
                return (
                  <rect
                    key={`hit-${i}`}
                    x={xAt(i) - bandW / 2}
                    y={PAD.top}
                    width={Math.max(6, bandW)}
                    height={plotH}
                    fill="transparent"
                    onMouseEnter={() => setHoverIdx(i)}
                  />
                )
              })}
            </svg>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2 text-xs text-[var(--text-secondary)]">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <span className="h-0.5 w-4 bg-[var(--text-primary)]" /> Price
              </span>
              {hasHolders && (
                <span className="inline-flex items-center gap-1.5 font-medium text-[#1E4D8C]">
                  <span className="h-0.5 w-4 border-t-2 border-dashed border-[#1E4D8C]" /> Holders
                </span>
              )}
            </div>
            {activePoint && (
              <div className="font-mono-tabular text-[var(--text-primary)]">
                {activePoint.dateLabel} | Price <strong>{fmtPrice(activePoint.priceUsd)}</strong>
                {activePoint.holders !== null && (
                  <> | Holders <strong>{activePoint.holders.toLocaleString('en-US')}</strong></>
                )}
                <> | Vol {fmtUsd(activePoint.volumeUsd)}</>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
