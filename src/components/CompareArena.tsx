'use client'

import { fmtCompact, fmtPct, fmtPrice, fmtRatio, fmtUsd, isValidSolanaMint } from '@/src/lib/forensics/format'
import type { SearchTokenResult, TokenDossier } from '@/src/lib/forensics/types'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'
import { RegimeBadge } from './RegimeBadge'

const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

function TokenSlotPicker({
  side,
  current,
  otherMint,
  onPick,
}: {
  side: 'A' | 'B'
  current: TokenDossier
  otherMint: string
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
    <div className="broadsheet-card rounded-md p-4 space-y-3 relative">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[#5C5952]">
            Token {side}
          </span>
          <div className="flex items-center gap-2">
            <h2 className="font-serif-display text-2xl font-bold text-[#141412]">
              {current.symbol}
            </h2>
            <RegimeBadge regime={current.regime} short />
          </div>
          <div className="font-mono-tabular text-xs text-[#5C5952]">
            {fmtPrice(current.priceUsd)}{' '}
            <span className={current.priceChange24h >= 0 ? 'text-[#0E7650]' : 'text-[#C12E26]'}>
              {fmtPct(current.priceChange24h)}
            </span>
          </div>
        </div>
        <div className="text-right font-mono-tabular">
          <span className="block text-[10px] uppercase text-[#5C5952]">Integrity</span>
          <strong className="text-3xl font-extrabold text-[#141412]">{current.integrityScore}</strong>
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
          placeholder={`Switch Token ${side} (symbol or mint)...`}
          className="w-full rounded-l border border-[#DDD7CA] bg-[#F6F3EC] px-3 py-1.5 text-xs focus:border-[#141412] focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-r border border-l-0 border-[#141412] bg-[#141412] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[#FDFBF7]"
        >
          Set
        </button>
      </form>

      {open && results.length > 0 && (
        <div className="absolute left-4 right-4 z-40 mt-1 max-h-60 overflow-y-auto rounded border border-[#141412]/20 bg-[#FDFBF7] shadow-lg">
          {results.map(r => (
            <button
              key={r.mint}
              type="button"
              onClick={() => {
                setQuery('')
                setOpen(false)
                onPick(r.mint)
              }}
              className="flex w-full items-center justify-between border-b border-[#DDD7CA]/60 px-3 py-2 text-left text-xs hover:bg-[#F6F3EC] last:border-b-0"
            >
              <span className="font-semibold text-[#141412]">{r.symbol}</span>
              <span className="font-mono-tabular text-[#5C5952]">{fmtUsd(r.volume24h)} vol</span>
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
    winner: 'A' | 'B' | 'TIE'
    note: string
  }> = [
    {
      metric: 'Overall Integrity Score',
      aText: `${tokenA.integrityScore}/100`,
      bText: `${tokenB.integrityScore}/100`,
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
      winner:
        tokenA.metrics.weightedTxsPerTrader < tokenB.metrics.weightedTxsPerTrader
          ? 'A'
          : tokenB.metrics.weightedTxsPerTrader < tokenA.metrics.weightedTxsPerTrader
            ? 'B'
            : 'TIE',
      note: 'Lower ratio reflects genuine wide trader participation instead of bot churn.',
    },
    {
      metric: '30d Holder Shift',
      aText: fmtPct(tokenA.divergence.holderChangePct),
      bText: fmtPct(tokenB.divergence.holderChangePct),
      winner:
        (tokenA.divergence.holderChangePct ?? -999) > (tokenB.divergence.holderChangePct ?? -999)
          ? 'A'
          : (tokenB.divergence.holderChangePct ?? -999) > (tokenA.divergence.holderChangePct ?? -999)
            ? 'B'
            : 'TIE',
      note: 'Positive holder expansion confirms real wallet retention.',
    },
    {
      metric: 'Recent Net Tape Flow',
      aText: fmtUsd(tokenA.orderflow.netFlowUsd),
      bText: fmtUsd(tokenB.orderflow.netFlowUsd),
      winner:
        tokenA.orderflow.netFlowUsd > tokenB.orderflow.netFlowUsd
          ? 'A'
          : tokenB.orderflow.netFlowUsd > tokenA.orderflow.netFlowUsd
            ? 'B'
            : 'TIE',
      note: 'Net USD buy vs sell pressure across the latest 300 swaps.',
    },
    {
      metric: 'Total Pool Depth',
      aText: fmtUsd(tokenA.totalReserveUsd),
      bText: fmtUsd(tokenB.totalReserveUsd),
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
      winner: aSlip50 < bSlip50 ? 'A' : bSlip50 < aSlip50 ? 'B' : 'TIE',
      note: 'Lower simulated price impact on a $50,000 market sell.',
    },
    {
      metric: 'Active Holders',
      aText: fmtCompact(tokenA.supply.holderCount),
      bText: fmtCompact(tokenB.supply.holderCount),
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

  // Rebased-100 Price comparison SVG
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
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8">
      <section className="double-rule-top pt-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[#0E7650]">
            Head-to-Head Flow Battle
          </span>
          <h1 className="font-serif-display text-3xl font-bold text-[#141412] sm:text-4xl">
            {tokenA.symbol} vs. {tokenB.symbol}
          </h1>
          <p className="mt-1 text-sm text-[#5C5952]">
            Compare any two Solana SPL tokens side by side on genuine trader breadth, depth, and slippage stress.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-mono-tabular">
          <Link
            href={`/compare?a=${JUP_MINT}&b=${BONK_MINT}`}
            className="rounded border border-[#DDD7CA] bg-[#FDFBF7] px-3 py-1.5 font-semibold text-[#141412] hover:border-[#141412]"
          >
            JUP vs BONK
          </Link>
          {suggestedMirage && (
            <Link
              href={`/compare?a=${JUP_MINT}&b=${suggestedMirage.mint}`}
              className="rounded border border-[#C12E26]/40 bg-[#FCEAE8] px-3 py-1.5 font-semibold text-[#C12E26] hover:bg-[#C12E26] hover:text-white"
            >
              JUP vs High-Churn ({suggestedMirage.symbol})
            </Link>
          )}
        </div>
      </section>

      {/* Pickers */}
      <div className="grid gap-4 md:grid-cols-2">
        <TokenSlotPicker
          side="A"
          current={tokenA}
          otherMint={tokenB.mint}
          onPick={m => router.push(`/compare?a=${m}&b=${tokenB.mint}`)}
        />
        <TokenSlotPicker
          side="B"
          current={tokenB}
          otherMint={tokenA.mint}
          onPick={m => router.push(`/compare?a=${tokenA.mint}&b=${m}`)}
        />
      </div>

      {/* Category Tally Banner */}
      <div className="broadsheet-card rounded-md px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="font-serif-display text-lg font-semibold text-[#141412]">
          {aWins > bWins
            ? `${tokenA.symbol} wins ${aWins} of ${rows.length} flow metrics`
            : bWins > aWins
              ? `${tokenB.symbol} wins ${bWins} of ${rows.length} flow metrics`
              : `Deadlocked: ${aWins} metrics each`}
        </div>
        <div className="font-mono-tabular flex gap-4 text-xs">
          <Link href={`/token/${tokenA.mint}`} className="underline text-[#0E7650]">
            Open {tokenA.symbol} Dossier -&gt;
          </Link>
          <Link href={`/token/${tokenB.mint}`} className="underline text-[#1E4D8C]">
            Open {tokenB.symbol} Dossier -&gt;
          </Link>
        </div>
      </div>

      {/* Side-by-side Scoreboard Table */}
      <section className="broadsheet-card rounded-md p-4 sm:p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b-2 border-[#141412]/20 font-mono-tabular text-[11px] uppercase text-[#5C5952]">
                <th className="py-2 pr-4">Metric</th>
                <th className="py-2 pr-4 text-right text-[#0E7650]">{tokenA.symbol}</th>
                <th className="py-2 pr-4 text-right text-[#1E4D8C]">{tokenB.symbol}</th>
                <th className="py-2 text-right">Edge</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.metric} className="border-b border-[#DDD7CA]/60 last:border-b-0">
                  <td className="py-3 pr-4">
                    <div className="font-semibold text-[#141412]">{r.metric}</div>
                    <div className="text-[11px] text-[#5C5952]">{r.note}</div>
                  </td>
                  <td
                    className={`py-3 pr-4 text-right font-mono-tabular text-sm ${
                      r.winner === 'A' ? 'font-extrabold text-[#0E7650]' : 'text-[#141412]'
                    }`}
                  >
                    {r.aText}
                  </td>
                  <td
                    className={`py-3 pr-4 text-right font-mono-tabular text-sm ${
                      r.winner === 'B' ? 'font-extrabold text-[#1E4D8C]' : 'text-[#141412]'
                    }`}
                  >
                    {r.bText}
                  </td>
                  <td className="py-3 text-right font-mono-tabular font-bold">
                    {r.winner === 'A' ? (
                      <span className="rounded bg-[#E4F3EC] px-2 py-0.5 text-[#0E7650]">{tokenA.symbol}</span>
                    ) : r.winner === 'B' ? (
                      <span className="rounded bg-[#E8EFF8] px-2 py-0.5 text-[#1E4D8C]">{tokenB.symbol}</span>
                    ) : (
                      <span className="text-[#5C5952]">Even</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Rebased 100 Price Trajectory */}
      {(rebaseA.length >= 2 || rebaseB.length >= 2) && (
        <section className="broadsheet-card rounded-md p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[#5C5952]">
                Indexed Performance (Start = 100)
              </span>
              <h3 className="font-serif-display text-xl font-semibold text-[#141412]">
                Relative Price Trajectory
              </h3>
            </div>
            <div className="flex gap-4 text-xs font-medium">
              <span className="inline-flex items-center gap-1.5 text-[#0E7650]">
                <span className="h-0.5 w-4 bg-[#0E7650]" /> {tokenA.symbol}
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#1E4D8C]">
                <span className="h-0.5 w-4 bg-[#1E4D8C]" /> {tokenB.symbol}
              </span>
            </div>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none">
            <line
              x1={PAD.left}
              y1={PAD.top + plotH - ((100 - (minV - padV)) / (maxV + padV - (minV - padV))) * plotH}
              x2={PAD.left + plotW}
              y2={PAD.top + plotH - ((100 - (minV - padV)) / (maxV + padV - (minV - padV))) * plotH}
              stroke="#DDD7CA"
              strokeDasharray="4 4"
            />
            <text x={PAD.left - 8} y={PAD.top + 8} textAnchor="end" className="fill-[#5C5952] text-[10px]" style={{ fontFamily: 'var(--font-mono)' }}>
              {(maxV + padV).toFixed(0)}
            </text>
            <text x={PAD.left - 8} y={PAD.top + plotH} textAnchor="end" className="fill-[#5C5952] text-[10px]" style={{ fontFamily: 'var(--font-mono)' }}>
              {Math.max(0, minV - padV).toFixed(0)}
            </text>
            <path d={makePath(rebaseA)} fill="none" stroke="#0E7650" strokeWidth={2.5} />
            <path d={makePath(rebaseB)} fill="none" stroke="#1E4D8C" strokeWidth={2.5} />
          </svg>
        </section>
      )}

      {/* Shareable Battle Card */}
      <section className="broadsheet-card rounded-md p-4 sm:p-5 grid gap-6 lg:grid-cols-2 items-center">
        <div className="space-y-3">
          <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[#5C5952]">
            Shareable Battle Card
          </span>
          <h3 className="font-serif-display text-2xl font-semibold text-[#141412]">
            Download Comparison PNG or Post to X
          </h3>
          <p className="text-xs text-[#5C5952]">
            Generated live from CoinGecko Onchain API &amp; Solana RPC with highlighted category winners.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <a
              href={compareImgUrl}
              download={`litmus-${tokenA.symbol.toLowerCase()}-vs-${tokenB.symbol.toLowerCase()}.png`}
              className="rounded border border-[#141412] bg-[#141412] px-3.5 py-2 font-mono-tabular text-xs font-semibold text-[#FDFBF7]"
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
              className="rounded border border-[#141412] bg-[#FDFBF7] px-3.5 py-2 font-mono-tabular text-xs font-semibold text-[#141412]"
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
            className="w-full rounded border border-[#DDD7CA] shadow-sm"
          />
        </div>
      </section>
    </main>
  )
}
