import { formatUsd } from '@/src/story/format'
import type { StoryJSON } from '@/src/story/types'
import { invLerp, lerp, logMap } from '../../utils/color'

export interface TowerMapping {
  heightMeters: number
  faceWidth: number
  faceHeight: number
  faceCenterY: number
  variant: 'normal' | 'unavailable' | 'empty'
  totalUsdRaw: number
  totalUsdDisplay: string
  change30dRaw: number | null
  change30dDisplay: string
  curveNote: string | null
  chartLocalPoints: Array<{ x: number; y: number }>
  endDotLocal: { x: number; y: number; z: number }
  cloudSeeds: number[]
  debugText: string
}

export function mapTowerData(story: StoryJSON): TowerMapping {
  const totalRaw = story.totals.totalUsd.raw
  const variant: TowerMapping['variant'] =
    totalRaw === 0
      ? 'empty'
      : story.curve30d.points === null || story.curve30d.points.length < 2
        ? 'unavailable'
        : 'normal'

  const heightMeters =
    totalRaw === null ? 6 : totalRaw <= 0 ? 3 : logMap(totalRaw, 1, 10_000_000, 3, 16)

  const faceWidth = 2.6
  const faceHeight = heightMeters * 0.72
  const faceCenterY = heightMeters * 0.55

  const chartLocalPoints: Array<{ x: number; y: number }> = []
  if (variant === 'normal' && story.curve30d.points) {
    const pts = story.curve30d.points
    const minVal = story.curve30d.min.raw ?? Math.min(...pts.map(p => p.usd))
    const maxVal = story.curve30d.max.raw ?? Math.max(...pts.map(p => p.usd))
    const halfH = faceHeight * 0.42
    for (let i = 0; i < pts.length; i++) {
      const xt = pts.length > 1 ? i / (pts.length - 1) : 0.5
      const x = lerp(-1.2, 1.2, xt)
      const yt = Math.abs(maxVal - minVal) < 1e-6 ? 0.5 : invLerp(minVal, maxVal, pts[i].usd)
      const y = lerp(-halfH, halfH, yt)
      chartLocalPoints.push({ x, y })
    }
  }

  const lastPt =
    chartLocalPoints.length > 0
      ? chartLocalPoints[chartLocalPoints.length - 1]
      : { x: 1.2, y: 0 }

  const endDotLocal = {
    x: lastPt.x,
    y: faceCenterY + lastPt.y,
    z: 1.54,
  }

  const s = story.seed || 1
  const cloudSeeds = [(s % 97) / 97, ((s >>> 8) % 97) / 97, ((s >>> 16) % 97) / 97]

  const usdDisplay = story.totals.totalUsd.display
  const changeDisplay = story.totals.change30dPct.display

  return {
    heightMeters,
    faceWidth,
    faceHeight,
    faceCenterY,
    variant,
    totalUsdRaw: totalRaw ?? 0,
    totalUsdDisplay: totalRaw === 0 ? '$0' : usdDisplay,
    change30dRaw: story.totals.change30dPct.raw,
    change30dDisplay: changeDisplay,
    curveNote: story.curve30d.note,
    chartLocalPoints,
    endDotLocal,
    cloudSeeds,
    debugText: `tower H=${heightMeters.toFixed(2)}m <- totalUsd ${usdDisplay} (${formatUsd(totalRaw ?? 0)}) | 30d ${changeDisplay} | ${variant}`,
  }
}
