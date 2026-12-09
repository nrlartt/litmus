'use client'

import Link from 'next/link'
import { useState } from 'react'
import { COINGECKO_API_URL, GECKOTERMINAL_URL } from '@/src/config/constants'
import { formatRelativeTime } from '@/src/story/format'
import type { StoryJSON } from '@/src/story/types'
import { type AspectRatio, useFilmStore } from '../film/store'
import { Toast } from './Toast'

export function EndScreen({
  story,
  opacity,
  onReplay,
}: {
  story: StoryJSON
  opacity: number
  onReplay: () => void
}) {
  const aspect = useFilmStore(s => s.aspect)
  const setAspect = useFilmStore(s => s.setAspect)
  const sealedSig = useFilmStore(s => s.sealedSig)

  const [toast, setToast] = useState<string | null>(null)
  const [showHidden, setShowHidden] = useState(false)
  const [showSources, setShowSources] = useState(false)

  const dataAge = formatRelativeTime(story.dataAsOf, story.generatedAt)

  return (
    <div
      data-testid="end-screen"
      className="absolute inset-x-0 bottom-0 z-30 flex flex-col items-center px-[4%]"
      style={{
        paddingBottom: aspect === '9:16' ? '14%' : 'calc(var(--safe-bottom) + 10px)',
        opacity,
        pointerEvents: opacity > 0.25 ? 'auto' : 'none',
      }}
    >
      <div
        className={`w-full max-w-3xl rounded-2xl border border-white/15 text-white shadow-2xl ${
          aspect === '9:16' ? 'p-3' : 'p-4'
        }`}
        style={{
          backgroundColor: 'rgba(18, 18, 20, 0.72)',
          backdropFilter: 'blur(16px)',
        }}
      >
        {/* Main CTA bar (§14.4: 48px tall buttons on desktop/square, compact wrap on portrait) */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => setToast(`PNG export for ${aspect} arrives in M5`)}
            className="h-11 rounded-xl border border-white/15 bg-white/10 px-3.5 text-xs font-medium hover:bg-white/20 sm:h-12 sm:px-4 sm:text-sm"
          >
            Save PNG
          </button>

          <div className="flex h-11 items-center overflow-hidden rounded-xl border border-white/15 bg-white/10 sm:h-12">
            <button
              type="button"
              onClick={() => setToast(`MP4/WebM export (${aspect}) arrives in M5`)}
              className="h-full px-3 text-xs font-medium hover:bg-white/15 sm:px-3.5 sm:text-sm"
            >
              Export video
            </button>
            <div className="flex h-full border-l border-white/15">
              {(['16:9', '1:1', '9:16'] as AspectRatio[]).map(a => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAspect(a)}
                  className={`px-2 font-mono text-[11px] ${
                    aspect === a ? 'bg-white/25 text-white' : 'text-white/70 hover:text-white'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setToast('Share composer opens in M5')}
            className="h-11 rounded-xl border border-white/15 bg-white/10 px-3.5 text-xs font-medium hover:bg-white/20 sm:h-12 sm:px-4 sm:text-sm"
          >
            Share on X
          </button>

          <button
            type="button"
            onClick={() => setToast('Seal on Solana (Memo) arrives in M5')}
            className="h-11 rounded-xl bg-[#2B66FA] px-4 text-xs font-semibold text-white hover:opacity-90 sm:h-12 sm:px-5 sm:text-sm"
          >
            {sealedSig ? 'Sealed on Solana \u2713' : 'Seal on Solana'}
          </button>

          <button
            type="button"
            onClick={onReplay}
            className="h-11 rounded-xl border border-white/15 px-3.5 text-xs font-medium text-white/90 hover:bg-white/10 sm:h-12 sm:px-4 sm:text-sm"
          >
            Replay
          </button>
        </div>

        {/* Secondary disclosures row */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-white/75">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/" className="underline decoration-white/30 hover:text-white">
              Watch another wallet
            </Link>

            <button
              type="button"
              onClick={() => setShowHidden(v => !v)}
              className="rounded-md bg-white/10 px-2.5 py-1 text-white/85 hover:bg-white/15"
            >
              Spam / dust hidden: {story.totals.spamHidden + story.totals.dustCount} (
              {story.totals.spamHidden} spam &middot; {story.totals.dustCount} dust)
            </button>

            <button
              type="button"
              onClick={() => setShowSources(v => !v)}
              className="underline decoration-white/30 hover:text-white"
            >
              Data sources
            </button>
          </div>

          <span>Data as of {dataAge === 'just now' ? 'now' : dataAge}</span>
        </div>

        {showHidden && (
          <div className="mt-3 max-h-28 overflow-y-auto rounded-lg border border-white/10 bg-black/50 p-2.5 text-[11px] text-white/80">
            {story.meta.hiddenTokens.length === 0 ? (
              <span>No spam or dust filtered for this wallet.</span>
            ) : (
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                {story.meta.hiddenTokens.slice(0, 16).map(h => (
                  <div key={h.mint} className="truncate font-mono">
                    {h.symbol} &middot; {h.reason}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {showSources && (
          <div className="mt-3 rounded-lg border border-white/10 bg-black/50 p-2.5 text-[11px] text-white/80">
            <div>
              Balances: <span className="font-mono">{story.meta.sources.balances}</span> &middot;
              OHLCV: <span className="font-mono">{story.meta.sources.ohlcv}</span> &middot; Swaps:{' '}
              <span className="font-mono">{story.meta.sources.swaps}</span> &middot; Plan:{' '}
              <span className="font-mono">{story.meta.sources.plan}</span>
            </div>
            <div className="mt-1">
              On-chain data provided by{' '}
              <a href={GECKOTERMINAL_URL} target="_blank" rel="noopener noreferrer" className="underline">
                GeckoTerminal
              </a>{' '}
              &middot; Price data by{' '}
              <a href={COINGECKO_API_URL} target="_blank" rel="noopener noreferrer" className="underline">
                CoinGecko
              </a>
            </div>
          </div>
        )}
      </div>

      <Toast message={toast} onDismiss={() => setToast(null)} />
    </div>
  )
}
