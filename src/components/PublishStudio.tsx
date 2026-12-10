'use client'

import { fmtPct, fmtPrice, fmtRatio, fmtUsd, shortAddr } from '@/src/lib/forensics/format'
import type { TokenDossier } from '@/src/lib/forensics/types'
import { useState, useSyncExternalStore } from 'react'
import { SolanaStampPanel } from './SolanaStampPanel'

const noopSubscribe = () => () => {}

export function PublishStudio({ dossier }: { dossier: TokenDossier }) {
  const [tab, setTab] = useState<'embed' | 'share' | 'solana'>('embed')
  const [chart, setChart] = useState<'verdict' | 'divergence' | 'tape'>('divergence')
  const [theme, setTheme] = useState<'paper' | 'ink'>('paper')
  const [cardTheme, setCardTheme] = useState<'paper' | 'dark'>('paper')
  const [copied, setCopied] = useState<string | null>(null)
  const origin = useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => 'http://localhost:3000',
  )

  const embedSrc = `/embed/token/${dossier.mint}?chart=${chart}&theme=${theme}`
  const iframeCode = `<iframe src="${origin}${embedSrc}" width="100%" height="${chart === 'verdict' ? 240 : 380}" style="border:1px solid #DDD7CA;border-radius:8px;overflow:hidden;" loading="lazy" title="LITMUS ${dossier.symbol} Live Audit"></iframe>`

  const impact50k =
    dossier.liquidity.slippage.find(s => s.tradeUsd === 50_000)?.aggregatedImpactPct ?? 0

  const threadDraft = [
    `1/ Flow Audit | $${dossier.symbol} (${shortAddr(dossier.mint)}): ${dossier.integrityScore}/100 Integrity (${dossier.regimeLabel}).`,
    `Price: ${fmtPrice(dossier.priceUsd)} (${fmtPct(dossier.priceChange24h)} 24h) across ${fmtUsd(dossier.totalReserveUsd)} depth in ${dossier.liquidity.poolCount} pools.`,
    `2/ Conviction & Tape: ${dossier.divergence.label} (${dossier.divergence.holderChangePct !== null ? `Holders ${fmtPct(dossier.divergence.holderChangePct)} vs Price ${fmtPct(dossier.divergence.priceChangePct)}` : `Price ${fmtPct(dossier.divergence.priceChangePct)}`}). ${dossier.orderflow.summaryLine}`,
    `3/ Churn & Exit Stress: ${fmtRatio(dossier.metrics.weightedTxsPerTrader)} trades/unique wallet | $50K aggregated exit slip = ${impact50k.toFixed(2)}%. Live chart: ${origin}/token/${dossier.mint}`,
  ].join('\n\n')

  function copyText(id: string, text: string) {
    navigator.clipboard?.writeText(text)
    setCopied(id)
    setTimeout(() => setCopied(null), 1800)
  }

  async function copyPng() {
    try {
      const res = await fetch(`/api/og/token/${dossier.mint}?theme=${cardTheme}`)
      const blob = await res.blob()
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
        setCopied('png')
        setTimeout(() => setCopied(null), 1800)
      }
    } catch {
      setCopied('png-err')
      setTimeout(() => setCopied(null), 1800)
    }
  }

  const cardSrc = `/api/og/token/${dossier.mint}?theme=${cardTheme}`

  return (
    <section className="broadsheet-card rounded-md p-4 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 border-b border-[#DDD7CA] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[#5C5952]">
            Publishing &amp; On-Chain Stamp Studio
          </span>
          <h2 className="font-serif-display text-2xl font-semibold text-[#141412]">
            Embed Live Charts, Copy Share Card, or Stamp on Solana
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
          {[
            { id: 'embed', label: 'Live Iframe Embed' },
            { id: 'share', label: 'X Brief & OG PNG' },
            { id: 'solana', label: 'Solana Proof & Blink' },
          ].map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`rounded border px-3 py-1.5 transition ${
                tab === t.id
                  ? 'border-[#141412] bg-[#141412] text-[#FDFBF7]'
                  : 'border-[#DDD7CA] bg-[#F6F3EC] text-[#141412] hover:border-[#141412]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'embed' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[#5C5952]">Widget:</span>
              {(['verdict', 'divergence', 'tape'] as const).map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setChart(c)}
                  className={`rounded border px-2.5 py-1 capitalize ${
                    chart === c
                      ? 'border-[#141412] bg-[#141412] text-[#FDFBF7]'
                      : 'border-[#DDD7CA] bg-[#F6F3EC]'
                  }`}
                >
                  {c}
                </button>
              ))}
              <span className="ml-2 font-semibold text-[#5C5952]">Theme:</span>
              {(['paper', 'ink'] as const).map(th => (
                <button
                  key={th}
                  type="button"
                  onClick={() => setTheme(th)}
                  className={`rounded border px-2.5 py-1 capitalize ${
                    theme === th
                      ? 'border-[#141412] bg-[#141412] text-[#FDFBF7]'
                      : 'border-[#DDD7CA] bg-[#F6F3EC]'
                  }`}
                >
                  {th}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => copyText('iframe', iframeCode)}
              className="rounded border border-[#141412] bg-[#141412] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[#FDFBF7]"
            >
              {copied === 'iframe' ? 'Copied <iframe>!' : 'Copy Embed Code'}
            </button>
          </div>

          <pre className="overflow-x-auto rounded border border-[#DDD7CA] bg-[#F6F3EC] p-3 font-mono-tabular text-[11px] text-[#141412]">
            {iframeCode}
          </pre>

          <div className="overflow-hidden rounded border border-[#DDD7CA] bg-[#F6F3EC]">
            <iframe
              src={embedSrc}
              title={`LITMUS Embed Preview ${dossier.symbol}`}
              className="w-full border-0"
              style={{ height: chart === 'verdict' ? 240 : 380 }}
            />
          </div>
        </div>
      )}

      {tab === 'share' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#5C5952]">
                Auto-Cited Research Brief (X / Newsletter)
              </span>
              <button
                type="button"
                onClick={() => copyText('thread', threadDraft)}
                className="rounded border border-[#141412] bg-[#141412] px-3 py-1 font-mono-tabular text-xs font-semibold text-[#FDFBF7]"
              >
                {copied === 'thread' ? 'Copied Brief!' : 'Copy Brief'}
              </button>
            </div>
            <textarea
              readOnly
              rows={9}
              value={threadDraft}
              className="w-full rounded border border-[#DDD7CA] bg-[#F6F3EC] p-3 font-mono-tabular text-xs leading-relaxed text-[#141412]"
            />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#5C5952]">
                  Share Card (1200x630 PNG)
                </span>
                <div className="flex rounded border border-[#DDD7CA] bg-[#F6F3EC] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setCardTheme('paper')}
                    className={`rounded px-2 py-0.5 ${cardTheme === 'paper' ? 'bg-[#141412] text-[#FDFBF7]' : 'text-[#5C5952]'}`}
                  >
                    Paper
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardTheme('dark')}
                    className={`rounded px-2 py-0.5 ${cardTheme === 'dark' ? 'bg-[#141412] text-[#FDFBF7]' : 'text-[#5C5952]'}`}
                  >
                    Terminal Dark
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={copyPng}
                  className="rounded border border-[#141412] bg-[#141412] px-2.5 py-1 font-mono-tabular text-xs font-semibold text-[#FDFBF7]"
                >
                  {copied === 'png'
                    ? 'PNG Copied!'
                    : copied === 'png-err'
                      ? 'Use Download'
                      : 'Copy PNG'}
                </button>
                <a
                  href={cardSrc}
                  download={`litmus-${dossier.symbol.toLowerCase()}-${cardTheme}.png`}
                  className="rounded border border-[#141412] bg-[#FDFBF7] px-2.5 py-1 font-mono-tabular text-xs font-semibold text-[#141412] hover:bg-[#141412] hover:text-[#FDFBF7]"
                >
                  Download ↓
                </a>
              </div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={cardSrc}
              alt={`${dossier.symbol} Editorial Tearsheet`}
              className="w-full rounded border border-[#DDD7CA] shadow-sm"
            />
          </div>
        </div>
      )}

      {tab === 'solana' && <SolanaStampPanel mint={dossier.mint} memoPayload={dossier.memoPayload} />}
    </section>
  )
}
