'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { COLORS } from '@/src/config/constants'
import { FEATURED_WALLETS } from '@/src/config/featured'
import { formatAddressShort } from '@/src/story/format'
import type { ErrorCode } from '@/src/story/types'

export interface LoadingErrorState {
  code: ErrorCode
  message: string
  retryAfterSec?: number
}

const STEPS: Array<{ id: 'reading' | 'pricing' | 'directing'; label: string }> = [
  { id: 'reading', label: 'Reading activity' },
  { id: 'pricing', label: 'Pricing tokens' },
  { id: 'directing', label: 'Directing your film' },
]

export function LoadingStage({
  address,
  stage,
  pct,
  partialSummary,
  error,
  onRetry,
}: {
  address: string
  stage: 'reading' | 'pricing' | 'directing'
  pct: number
  partialSummary: { tokens?: number; signatures?: number }
  error: LoadingErrorState | null
  onRetry: () => void
}) {
  const addressShort = formatAddressShort(address)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [countdown, setCountdown] = useState<number>(error?.retryAfterSec ?? 0)

  useEffect(() => {
    const t0 = Date.now()
    const id = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - t0) / 1000))
    }, 1000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (!error || error.code !== 'RATE_LIMITED') return
    const total = error.retryAfterSec ?? 30
    const startMs = Date.now()
    const id = setInterval(() => {
      const left = Math.max(0, total - Math.floor((Date.now() - startMs) / 1000))
      setCountdown(left)
      if (left <= 0) {
        clearInterval(id)
        onRetry()
      }
    }, 500)
    return () => clearInterval(id)
  }, [error, onRetry])

  const stageIdx = STEPS.findIndex(s => s.id === stage)

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0A0A0A] px-4 py-8 text-[#F5F5F5]">
      {/* Scene 0 white slide skeleton (< 300ms immediate render per §14.2) */}
      <div
        data-testid="loading-skeleton"
        className="relative aspect-video w-full max-w-4xl overflow-hidden rounded-xl bg-white p-[7%] text-[#111111] shadow-2xl"
      >
        {/* Static clip-art bar placeholder */}
        <svg
          aria-hidden="true"
          viewBox="0 0 120 100"
          className="absolute right-[7%] top-[16%] w-16 md:w-24"
        >
          <rect x="6" y="46" width="24" height="46" rx="2" fill={COLORS.clip} />
          <rect x="44" y="22" width="24" height="70" rx="2" fill={COLORS.clip} />
          <rect x="82" y="8" width="24" height="84" rx="2" fill={COLORS.clip} />
        </svg>

        <div className="wp-shimmer h-9 w-56 rounded-md md:h-12 md:w-80" />

        <p className="mt-4 text-sm text-[#3D3D3D] md:text-lg">
          An overview of <span className="font-mono font-medium">{addressShort}</span>
        </p>

        <div className="my-6 h-px w-full bg-[#E3E5E8]" />

        <div className="space-y-3">
          <div className="wp-shimmer h-4 w-3/4 rounded" />
          <div className="wp-shimmer h-4 w-1/2 rounded" />
        </div>

        <div className="absolute bottom-[10%] left-[7%] text-xs text-[#595959]">
          1 &nbsp;|&nbsp; Preparing report for <span className="font-mono">{addressShort}</span>
        </div>
      </div>

      {/* Streamed progress OR error panel */}
      <div className="mt-6 w-full max-w-xl">
        {error ? (
          <div
            data-testid="loading-error"
            role="alert"
            className="rounded-xl border border-white/15 bg-[#121214] p-5 text-center"
          >
            <p className="text-base font-medium text-white">
              {error.code === 'RATE_LIMITED'
                ? `Too many films at once. Next take in ${countdown || error.retryAfterSec || 10}s.`
                : error.message}
            </p>
            <div className="mt-4 flex items-center justify-center gap-3">
              {error.code === 'UPSTREAM_DOWN' || error.code === 'TIMEOUT' ? (
                <button
                  type="button"
                  onClick={onRetry}
                  className="rounded-lg bg-[#2B66FA] px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
                >
                  Retry
                </button>
              ) : null}

              {error.code === 'EMPTY_WALLET' && FEATURED_WALLETS[0] && (
                <Link
                  href={`/w/${FEATURED_WALLETS[0].address}`}
                  className="rounded-lg bg-[#2B66FA] px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
                >
                  Try a real wallet &rarr;
                </Link>
              )}

              <Link
                href="/"
                className="rounded-lg border border-white/20 px-4 py-2 text-sm text-white/85 hover:bg-white/10"
              >
                Back home
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Thin #2B66FA progress bar */}
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full bg-[#2B66FA] transition-all duration-300"
                style={{ width: `${Math.max(8, Math.min(100, pct))}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#C7C7C7]">
              <div className="flex flex-wrap items-center gap-4">
                {STEPS.map((step, i) => {
                  const done = i < stageIdx || pct >= 100
                  const active = i === stageIdx && pct < 100
                  return (
                    <span
                      key={step.id}
                      className={`flex items-center gap-1.5 ${
                        done ? 'text-white' : active ? 'text-[#BFD6FF]' : 'text-white/45'
                      }`}
                    >
                      <span aria-hidden="true">{done ? '\u2713' : active ? '\u25CF' : '\u25CB'}</span>
                      <span>{step.label}</span>
                    </span>
                  )
                })}
              </div>

              {(partialSummary.tokens !== undefined || partialSummary.signatures !== undefined) && (
                <span className="font-mono text-white/80">
                  {partialSummary.tokens !== undefined
                    ? `Found ${partialSummary.tokens.toLocaleString('en-US')} tokens`
                    : ''}
                  {partialSummary.tokens !== undefined && partialSummary.signatures !== undefined
                    ? ' \u00B7 '
                    : ''}
                  {partialSummary.signatures !== undefined
                    ? `${partialSummary.signatures.toLocaleString('en-US')} signatures`
                    : ''}
                </span>
              )}
            </div>

            {elapsedSec >= 10 && (
              <p className="text-center text-xs text-[#BFD6FF]">Big wallet. Still counting&hellip;</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
