'use client'

import { useMemo } from 'react'
import type { StoryJSON } from '@/src/story/types'
import { useFilmStore } from '../../store'
import { mapBoatData } from './mapping'

export function BoatOverlay2D({ story }: { story: StoryJSON }) {
  const aspect = useFilmStore(s => s.aspect)
  const localTime = useFilmStore(s => s.sceneLocalTime)
  const reducedMotion = useFilmStore(s => s.reducedMotion)

  const mapped = useMemo(() => mapBoatData(story), [story])
  const enterOpacity = reducedMotion ? 1 : Math.min(1, Math.max(0, (localTime - 0.3) / 0.7))

  return (
    <div
      data-testid="scene-boat-2d"
      className="pointer-events-none absolute inset-0 z-20"
      style={{ opacity: enterOpacity }}
    >
      {/* Top-left editorial text over dark sunset zenith with soft scrim */}
      <div
        className="absolute rounded-2xl bg-[#1A1C34]/45 px-4 py-3 backdrop-blur-[4px]"
        style={{
          top: 'var(--safe-top)',
          left: 'var(--safe-x)',
          maxWidth: aspect === '9:16' ? '56%' : '54%',
          color: '#FFF7EC',
          textShadow: '0 1px 14px rgba(0,0,0,0.45)',
        }}
      >
        {mapped.variant === 'empty' ? (
          <h2
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize:
                aspect === '9:16'
                  ? 'clamp(34px, calc(74 / 1080 * 100cqw), 70px)'
                  : 'clamp(34px, calc(92 / 1920 * 100cqw), 92px)',
              lineHeight: 1.02,
            }}
          >
            No anchor. The sea is all yours.
          </h2>
        ) : (
          <>
            <div
              className="font-semibold"
              style={{ fontSize: 'clamp(13px, calc(18 / 1920 * 100cqw), 18px)' }}
            >
              Your anchor
            </div>
            <h2
              className="mt-1 tracking-tight"
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize:
                  aspect === '9:16'
                    ? 'clamp(42px, calc(96 / 1080 * 100cqw), 88px)'
                    : 'clamp(40px, calc(96 / 1920 * 100cqw), 96px)',
                lineHeight: 1.0,
              }}
            >
              {mapped.symbol}
            </h2>
            <p
              className="mt-2 font-medium"
              style={{ fontSize: 'clamp(13px, calc(20 / 1920 * 100cqw), 20px)' }}
            >
              {mapped.shareDisplay} of the wallet &middot; {mapped.valueDisplay}
            </p>
          </>
        )}
      </div>

      {/* Bottom-left mono stats over ocean shadow (positioned safely above footer) */}
      {mapped.variant !== 'empty' && (
        <div
          className="absolute rounded-md bg-[#0E3B4A]/65 px-2.5 py-1.5 backdrop-blur-xs"
          style={{
            left: 'var(--safe-x)',
            bottom: aspect === '9:16' ? '18%' : 'calc(var(--safe-bottom) + 38px)',
            color: '#FFF7EC',
            fontFamily: 'var(--font-mono)',
            fontSize: 'clamp(11px, calc(14 / 1920 * 100cqw), 14px)',
            textShadow: '0 1px 10px rgba(0,0,0,0.45)',
          }}
        >
          7d volatility {mapped.volDisplay} &middot; 24h {mapped.change24hDisplay} &middot; liquidity{' '}
          {mapped.liquidityDisplay}
        </div>
      )}
    </div>
  )
}
