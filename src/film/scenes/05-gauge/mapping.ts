import { formatDate } from '@/src/story/format'
import type { StoryJSON } from '@/src/story/types'
import { clamp01 } from '../../utils/color'

export interface GaugeMapping {
  variant: 'normal' | 'empty'
  countPctRaw: number
  countPctDisplay: string
  valuePctRaw: number
  valuePctDisplay: string
  firstActivityLabel: string
  todayLabel: string
  omegaA: number
  shapeSeeds: number[]
  debugText: string
}

export function mapGaugeData(story: StoryJSON): GaugeMapping {
  const ltCountPct = story.longTail.countPct.raw ?? 0
  const ltValPct = story.longTail.valuePct.raw ?? 0
  const variant: GaugeMapping['variant'] = story.longTail.count === 0 ? 'empty' : 'normal'

  const firstRaw = story.activity.firstActivityDisplay
  const firstActivityLabel =
    firstRaw === 'unavailable'
      ? 'first activity unavailable'
      : story.activity.firstIsLowerBound
        ? `since at least ${firstRaw}`
        : firstRaw

  const txPerDay = Math.max(story.activity.txPerDay.raw ?? 0.5, 0.1)
  const logNorm = clamp01(
    (Math.log10(Math.min(200, txPerDay)) - Math.log10(0.1)) /
      (Math.log10(200) - Math.log10(0.1)),
  )
  const omegaA = 0.15 + (2.4 - 0.15) * logNorm

  const s = story.seed || 1
  const shapeSeeds = [
    ((s % 50) - 25),
    (((s >>> 6) % 50) - 25),
    (((s >>> 12) % 50) - 25),
    (((s >>> 18) % 50) - 25),
  ]

  return {
    variant,
    countPctRaw: clamp01(ltCountPct / 100) * 100,
    countPctDisplay: story.longTail.countPct.display,
    valuePctRaw: clamp01(ltValPct / 100) * 100,
    valuePctDisplay: story.longTail.valuePctDisplay,
    firstActivityLabel,
    todayLabel: `Today \u00B7 ${formatDate(story.generatedAt)}`,
    omegaA,
    shapeSeeds,
    debugText: `gauge count=${story.longTail.countPct.display} (${(ltCountPct * 1.8).toFixed(1)}deg) | value=${story.longTail.valuePctDisplay} (${(ltValPct * 1.8).toFixed(1)}deg)`,
  }
}
