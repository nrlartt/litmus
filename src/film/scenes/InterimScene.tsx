'use client'

import { useEffect } from 'react'
import { COLORS } from '@/src/config/constants'
import type { StoryJSON } from '@/src/story/types'
import { useFilmStore } from '../store'

/**
 * Clean StoryJSON-driven placeholders for scenes 5-7 (gauge, gears, swarm) until M4.
 */
export function InterimScene({ story }: { story: StoryJSON }) {
  const sceneId = useFilmStore(s => s.sceneId)
  const setSelectionBox = useFilmStore(s => s.setSelectionBox)
  const setDebugMapping = useFilmStore(s => s.setDebugMapping)

  useEffect(() => {
    setSelectionBox(null)
    if (sceneId === 'gauge') {
      setDebugMapping(
        `gauge (M4 placeholder): ${story.longTail.under1kLiquidityCount} <$1k liq | count=${story.longTail.countPct.display}`,
      )
    } else if (sceneId === 'gears') {
      setDebugMapping(
        `gears (M4 placeholder): ${story.activity.txPerDay.display} tx/d | ${story.activity.tx30d.display} tx30d`,
      )
    } else if (sceneId === 'swarm') {
      setDebugMapping(
        `swarm (M4 placeholder): ${story.activity.distinctSwapped30d.display} swapped | ${story.rings.length} rings`,
      )
    }
  }, [sceneId, setSelectionBox, setDebugMapping, story])

  const cards: Record<
    string,
    { bg: string; fg: string; sub: string; title: string; stat: string; detail: string; badge: string }
  > = {
    gauge: {
      bg: COLORS.salmon,
      fg: COLORS.ink,
      sub: '#2A1817',
      title: 'Liquidity Gauge',
      stat: `${story.longTail.under1kLiquidityCount} illiquid (<$1k pool)`,
      detail: `Concentration: ${story.concentration.label} \u00B7 median GT score ${story.longTail.medianGtScore.display}`,
      badge: 'Scene 6 (M4 SVG Gauge)',
    },
    gears: {
      bg: COLORS.mint,
      fg: COLORS.ink,
      sub: '#16352B',
      title: 'Activity Rhythm',
      stat: `${story.activity.txPerDay.display} tx/day`,
      detail: `${story.activity.tx30d.display} tx in 30d \u00B7 top DEX ${story.activity.topDex ?? 'unavailable'}`,
      badge: 'Scene 7 (M4 SVG + Canvas Gears)',
    },
    swarm: {
      bg: '#F7F4EC',
      fg: COLORS.ink,
      sub: COLORS.ink2,
      title: 'Holdings & Swaps Swarm',
      stat: `${story.activity.distinctSwapped30d.display} tokens swapped`,
      detail: `${story.rings.length} share rings \u00B7 ${story.totals.spamHidden} spam hidden`,
      badge: 'Scene 8 (M4 Swarm)',
    },
  }

  const info = cards[sceneId]
  if (!info) return null

  return (
    <div
      data-testid={`scene-interim-${sceneId}`}
      className="absolute inset-0 flex flex-col items-center justify-center px-[8%] text-center transition-colors duration-300"
      style={{ backgroundColor: info.bg, color: info.fg }}
    >
      <span
        className="mb-4 rounded-full border border-current/25 px-3 py-1 font-medium uppercase tracking-wider opacity-80"
        style={{ fontSize: 'clamp(11px, calc(13 / 1920 * 100cqw), 13px)' }}
      >
        {info.badge}
      </span>
      <h2
        className="font-normal tracking-tight"
        style={{
          fontFamily: 'var(--font-serif)',
          fontSize: 'clamp(28px, calc(96 / 1920 * 100cqw), 88px)',
          lineHeight: 1.04,
        }}
      >
        {info.stat}
      </h2>
      <p
        className="mt-3 font-semibold"
        style={{ fontSize: 'clamp(14px, calc(28 / 1920 * 100cqw), 26px)' }}
      >
        {info.title}
      </p>
      <p
        className="mt-2 max-w-2xl"
        style={{
          color: info.sub,
          fontSize: 'clamp(12px, calc(20 / 1920 * 100cqw), 20px)',
        }}
      >
        {info.detail}
      </p>
    </div>
  )
}
