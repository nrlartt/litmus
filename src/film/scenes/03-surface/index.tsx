'use client'

import { useEffect, useMemo, useState } from 'react'
import { COLORS } from '@/src/config/constants'
import type { StoryJSON } from '@/src/story/types'
import { useFilmStore } from '../../store'
import { oceanHudLatest, subscribeOceanHud, type OceanHudSnapshot } from '../OceanWorld'
import { mapSurfaceData } from './mapping'

export function SurfaceOverlay2D({ story }: { story: StoryJSON }) {
  const sceneId = useFilmStore(s => s.sceneId)
  const localTime = useFilmStore(s => s.sceneLocalTime)
  const aspect = useFilmStore(s => s.aspect)
  const setSelectionBox = useFilmStore(s => s.setSelectionBox)

  const mapped = useMemo(() => mapSurfaceData(story), [story])
  const [hud, setHud] = useState<OceanHudSnapshot>(() => oceanHudLatest)

  useEffect(() => {
    return subscribeOceanHud(snap => setHud(snap))
  }, [])

  // SelectionBox around full-width waterline meniscus strip at 1.5s -> 5.9s
  useEffect(() => {
    if (sceneId !== 'surface') return
    if (localTime >= 1.5 && localTime < 5.9) {
      setSelectionBox({
        x: 1,
        y: Math.max(8, hud.waterlinePct - 1.4),
        w: 98,
        h: 2.8,
        label: 'Surface',
        visible: true,
      })
    }
  }, [sceneId, localTime, hud.waterlinePct, setSelectionBox])

  const hasLongTail = mapped.belowCount > 0

  return (
    <div data-testid="scene-surface-2d" className="pointer-events-none absolute inset-0 z-20">
      {/* Wavy glowing cyan-white waterline meniscus strip */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0"
        style={{
          top: `${hud.waterlinePct}%`,
          height: '22px',
          transform: 'translateY(-50%)',
          opacity: localTime > 10.6 ? Math.max(0, 1 - (localTime - 10.6) / 0.8) : 0.92,
        }}
      >
        <svg viewBox="0 0 1200 22" preserveAspectRatio="none" className="h-full w-full">
          <defs>
            <linearGradient id="surface-meniscus-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#94EFF2" stopOpacity="0.6" />
              <stop offset="50%" stopColor="#ECFCFF" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#94EFF2" stopOpacity="0.6" />
            </linearGradient>
          </defs>
          <path
            d="M0,11 Q150,3 300,11 T600,11 T900,11 T1200,11"
            fill="none"
            stroke="url(#surface-meniscus-grad)"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M0,13 Q150,6 300,13 T600,13 T900,13 T1200,13"
            fill="none"
            stroke="#1BA3AB"
            strokeOpacity="0.5"
            strokeWidth="2"
          />
        </svg>
      </div>

      {/* Top-left above-surface headline with sunset contrast scrim */}
      <div
        className="absolute rounded-2xl bg-[#1A1C34]/48 px-4 py-2.5 backdrop-blur-[4px]"
        style={{
          top: 'var(--safe-top)',
          left: 'var(--safe-x)',
          maxWidth: aspect === '9:16' ? '82%' : '54%',
          color: '#FFF7EC',
          textShadow: '0 2px 14px rgba(0,0,0,0.48)',
        }}
      >
        <h2
          style={{
            fontFamily: 'var(--font-serif)',
            fontSize:
              aspect === '9:16'
                ? 'clamp(28px, calc(62 / 1080 * 100cqw), 56px)'
                : 'clamp(28px, calc(60 / 1920 * 100cqw), 60px)',
            lineHeight: 1.05,
          }}
        >
          Above: {mapped.aboveCount} {mapped.aboveCount === 1 ? 'token' : 'tokens'} you can sell.
        </h2>
      </div>

      {/* Top-right spam + dust hidden pill */}
      <div
        className="absolute rounded-md px-2.5 py-1 text-white"
        style={{
          top: aspect === '9:16' ? 'calc(var(--safe-top) + 64px)' : 'var(--safe-top)',
          right: 'var(--safe-x)',
          backgroundColor: 'rgba(0, 0, 0, 0.48)',
          fontFamily: 'var(--font-mono)',
          fontSize: 'clamp(11px, calc(12 / 1920 * 100cqw), 13px)',
        }}
      >
        +{mapped.spamHidden} spam &middot; {mapped.dustCount} dust hidden
      </div>

      {/* Projected non-overlapping underwater token labels (<= 8) */}
      {hasLongTail &&
        hud.labels.map(lbl => (
          <div
            key={lbl.mint}
            className="absolute -translate-x-1/2 -translate-y-full"
            style={{
              left: `${lbl.xPct}%`,
              top: `${lbl.yPct}%`,
            }}
          >
            <div
              className="whitespace-nowrap rounded px-2 py-0.5 text-white shadow"
              style={{
                backgroundColor: 'rgba(8, 30, 34, 0.82)',
                borderRadius: '4px',
                fontFamily: 'var(--font-mono)',
                fontSize: 'clamp(11px, calc(13 / 1920 * 100cqw), 13px)',
              }}
            >
              {lbl.symbol} <span className="text-[#BFE9F0]">{lbl.valueDisplay}</span>
            </div>
            <div
              className="mx-auto"
              style={{ width: '1px', height: '14px', backgroundColor: COLORS.foam }}
            />
          </div>
        ))}

      {/* Bottom-left below-surface headline + 5-stop GT legend */}
      <div
        className="absolute rounded-xl bg-[#081E22]/55 px-3.5 py-2.5 backdrop-blur-xs"
        style={{
          left: 'var(--safe-x)',
          bottom: aspect === '9:16' ? '19%' : 'calc(var(--safe-bottom) + 38px)',
          maxWidth: aspect === '9:16' ? '88%' : '56%',
          color: '#FFFFFF',
        }}
      >
        <h2
          style={{
            fontFamily: 'var(--font-serif)',
            fontSize:
              aspect === '9:16'
                ? 'clamp(28px, calc(60 / 1080 * 100cqw), 54px)'
                : 'clamp(28px, calc(60 / 1920 * 100cqw), 60px)',
            lineHeight: 1.05,
          }}
        >
          Below: {mapped.belowCount} you probably can&apos;t.
        </h2>

        <div className="mt-2 flex flex-wrap items-center gap-3">
          <span
            style={{
              color: '#E6FAFA',
              fontSize: 'clamp(11px, calc(14 / 1920 * 100cqw), 14px)',
            }}
          >
            Liquidity under $250k &middot; colour = GT Score
          </span>
          <div
            aria-label="GT Score color scale"
            className="h-[6px] w-[160px] rounded-full"
            style={{
              background: `linear-gradient(90deg, ${COLORS.gtNull} 0%, ${COLORS.gt0} 20%, ${COLORS.gt40} 50%, ${COLORS.gt70} 75%, ${COLORS.gt100} 100%)`,
            }}
          />
        </div>
      </div>
    </div>
  )
}
