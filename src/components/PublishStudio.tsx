'use client'

import { fmtPct, fmtPrice, fmtRatio, fmtUsd, shortAddr } from '@/src/lib/forensics/format'
import type { TokenDossier } from '@/src/lib/forensics/types'
import { useState, useSyncExternalStore } from 'react'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'
import { SolanaStampPanel } from './SolanaStampPanel'

const noopSubscribe = () => () => {}

export function PublishStudio({ dossier }: { dossier: TokenDossier }) {
  const [tab, setTab] = useState<'share' | 'embed' | 'solana'>('share')
  const [briefFormat, setBriefFormat] = useState<'thread' | 'single' | 'markdown' | 'tg'>('thread')
  const [previewMode, setPreviewMode] = useState<'feed' | 'raw'>('feed')
  const [chart, setChart] = useState<'verdict' | 'divergence' | 'tape'>('divergence')
  const [embedTheme, setEmbedTheme] = useState<'paper' | 'ink'>('paper')
  const [cardTheme, setCardTheme] = useState<'paper' | 'dark'>('dark')
  const [copied, setCopied] = useState<string | null>(null)

  const fallbackOrigin = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')
  const origin = useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => fallbackOrigin,
  )

  const embedSrc = `/embed/token/${dossier.mint}?chart=${chart}&theme=${embedTheme}`
  const iframeCode = `<iframe src="${origin}${embedSrc}" width="100%" height="${chart === 'verdict' ? 240 : 380}" style="border:1px solid #E2DDD2;border-radius:8px;overflow:hidden;" loading="lazy" title="LITMUS ${dossier.symbol} Live Audit"></iframe>`

  const impact50k =
    dossier.liquidity.slippage.find(s => s.tradeUsd === 50_000)?.aggregatedImpactPct ?? 0

  const dossierUrl = `${origin}/token/${dossier.mint}`

  const threadDraft = [
    `1/ Solana Flow Audit | $${dossier.symbol} (${shortAddr(dossier.mint)}): ${dossier.integrityScore}/100 Integrity (${dossier.regimeLabel}).`,
    `Price: ${fmtPrice(dossier.priceUsd)} (${fmtPct(dossier.priceChange24h)} 24h) across ${fmtUsd(dossier.totalReserveUsd)} depth in ${dossier.liquidity.poolCount} pools.`,
    `2/ Conviction & Tape: ${dossier.divergence.label} (${dossier.divergence.holderChangePct !== null ? `Holders ${fmtPct(dossier.divergence.holderChangePct)} vs Price ${fmtPct(dossier.divergence.priceChangePct)}` : `Price ${fmtPct(dossier.divergence.priceChangePct)}`}). ${dossier.orderflow.summaryLine}`,
    `3/ Churn & Exit Stress: ${fmtRatio(dossier.metrics.weightedTxsPerTrader)} trades/wallet | $50K sell impact = ${impact50k.toFixed(2)}%. Live dossier: ${dossierUrl}`,
  ].join('\n\n')

  const singlePostDraft = `$${dossier.symbol} Solana Flow Integrity: ${dossier.integrityScore}/100 (${dossier.regimeLabel}). Churn ${fmtRatio(dossier.metrics.weightedTxsPerTrader)}/wallet | Depth ${fmtUsd(dossier.totalReserveUsd)} | $50K sell slippage ${impact50k.toFixed(2)}%. Full live audit -> ${dossierUrl}`

  const markdownDraft = [
    `### ${dossier.symbol} (${dossier.name}) Solana Audit`,
    `- **Integrity Score:** ${dossier.integrityScore}/100 (${dossier.regimeLabel})`,
    `- **Price / 24h:** ${fmtPrice(dossier.priceUsd)} (${fmtPct(dossier.priceChange24h)})`,
    `- **Depth & Churn:** ${fmtUsd(dossier.totalReserveUsd)} across ${dossier.liquidity.poolCount} pools | ${fmtRatio(dossier.metrics.weightedTxsPerTrader)} txs/wallet`,
    `- **Exit Impact ($50K):** ${impact50k.toFixed(2)}% | **Snapshot:** #${dossier.snapshotHash}`,
    `- [Open Live LITMUS Dossier](${dossierUrl}) (Data provided by CoinGecko API & Solana RPC)`,
  ].join('\n')

  const tgDraft = [
    `LITMUS AUDIT | $${dossier.symbol} (${dossier.integrityScore}/100 - ${dossier.regimeLabel})`,
    `Price: ${fmtPrice(dossier.priceUsd)} (${fmtPct(dossier.priceChange24h)}) | Depth: ${fmtUsd(dossier.totalReserveUsd)}`,
    `Churn: ${fmtRatio(dossier.metrics.weightedTxsPerTrader)}/wallet | $50K Sell Slip: ${impact50k.toFixed(2)}%`,
    `Conviction: ${dossier.divergence.label} | ${dossier.orderflow.summaryLine}`,
    `Hash #${dossier.snapshotHash} -> ${dossierUrl}`,
  ].join('\n')

  const activeBrief =
    briefFormat === 'thread'
      ? threadDraft
      : briefFormat === 'single'
        ? singlePostDraft
        : briefFormat === 'markdown'
          ? markdownDraft
          : tgDraft

  const xIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    briefFormat === 'single' ? singlePostDraft : threadDraft,
  )}`
  const cardSrc = `/api/og/token/${dossier.mint}?theme=${cardTheme}`

  function copyText(id: string, text: string) {
    navigator.clipboard?.writeText(text)
    setCopied(id)
    setTimeout(() => setCopied(null), 1800)
  }

  async function copyPng() {
    try {
      const res = await fetch(cardSrc)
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
      id="publish-studio"
      className="editorial-card overflow-hidden rounded-lg"
    >
      {/* Top Studio Header Bar */}
      <div className="flex flex-col gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono-tabular text-[10px] font-bold uppercase tracking-widest text-[var(--emerald)]">
            <span>Distribution &amp; Verification Workbench</span>
            <span className="text-[var(--border-hairline)]">|</span>
            <span className="text-[var(--text-secondary)]">#{dossier.snapshotHash}</span>
          </div>
          <h2 className="font-serif-display text-2xl font-bold text-[var(--text-primary)]">
            Publishing &amp; On-Chain Stamp Studio
          </h2>
        </div>

        <div className="flex flex-wrap gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 text-xs font-semibold">
          {[
            { id: 'share', label: '1. Share Card & X Post' },
            { id: 'embed', label: '2. Live Embed Widget' },
            { id: 'solana', label: '3. Solana Proof & Blink' },
          ].map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`rounded px-3 py-1.5 font-mono-tabular text-xs transition ${
                tab === t.id
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="p-5 sm:p-6">
        {tab === 'share' && (
          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            {/* Left Composer, Format Switcher & Exports */}
            <div className="space-y-4 lg:col-span-5">
              {/* Audit Proof Telemetry Strip */}
              <div className="grid grid-cols-3 gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2.5 font-mono-tabular">
                <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5">
                  <span className="block text-[9px] uppercase text-[var(--text-secondary)]">Integrity</span>
                  <strong className="text-xs text-[var(--text-primary)]">{dossier.integrityScore} / 100</strong>
                </div>
                <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5">
                  <span className="block text-[9px] uppercase text-[var(--text-secondary)]">Audit Digest</span>
                  <strong className="text-xs text-[var(--text-primary)]">#{dossier.snapshotHash.slice(0, 8)}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('solana')}
                  className="rounded border border-[var(--emerald)]/30 bg-[var(--emerald-bg)] px-2.5 py-1.5 text-left transition hover:border-[var(--emerald)]"
                >
                  <span className="block text-[9px] uppercase text-[var(--emerald)]">
                    {dossier.onChain.verified ? `Slot #${dossier.onChain.slot}` : 'Solana Proof'}
                  </span>
                  <strong className="text-xs text-[var(--emerald)]">Stamp On-Chain -&gt;</strong>
                </button>
              </div>

              {/* Multi-Format Research Brief Composer */}
              <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-tabular text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Multi-Format Research Brief
                  </span>
                  <span className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                    {activeBrief.length} chars
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 font-mono-tabular text-[11px] font-semibold">
                  {[
                    { id: 'thread', label: 'X Thread' },
                    { id: 'single', label: 'Single Post' },
                    { id: 'markdown', label: 'Markdown' },
                    { id: 'tg', label: 'TG / Discord' },
                  ].map(f => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setBriefFormat(f.id as typeof briefFormat)}
                      className={`rounded px-1.5 py-1 transition ${
                        briefFormat === f.id
                          ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <textarea
                  readOnly
                  rows={7}
                  value={activeBrief}
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 font-mono-tabular text-xs leading-relaxed text-[var(--text-primary)] focus:outline-none"
                />

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => copyText('thread', activeBrief)}
                    className="flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--text-primary)]"
                  >
                    {copied === 'thread' ? 'Copied Brief!' : 'Copy Text'}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText('link', dossierUrl)}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--text-primary)]"
                  >
                    {copied === 'link' ? 'Copied URL!' : 'Copy Link'}
                  </button>
                  <a
                    href={xIntentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-md border border-[var(--cobalt)]/45 bg-[var(--cobalt-bg)] px-3.5 py-2 font-mono-tabular text-xs font-semibold text-[var(--cobalt)] transition hover:bg-[#1E4D8C] hover:text-white"
                  >
                    Post on X ↗
                  </a>
                </div>
              </div>

              {/* Tearsheet Image Export Controls */}
              <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tabular text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Tearsheet Style (1200x630 PNG)
                  </span>
                  <div className="flex rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setCardTheme('dark')}
                      className={`rounded px-2.5 py-0.5 ${
                        cardTheme === 'dark'
                          ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      Terminal Dark
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardTheme('paper')}
                      className={`rounded px-2.5 py-0.5 ${
                        cardTheme === 'paper'
                          ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      Light Paper
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={copyPng}
                    className="flex-1 rounded-md bg-[var(--btn-primary-bg)] px-3.5 py-2 font-mono-tabular text-xs font-bold text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)]"
                  >
                    {copied === 'png'
                      ? 'Copied PNG!'
                      : copied === 'png-err'
                        ? 'Use Download'
                        : 'Copy PNG Image'}
                  </button>
                  <a
                    href={cardSrc}
                    download={`litmus-${dossier.symbol.toLowerCase()}-${cardTheme}.png`}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)]"
                  >
                    Download ↓
                  </a>
                  <a
                    href={cardSrc}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 font-mono-tabular text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]"
                  >
                    Open PNG ↗
                  </a>
                </div>
              </div>
            </div>

            {/* Right Interactive Social Feed & Raw Tearsheet Preview Stage */}
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 sm:p-5 lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 font-mono-tabular text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('feed')}
                    className={`rounded px-2.5 py-1 transition ${
                      previewMode === 'feed'
                        ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Social Feed Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('raw')}
                    className={`rounded px-2.5 py-1 transition ${
                      previewMode === 'raw'
                        ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Raw 1200x630 PNG
                  </button>
                </div>
                <span className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                  Auto-Updated Live Snapshot
                </span>
              </div>

              {previewMode === 'feed' ? (
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#101211] font-serif-display text-sm font-bold text-[#F5F3EE]">
                        L
                      </span>
                      <div>
                        <div className="text-xs font-bold text-[var(--text-primary)]">
                          LITMUS Wire <span className="font-mono-tabular font-normal text-[var(--emerald)]">· Verified Audit</span>
                        </div>
                        <div className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                          @litmus_wire · Digest #{dossier.snapshotHash}
                        </div>
                      </div>
                    </div>
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono-tabular text-[10px] font-semibold text-[var(--text-secondary)]">
                      {dossier.regimeLabel}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                    ${dossier.symbol} Solana Flow Integrity scores{' '}
                    <strong>{dossier.integrityScore}/100</strong>. {dossier.headline} Churn:{' '}
                    <span className="font-mono-tabular">{fmtRatio(dossier.metrics.weightedTxsPerTrader)}</span>/wallet, $50K exit slippage:{' '}
                    <span className="font-mono-tabular">{impact50k.toFixed(2)}%</span>.
                  </p>

                  <div className="overflow-hidden rounded-md border border-[var(--border-hairline)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={cardSrc}
                      alt={`${dossier.symbol} Editorial Tearsheet`}
                      className="w-full block"
                    />
                    <div className="flex items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 font-mono-tabular text-[10px]">
                      <span className="truncate text-[var(--text-secondary)]">
                        {origin.replace(/^https?:\/\//, '')}/token/{shortAddr(dossier.mint, 6, 4)}
                      </span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {dossier.symbol} Liquidity Dossier
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-0.5">
                    <CoinGeckoAttribution compact />
                    <span className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                      Ready to post or bookmark
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cardSrc}
                    alt={`${dossier.symbol} Editorial Tearsheet`}
                    className="w-full rounded-md border border-[var(--border-hairline)] shadow-md"
                  />
                  <div className="flex items-center justify-between font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                    <CoinGeckoAttribution compact />
                    <button
                      type="button"
                      onClick={() => copyText('img-url', `${origin}${cardSrc}`)}
                      className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)]"
                    >
                      {copied === 'img-url' ? 'Copied PNG URL!' : 'Copy PNG URL'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'embed' && (
          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            {/* Left Widget Controls */}
            <div className="space-y-4 lg:col-span-5">
              <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 space-y-3">
                <div className="font-mono-tabular text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Select Auto-Refreshing Chart
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-xs font-medium">
                  {[
                    { id: 'verdict', label: 'Verdict' },
                    { id: 'divergence', label: 'Holders Chart' },
                    { id: 'tape', label: 'Whale Tape' },
                  ].map(c => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setChart(c.id as typeof chart)}
                      className={`rounded border px-2 py-1.5 font-mono-tabular text-[11px] transition ${
                        chart === c.id
                          ? 'border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="font-mono-tabular text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Widget Theme
                  </span>
                  <div className="flex rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-[11px] font-semibold">
                    {(['paper', 'ink'] as const).map(th => (
                      <button
                        key={th}
                        type="button"
                        onClick={() => setEmbedTheme(th)}
                        className={`rounded px-2.5 py-0.5 capitalize ${
                          embedTheme === th
                            ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {th === 'paper' ? 'Paper' : 'Obsidian'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tabular text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Drop-In Iframe Snippet
                  </span>
                  <div className="flex items-center gap-2">
                    <a
                      href={embedSrc}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono-tabular text-[11px] text-[#1E4D8C] underline"
                    >
                      Open ↗
                    </a>
                    <button
                      type="button"
                      onClick={() => copyText('iframe', iframeCode)}
                      className="rounded bg-[var(--btn-primary-bg)] px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
                    >
                      {copied === 'iframe' ? 'Copied!' : 'Copy HTML'}
                    </button>
                  </div>
                </div>
                <pre className="overflow-x-auto rounded-md border border-[#2A2F2C] bg-[#101211] p-3.5 font-mono-tabular text-[11px] text-[#E5E2DA]">
                  {iframeCode}
                </pre>
              </div>
            </div>

            {/* Right Framed Live Iframe Bezel */}
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 lg:col-span-7 space-y-2">
              <div className="flex items-center justify-between font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                <span>Live Auto-Updating Embed Preview</span>
                <span>frame-ancestors *</span>
              </div>
              <div className="overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                <iframe
                  src={embedSrc}
                  title={`LITMUS Embed Preview ${dossier.symbol}`}
                  className="w-full border-0"
                  style={{ height: chart === 'verdict' ? 250 : 380 }}
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'solana' && (
          <SolanaStampPanel mint={dossier.mint} memoPayload={dossier.memoPayload} />
        )}
      </div>
    </section>
  )
}
