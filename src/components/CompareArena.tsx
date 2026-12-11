'use client'

import { fmtCompact, fmtPct, fmtPrice, fmtRatio, fmtUsd, isValidSolanaMint } from '@/src/lib/forensics/format'
import type { SearchTokenResult, TokenDossier } from '@/src/lib/forensics/types'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'
import { RegimeBadge } from './RegimeBadge'
import { ScoreGauge } from './ScoreGauge'

const SOL_MINT = 'So11111111111111111111111111111111111111112'
const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

function TokenSlotPicker({
  side,
  current,
  otherMint,
  accent,
  onPick,
}: {
  side: 'A' | 'B'
  current: TokenDossier
  otherMint: string
  accent: 'emerald' | 'vermilion'
  onPick: (mint: string) => void
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchTokenResult[]>([])
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2 || isValidSolanaMint(q)) return
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`)
        if (res.ok) {
          const json = (await res.json()) as { results?: SearchTokenResult[] }
          setResults(json.results ?? [])
          setOpen(true)
        }
      } catch {
        // ignore search errors
      }
    }, 250)
    return () => clearTimeout(t)
  }, [query])

  function submitDirect(e: React.FormEvent) {
    e.preventDefault()
    const q = query.trim()
    if (isValidSolanaMint(q) && q !== otherMint) {
      setQuery('')
      setOpen(false)
      onPick(q)
    } else if (results.length > 0) {
      setQuery('')
      setOpen(false)
      onPick(results[0].mint)
    }
  }

  return (
    <div
      className={`editorial-card relative rounded-lg border-t-[3px] p-4 space-y-3 ${
        accent === 'emerald' ? 'border-t-[var(--emerald)]' : 'border-t-[var(--vermilion)]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
            Contender {side}
          </span>
          <div className="flex items-center gap-2">
            <h2 className="font-serif-display text-2xl font-bold text-[var(--text-primary)]">
              {current.symbol}
            </h2>
            <RegimeBadge regime={current.regime} short />
          </div>
          <div className="font-mono-tabular text-xs text-[var(--text-secondary)]">
            {fmtPrice(current.priceUsd)}{' '}
            <span className={current.priceChange24h >= 0 ? 'text-[#0E7650]' : 'text-[#C12E26]'}>
              {fmtPct(current.priceChange24h)}
            </span>
          </div>
        </div>
        <div className="text-right font-mono-tabular">
          <span className="block text-[10px] uppercase text-[var(--text-secondary)]">Integrity</span>
          <strong className="text-3xl font-extrabold text-[var(--text-primary)]">{current.integrityScore}</strong>
        </div>
      </div>

      <form onSubmit={submitDirect} className="flex">
        <input
          type="text"
          value={query}
          onChange={e => {
            setQuery(e.target.value)
            if (e.target.value.trim().length < 2) {
              setResults([])
              setOpen(false)
            }
          }}
          placeholder={`Switch Contender ${side} (symbol or mint)...`}
          className="w-full rounded-l-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--text-primary)] focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-r-md border border-l-0 border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
        >
          Set
        </button>
      </form>

      {open && results.length > 0 && (
        <div className="absolute left-4 right-4 z-40 mt-1 max-h-60 overflow-y-auto rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl">
          {results.map(r => (
            <button
              key={r.mint}
              type="button"
              onClick={() => {
                setQuery('')
                setOpen(false)
                onPick(r.mint)
              }}
              className="flex w-full items-center justify-between border-b border-[var(--border-hairline)] px-3 py-2 text-left text-xs hover:bg-[var(--bg-subtle)] last:border-b-0"
            >
              <span className="font-semibold text-[var(--text-primary)]">{r.symbol}</span>
              <span className="font-mono-tabular text-[var(--text-secondary)]">{fmtUsd(r.volume24h)} vol</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function CompareArena({
  tokenA,
  tokenB,
  suggestedMirage,
}: {
  tokenA: TokenDossier
  tokenB: TokenDossier
  suggestedMirage?: { mint: string; symbol: string } | null
}) {
  const router = useRouter()
  const [copiedPost, setCopiedPost] = useState(false)

  const aSlip50 = tokenA.liquidity.slippage.find(s => s.tradeUsd === 50_000)?.aggregatedImpactPct ?? 0
  const bSlip50 = tokenB.liquidity.slippage.find(s => s.tradeUsd === 50_000)?.aggregatedImpactPct ?? 0

  const rows: Array<{
    metric: string
    aText: string
    bText: string
    aShare: number
    winner: 'A' | 'B' | 'TIE'
    note: string
  }> = [
    {
      metric: 'Overall Integrity Score',
      aText: `${tokenA.integrityScore}/100`,
      bText: `${tokenB.integrityScore}/100`,
      aShare:
        (tokenA.integrityScore / Math.max(1, tokenA.integrityScore + tokenB.integrityScore)) * 100,
      winner:
        tokenA.integrityScore > tokenB.integrityScore
          ? 'A'
          : tokenB.integrityScore > tokenA.integrityScore
            ? 'B'
            : 'TIE',
      note: 'Weighted composite across breadth, conviction, orderflow, depth, and supply.',
    },
    {
      metric: 'Trades per Unique Wallet',
      aText: fmtRatio(tokenA.metrics.weightedTxsPerTrader),
      bText: fmtRatio(tokenB.metrics.weightedTxsPerTrader),
      aShare:
        (tokenB.metrics.weightedTxsPerTrader /
          Math.max(0.1, tokenA.metrics.weightedTxsPerTrader + tokenB.metrics.weightedTxsPerTrader)) *
        100,
      winner:
        tokenA.metrics.weightedTxsPerTrader < tokenB.metrics.weightedTxsPerTrader
          ? 'A'
          : tokenB.metrics.weightedTxsPerTrader < tokenA.metrics.weightedTxsPerTrader
            ? 'B'
            : 'TIE',
      note: 'Lower ratio indicates broader unique wallet participation over bot churn.',
    },
    {
      metric: '30d Holder Shift',
      aText: fmtPct(tokenA.divergence.holderChangePct),
      bText: fmtPct(tokenB.divergence.holderChangePct),
      aShare:
        (tokenA.divergence.holderChangePct ?? -999) > (tokenB.divergence.holderChangePct ?? -999)
          ? 65
          : (tokenB.divergence.holderChangePct ?? -999) > (tokenA.divergence.holderChangePct ?? -999)
            ? 35
            : 50,
      winner:
        (tokenA.divergence.holderChangePct ?? -999) > (tokenB.divergence.holderChangePct ?? -999)
          ? 'A'
          : (tokenB.divergence.holderChangePct ?? -999) > (tokenA.divergence.holderChangePct ?? -999)
            ? 'B'
            : 'TIE',
      note: 'Net holder base retention over the trailing window.',
    },
    {
      metric: 'Recent Net Tape Flow',
      aText: fmtUsd(tokenA.orderflow.netFlowUsd),
      bText: fmtUsd(tokenB.orderflow.netFlowUsd),
      aShare:
        tokenA.orderflow.netFlowUsd > tokenB.orderflow.netFlowUsd
          ? 68
          : tokenB.orderflow.netFlowUsd > tokenA.orderflow.netFlowUsd
            ? 32
            : 50,
      winner:
        tokenA.orderflow.netFlowUsd > tokenB.orderflow.netFlowUsd
          ? 'A'
          : tokenB.orderflow.netFlowUsd > tokenA.orderflow.netFlowUsd
            ? 'B'
            : 'TIE',
      note: 'Net USD buy vs sell balance across up to 300 latest swaps.',
    },
    {
      metric: 'Total Pool Depth',
      aText: fmtUsd(tokenA.totalReserveUsd),
      bText: fmtUsd(tokenB.totalReserveUsd),
      aShare:
        (tokenA.totalReserveUsd /
          Math.max(1, tokenA.totalReserveUsd + tokenB.totalReserveUsd)) *
        100,
      winner:
        tokenA.totalReserveUsd > tokenB.totalReserveUsd
          ? 'A'
          : tokenB.totalReserveUsd > tokenA.totalReserveUsd
            ? 'B'
            : 'TIE',
      note: 'Aggregated reserve liquidity across active Solana DEX pools.',
    },
    {
      metric: '$50K Exit Slippage',
      aText: `${aSlip50.toFixed(2)}%`,
      bText: `${bSlip50.toFixed(2)}%`,
      aShare: (bSlip50 / Math.max(0.01, aSlip50 + bSlip50)) * 100,
      winner: aSlip50 < bSlip50 ? 'A' : bSlip50 < aSlip50 ? 'B' : 'TIE',
      note: 'Lower simulated price impact on a $50,000 market sell.',
    },
    {
      metric: 'Active Holders',
      aText: fmtCompact(tokenA.supply.holderCount),
      bText: fmtCompact(tokenB.supply.holderCount),
      aShare:
        ((tokenA.supply.holderCount ?? 0) /
          Math.max(1, (tokenA.supply.holderCount ?? 0) + (tokenB.supply.holderCount ?? 0))) *
        100,
      winner:
        (tokenA.supply.holderCount ?? 0) > (tokenB.supply.holderCount ?? 0)
          ? 'A'
          : (tokenB.supply.holderCount ?? 0) > (tokenA.supply.holderCount ?? 0)
            ? 'B'
            : 'TIE',
      note: 'Total on-chain token holder accounts.',
    },
  ]

  const aWins = rows.filter(r => r.winner === 'A').length
  const bWins = rows.filter(r => r.winner === 'B').length

  const W = 760
  const H = 260
  const PAD = { top: 20, right: 24, bottom: 32, left: 48 }
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom

  const ptsA = tokenA.divergence.points.filter(p => p.priceUsd > 0)
  const ptsB = tokenB.divergence.points.filter(p => p.priceUsd > 0)
  const rebaseA =
    ptsA.length >= 2 ? ptsA.map(p => (p.priceUsd / ptsA[0].priceUsd) * 100) : []
  const rebaseB =
    ptsB.length >= 2 ? ptsB.map(p => (p.priceUsd / ptsB[0].priceUsd) * 100) : []
  const allVals = [...rebaseA, ...rebaseB]
  const minV = allVals.length ? Math.min(...allVals) : 80
  const maxV = allVals.length ? Math.max(...allVals) : 120
  const padV = (maxV - minV) * 0.12 || 8

  function makePath(arr: number[]): string {
    if (arr.length < 2) return ''
    return arr
      .map((val, i) => {
        const x = PAD.left + (i / (arr.length - 1)) * plotW
        const y = PAD.top + plotH - ((val - (minV - padV)) / (maxV + padV - (minV - padV))) * plotH
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
      })
      .join(' ')
  }

  const compareImgUrl = `/api/og/compare?a=${tokenA.mint}&b=${tokenB.mint}`
  const shareText = `${tokenA.symbol} (${tokenA.integrityScore}/100) vs ${tokenB.symbol} (${tokenB.integrityScore}/100) on Solana:\n- Churn: ${tokenA.symbol} ${fmtRatio(tokenA.metrics.weightedTxsPerTrader)} vs ${tokenB.symbol} ${fmtRatio(tokenB.metrics.weightedTxsPerTrader)}\n- Depth: ${fmtUsd(tokenA.totalReserveUsd)} vs ${fmtUsd(tokenB.totalReserveUsd)}\n- $50K Slip: ${aSlip50.toFixed(2)}% vs ${bSlip50.toFixed(2)}%`

  return (
    <main className="w-full space-y-6 px-4 py-8 sm:px-6 lg:px-8 xl:px-10">
      {/* Header & Quick Presets */}
      <section className="double-rule-top pt-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[#0E7650]">
            Head-to-Head Flow Battle
          </span>
          <h1 className="font-serif-display text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">
            {tokenA.symbol} vs. {tokenB.symbol}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Compare any two Solana SPL tokens side by side on genuine trader breadth, depth, and exit slippage.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-mono-tabular">
          <Link
            href={`/compare?a=${SOL_MINT}&b=${JUP_MINT}`}
            prefetch={false}
            className="rounded-md border border-[var(--emerald)]/40 bg-[var(--emerald-bg)] px-3 py-1.5 font-semibold text-[var(--emerald)] transition hover:border-[var(--emerald)]"
          >
            SOL vs JUP
          </Link>
          <Link
            href={`/compare?a=${JUP_MINT}&b=${BONK_MINT}`}
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)]"
          >
            JUP vs BONK
          </Link>
          {suggestedMirage && (
            <Link
              href={`/compare?a=${JUP_MINT}&b=${suggestedMirage.mint}`}
              className="rounded-md border border-[#C12E26]/40 bg-[#FCEAE8] px-3 py-1.5 font-semibold text-[#C12E26] hover:bg-[#C12E26] hover:text-white"
            >
              JUP vs High-Churn ({suggestedMirage.symbol})
            </Link>
          )}
        </div>
      </section>

      {/* Theme-Adaptive Matchup Banner */}
      <section className="obsidian-panel rounded-lg p-5 sm:p-6">
        <div className="grid items-center gap-6 md:grid-cols-3">
          <div className="flex items-center justify-between gap-4 rounded-md border border-[var(--panel-border)] bg-[var(--panel-inset)] p-4">
            <div>
              <span className="font-mono-tabular text-[10px] uppercase tracking-widest text-[var(--emerald)]">
                Side A
              </span>
              <div className="font-serif-display text-2xl font-bold text-[var(--text-primary)]">{tokenA.symbol}</div>
              <div className="text-xs text-[var(--text-secondary)]">{tokenA.regimeLabel}</div>
            </div>
            <ScoreGauge score={tokenA.integrityScore} label="Score" size={96} toneOverride="emerald" />
          </div>

          <div className="flex flex-col items-center text-center space-y-2">
            <span className="rounded-full border border-[var(--panel-border)] bg-[var(--panel-inset)] px-3.5 py-1 font-mono-tabular text-xs font-bold tracking-widest text-[var(--text-secondary)]">
              {aWins} - {bWins} SCOREBOARD
            </span>
            <div className="font-serif-display text-xl font-semibold text-[var(--text-primary)]">
              {aWins > bWins
                ? `${tokenA.symbol} takes ${aWins} of ${rows.length} categories`
                : bWins > aWins
                  ? `${tokenB.symbol} takes ${bWins} of ${rows.length} categories`
                  : `Deadlocked at ${aWins} categories each`}
            </div>
            <div className="flex w-full max-w-xs h-2 overflow-hidden rounded-full bg-[var(--panel-track)]">
              <div
                style={{ width: `${(aWins / rows.length) * 100}%` }}
                className="bg-[#10B981]"
              />
              <div
                style={{ width: `${(bWins / rows.length) * 100}%` }}
                className="bg-[#EF4444]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-md border border-[var(--panel-border)] bg-[var(--panel-inset)] p-4">
            <ScoreGauge score={tokenB.integrityScore} label="Score" size={96} toneOverride="vermilion" />
            <div className="text-right">
              <span className="font-mono-tabular text-[10px] uppercase tracking-widest text-[var(--vermilion)]">
                Side B
              </span>
              <div className="font-serif-display text-2xl font-bold text-[var(--text-primary)]">{tokenB.symbol}</div>
              <div className="text-xs text-[var(--text-secondary)]">{tokenB.regimeLabel}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Token Switchers */}
      <div className="grid gap-4 md:grid-cols-2">
        <TokenSlotPicker
          side="A"
          current={tokenA}
          otherMint={tokenB.mint}
          accent="emerald"
          onPick={m => router.push(`/compare?a=${m}&b=${tokenB.mint}`)}
        />
        <TokenSlotPicker
          side="B"
          current={tokenB}
          otherMint={tokenA.mint}
          accent="vermilion"
          onPick={m => router.push(`/compare?a=${tokenA.mint}&b=${m}`)}
        />
      </div>

      {/* Tug-of-War Metric Comparison Rows */}
      <section className="editorial-card rounded-lg p-4 sm:p-6 space-y-3">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2 font-mono-tabular text-[11px] uppercase text-[var(--text-secondary)]">
          <span className="font-bold text-[var(--emerald)]">{tokenA.symbol}</span>
          <span>Metric Advantage Split</span>
          <span className="font-bold text-[var(--vermilion)]">{tokenB.symbol}</span>
        </div>

        <div className="divide-y divide-[var(--border-hairline)]">
          {rows.map(r => {
            const clampedA = Math.max(8, Math.min(92, r.aShare))
            return (
              <div key={r.metric} className="grid items-center gap-3 py-3.5 md:grid-cols-12">
                <div className="md:col-span-4">
                  <div className="text-sm font-semibold text-[var(--text-primary)]">{r.metric}</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">{r.note}</div>
                </div>

                <div className="font-mono-tabular text-sm md:col-span-2 md:text-right">
                  <span className={r.winner === 'A' ? 'font-extrabold text-[var(--emerald)]' : 'text-[var(--text-primary)]'}>
                    {r.aText}
                  </span>
                </div>

                <div className="md:col-span-3">
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--panel-track)]">
                    <div
                      style={{ width: `${clampedA}%` }}
                      className="bg-[#10B981] transition-all"
                    />
                    <div
                      style={{ width: `${100 - clampedA}%` }}
                      className="bg-[#EF4444] transition-all"
                    />
                  </div>
                </div>

                <div className="font-mono-tabular text-sm md:col-span-2">
                  <span className={r.winner === 'B' ? 'font-extrabold text-[var(--vermilion)]' : 'text-[var(--text-primary)]'}>
                    {r.bText}
                  </span>
                </div>

                <div className="text-right font-mono-tabular text-xs md:col-span-1">
                  {r.winner === 'A' ? (
                    <span className="rounded bg-[var(--emerald-bg)] px-2 py-0.5 font-bold text-[var(--emerald)]">
                      {tokenA.symbol}
                    </span>
                  ) : r.winner === 'B' ? (
                    <span className="rounded bg-[var(--vermilion-bg)] px-2 py-0.5 font-bold text-[var(--vermilion)]">
                      {tokenB.symbol}
                    </span>
                  ) : (
                    <span className="text-[var(--text-secondary)]">Even</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Rebased 100 Price Trajectory */}
      {(rebaseA.length >= 2 || rebaseB.length >= 2) && (
        <section className="editorial-card rounded-lg p-4 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
                Indexed Performance (Start = 100)
              </span>
              <h3 className="font-serif-display text-xl font-semibold text-[var(--text-primary)]">
                Relative Price Trajectory
              </h3>
            </div>
            <div className="flex gap-4 text-xs font-medium">
              <span className="inline-flex items-center gap-1.5 text-[var(--emerald)]">
                <span className="h-0.5 w-4 bg-[#10B981]" /> {tokenA.symbol}
              </span>
              <span className="inline-flex items-center gap-1.5 text-[var(--vermilion)]">
                <span className="h-0.5 w-4 bg-[#EF4444]" /> {tokenB.symbol}
              </span>
            </div>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none">
            <line
              x1={PAD.left}
              y1={PAD.top + plotH - ((100 - (minV - padV)) / (maxV + padV - (minV - padV))) * plotH}
              x2={PAD.left + plotW}
              y2={PAD.top + plotH - ((100 - (minV - padV)) / (maxV + padV - (minV - padV))) * plotH}
              stroke="var(--border-hairline)"
              strokeDasharray="4 4"
            />
            <text x={PAD.left - 8} y={PAD.top + 8} textAnchor="end" fill="var(--text-secondary)" className="text-[10px]" style={{ fontFamily: 'var(--font-mono)' }}>
              {(maxV + padV).toFixed(0)}
            </text>
            <text x={PAD.left - 8} y={PAD.top + plotH} textAnchor="end" fill="var(--text-secondary)" className="text-[10px]" style={{ fontFamily: 'var(--font-mono)' }}>
              {Math.max(0, minV - padV).toFixed(0)}
            </text>
            <path d={makePath(rebaseA)} fill="none" stroke="#10B981" strokeWidth={2.5} />
            <path d={makePath(rebaseB)} fill="none" stroke="#EF4444" strokeWidth={2.5} />
          </svg>
        </section>
      )}

      {/* Shareable Battle Card */}
      <section className="editorial-card rounded-lg p-4 sm:p-6 grid gap-6 lg:grid-cols-2 items-center">
        <div className="space-y-3">
          <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
            Shareable Battle Card
          </span>
          <h3 className="font-serif-display text-2xl font-semibold text-[var(--text-primary)]">
            Download Comparison PNG or Post to X
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Generated live from CoinGecko Onchain API &amp; Solana RPC with highlighted category winners.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <a
              href={compareImgUrl}
              download={`litmus-${tokenA.symbol.toLowerCase()}-vs-${tokenB.symbol.toLowerCase()}.png`}
              className="rounded-md border border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] px-3.5 py-2 font-mono-tabular text-xs font-semibold text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
            >
              Download Battle PNG ↓
            </a>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(shareText)
                setCopiedPost(true)
                setTimeout(() => setCopiedPost(false), 1800)
              }}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)]"
            >
              {copiedPost ? 'Copied X Summary!' : 'Copy X Summary'}
            </button>
          </div>
          <CoinGeckoAttribution />
        </div>
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={compareImgUrl}
            alt={`${tokenA.symbol} vs ${tokenB.symbol} comparison`}
            className="w-full rounded-md border border-[var(--border-hairline)] shadow-sm"
          />
        </div>
      </section>
    </main>
  )
}
