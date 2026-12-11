'use client'

import { fmtCompact, fmtPct, fmtRatio, fmtUsd } from '@/src/lib/forensics/format'
import type { WireEdition } from '@/src/lib/forensics/types'
import { useState, useSyncExternalStore } from 'react'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'

const noopSubscribe = () => () => {}

export function WireDispatchModal({
  edition,
  onClose,
}: {
  edition: WireEdition
  onClose: () => void
}) {
  const [tab, setTab] = useState<'brief' | 'card' | 'embed'>('brief')
  const [briefFormat, setBriefFormat] = useState<'thread' | 'single' | 'markdown'>('thread')
  const [copied, setCopied] = useState<string | null>(null)

  const fallbackOrigin = (
    process.env.NEXT_PUBLIC_SITE_URL || 'https://litmusapp.up.railway.app'
  ).replace(/\/$/, '')
  const origin = useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => fallbackOrigin,
  )

  const topOrganic = [...edition.pools]
    .filter(p => p.regime === 'ORGANIC_CONVICTION')
    .sort((a, b) => b.volume24h - a.volume24h)[0]
  const topMirage = [...edition.pools]
    .filter(p => p.regime === 'MIRAGE_WASH_RISK' || p.regime === 'THIN_BOOK_PUMP')
    .sort((a, b) => b.volume24h - a.volume24h)[0]

  const orgPct = fmtPct(edition.summary.organicVolumeSharePct, false)
  const cloneCount = edition.copycatTickers.length
  const topClone = edition.copycatTickers[0]
  const treasurySol = edition.treasury?.totalHoldingsSol
    ? `${fmtCompact(edition.treasury.totalHoldingsSol)} SOL`
    : 'tracked public holdings'

  const threadDraft = [
    `1/ LITMUS Daily Solana Flow Dispatch (${edition.asOf.slice(0, 10)}) | ${fmtUsd(edition.summary.totalAuditedVolume24h)} audited across ${edition.pools.length} top spot pools + ${edition.newPools.length} new launches.`,
    `Real Breadth Share: ${orgPct} (${edition.summary.mirageAlertCount} pools flagged for bot churn or thin depth; median ${fmtRatio(edition.summary.medianTxsPerTrader)}/wallet).`,
    topOrganic && topMirage
      ? `2/ Standouts: Cleanest organic leader $${topOrganic.symbol} (${topOrganic.quickScore}/100, ${fmtCompact(topOrganic.uniqueTraders24h)} traders) vs. Mirage flag $${topMirage.symbol} (${fmtRatio(topMirage.txsPerTrader)}/wallet across ${fmtUsd(topMirage.volume24h)}).`
      : `2/ Corporate SOL Treasuries hold ${treasurySol} while ${edition.rwaPools.length} tokenized equities trade live on Solana.`,
    topClone
      ? `3/ Clone Ticker Radar: Detected ${cloneCount} impersonator symbol cluster(s), led by $${topClone.symbol} (${topClone.mintCount} distinct mints). Full live audit -> ${origin}`
      : `3/ Corporate SOL Treasuries hold ${treasurySol}. Full live Solana audit -> ${origin}`,
  ].join('\n\n')

  const singleDraft = `Solana Flow Dispatch: ${orgPct} of ${fmtUsd(edition.summary.totalAuditedVolume24h)} across ${edition.pools.length} top pools is genuine wide-wallet breadth (${edition.summary.mirageAlertCount} pools flagged).${topOrganic ? ` Leader: $${topOrganic.symbol} (${topOrganic.quickScore}/100).` : ''} Inspect live -> ${origin}`

  const markdownDraft = [
    `### LITMUS Daily Solana Flow Dispatch (${edition.asOf.slice(0, 10)})`,
    `- **Audited Volume:** ${fmtUsd(edition.summary.totalAuditedVolume24h)} across ${edition.pools.length} spot pools + ${edition.newPools.length} new launches`,
    `- **Real Breadth Share:** ${orgPct} | **Flagged Pools:** ${edition.summary.mirageAlertCount} / ${edition.pools.length}`,
    topOrganic
      ? `- **Organic Leader:** $${topOrganic.symbol} (${topOrganic.quickScore}/100, ${fmtCompact(topOrganic.uniqueTraders24h)} traders)`
      : null,
    topMirage
      ? `- **Top Mirage Churn:** $${topMirage.symbol} (${fmtRatio(topMirage.txsPerTrader)}/wallet, ${fmtUsd(topMirage.volume24h)} vol)`
      : null,
    topClone
      ? `- **Clone Ticker Alert:** $${topClone.symbol} (${topClone.mintCount} mints, ${cloneCount} clone groups active)`
      : null,
    `- [Open Live Solana Desk](${origin}) (Data provided by CoinGecko API & Solana Mainnet RPC)`,
  ]
    .filter(Boolean)
    .join('\n')

  const activeText =
    briefFormat === 'thread'
      ? threadDraft
      : briefFormat === 'single'
        ? singleDraft
        : markdownDraft

  const xIntentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(
    briefFormat === 'single' ? singleDraft : threadDraft,
  )}`

  const iframeSnippet = `<iframe src="${origin}/embed/wire" width="100%" height="360" style="border:0;border-radius:10px;overflow:hidden;" loading="lazy" title="LITMUS Solana Market Wire"></iframe>`

  function copyValue(id: string, text: string) {
    navigator.clipboard?.writeText(text)
    setCopied(id)
    setTimeout(() => setCopied(null), 1800)
  }

  async function copyWirePng() {
    try {
      const res = await fetch('/api/og/wire')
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

  return (
    <section
      id="daily-dispatch-studio"
      className="editorial-card rounded-lg border-2 border-[var(--text-primary)]/20 p-5 sm:p-6"
    >
      <div className="mb-4 flex flex-col gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="font-mono-tabular text-[10px] font-bold uppercase tracking-widest text-[var(--emerald)]">
            Publishing &amp; Media Desk
          </span>
          <h2 className="font-serif-display text-2xl font-bold text-[var(--text-primary)]">
            Daily Market Dispatch Studio
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'brief', label: '1. X Thread & Brief' },
            { id: 'card', label: '2. 1200x630 Wire Card' },
            { id: 'embed', label: '3. Live Wire Embed' },
          ].map(item => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`rounded-md border px-3 py-1.5 font-mono-tabular text-xs font-semibold transition ${
                tab === item.id
                  ? 'border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--text-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]"
          >
            Close
          </button>
        </div>
      </div>

      {tab === 'brief' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'thread', label: 'X Thread' },
                { id: 'single', label: 'Single Post' },
                { id: 'markdown', label: 'Markdown' },
              ].map(fmt => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setBriefFormat(fmt.id as typeof briefFormat)}
                  className={`rounded border px-2.5 py-1 font-mono-tabular text-[11px] font-semibold transition ${
                    briefFormat === fmt.id
                      ? 'border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => copyValue('brief', activeText)}
                className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)]"
              >
                {copied === 'brief' ? 'Copied Brief!' : 'Copy Text'}
              </button>
              <a
                href={xIntentUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded border border-[var(--cobalt)] bg-[var(--cobalt-bg)] px-3 py-1 font-mono-tabular text-xs font-semibold text-[var(--cobalt)] transition hover:bg-[var(--cobalt)] hover:text-white"
              >
                Post on X ↗
              </a>
            </div>
          </div>

          <textarea
            readOnly
            value={activeText}
            rows={7}
            aria-label="Daily market dispatch draft"
            className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 font-mono-tabular text-xs leading-relaxed text-[var(--text-primary)] focus:outline-none"
          />
        </div>
      )}

      {tab === 'card' && (
        <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
          <div className="overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] lg:col-span-8">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/api/og/wire"
              alt="LITMUS 1200x630 Solana Wire Card"
              className="aspect-[1200/630] w-full object-cover"
            />
          </div>
          <div className="space-y-3 lg:col-span-4">
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Live server-rendered 1200x630 broadsheet card reflecting real breadth share, flagged churn volume, and institutional SOL treasuries.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={copyWirePng}
                className="rounded-md bg-[var(--btn-primary-bg)] px-4 py-2 font-mono-tabular text-xs font-bold text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
              >
                {copied === 'png'
                  ? 'PNG Copied to Clipboard!'
                  : copied === 'png-err'
                    ? 'Copy Unavailable - Use Download'
                    : 'Copy PNG Image'}
              </button>
              <a
                href="/api/og/wire"
                download="litmus-solana-wire.png"
                className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2 text-center font-mono-tabular text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)]"
              >
                Download PNG ↓
              </a>
            </div>
          </div>
        </div>
      )}

      {tab === 'embed' && (
        <div className="space-y-3">
          <p className="text-xs text-[var(--text-secondary)]">
            Drop this responsive self-updating widget into Substack, Paragraph, Ghost, or any research article.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              readOnly
              value={iframeSnippet}
              aria-label="Live wire iframe embed code"
              className="flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 font-mono-tabular text-xs text-[var(--text-primary)]"
            />
            <button
              type="button"
              onClick={() => copyValue('embed', iframeSnippet)}
              className="shrink-0 rounded-md bg-[var(--btn-primary-bg)] px-4 py-2 font-mono-tabular text-xs font-bold text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
            >
              {copied === 'embed' ? 'Copied Embed!' : 'Copy Iframe Code'}
            </button>
            <a
              href="/embed/wire"
              target="_blank"
              rel="noreferrer"
              className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-2 text-center font-mono-tabular text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)]"
            >
              Preview ↗
            </a>
          </div>
        </div>
      )}

      <div className="mt-4 flex justify-end border-t border-[var(--border-hairline)] pt-3">
        <CoinGeckoAttribution compact />
      </div>
    </section>
  )
}
