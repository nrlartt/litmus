import { createPrng } from '@/src/story/seed'
import type { StoryJSON, TokenCard } from '@/src/story/types'
import { gtColorRgb, invLerp, lerp, logMap } from '../../utils/color'

export interface SurfaceBoatItem {
  mint: string
  symbol: string
  scale: number
  tintHex: string
  x: number
  z: number
  rotY: number
  phase: number
}

export interface ShallowsSquareItem {
  mint: string
  scale: number
  x: number
  z: number
  rotY: number
  phase: number
}

export interface AlgaeInstance {
  mint: string
  symbol: string
  x: number
  y: number
  z: number
  height: number
  rotY: number
  seed: number
  colorRgb: [number, number, number]
  emissive: number
  hasAuthorityFlag: boolean
  valueUsd: number
}

export interface RockInstance {
  mint: string
  symbol: string
  x: number
  y: number
  z: number
  scale: number
  seed: number
  colorRgb: [number, number, number]
  isOldestForgotten: boolean
  valueUsd: number
}

export interface SurfaceLabelTarget {
  mint: string
  symbol: string
  valueDisplay: string
  worldPos: [number, number, number]
  priority: number
}

export interface ProjectedSurfaceLabel extends SurfaceLabelTarget {
  xPct: number
  yPct: number
}

export interface SurfaceMapping {
  variant: 'normal' | 'one_token' | 'empty_long_tail'
  aboveCount: number
  belowCount: number
  spamHidden: number
  dustCount: number
  surfaceBoats: SurfaceBoatItem[]
  shallowsSquares: ShallowsSquareItem[]
  algae: AlgaeInstance[]
  rocks: RockInstance[]
  sedimentCount: number
  labelTargets: SurfaceLabelTarget[]
  oldestForgottenRock: RockInstance | null
  oldestForgottenLabel: string
  debugText: string
}

function seededRingPositions(count: number, minR: number, maxR: number, seed: number): Array<[number, number]> {
  const rng = createPrng(seed ^ 0x4a2f91)
  const pts: Array<[number, number]> = []
  let attempts = 0
  while (pts.length < count && attempts < count * 18) {
    attempts++
    const ang = rng() * Math.PI * 2
    const r = minR + Math.sqrt(rng()) * (maxR - minR)
    const x = Math.cos(ang) * r
    const z = Math.sin(ang) * r
    // Keep camera corridor (x near 0, z in 3.5..9) somewhat open so hero boat stays clear
    if (Math.abs(x) < 1.35 && z > 2.2 && z < 8.8) continue
    let ok = true
    for (const [ox, oz] of pts) {
      if ((ox - x) ** 2 + (oz - z) ** 2 < 0.85 * 0.85) {
        ok = false
        break
      }
    }
    if (ok || attempts > count * 12) pts.push([x, z])
  }
  return pts
}

export function mapSurfaceData(story: StoryJSON): SurfaceMapping {
  const variant: SurfaceMapping['variant'] =
    story.longTail.count === 0
      ? story.totals.tokenCount <= 1
        ? 'one_token'
        : 'empty_long_tail'
      : 'normal'

  const surfaceSrc = story.tiers.surface.filter(c => c.mint !== story.anchor?.mint).slice(0, 12)
  const maxSurfaceShare = Math.max(0.01, ...surfaceSrc.map(c => c.sharePct.raw ?? 0.01))
  const boatPos = seededRingPositions(surfaceSrc.length, 2.5, 9.0, story.seed + 11)

  const surfaceBoats: SurfaceBoatItem[] = surfaceSrc.map((c, idx) => {
    const share = Math.max(0.01, c.sharePct.raw ?? 0.01)
    const scale = lerp(0.35, 1.0, Math.sqrt(share / maxSurfaceShare))
    const tintT = surfaceSrc.length > 1 ? idx / (surfaceSrc.length - 1) : 0
    const g = Math.round(lerp(255, 242, tintT))
    const b = Math.round(lerp(255, 227, tintT))
    const r = Math.round(lerp(255, 242, tintT * 0.6))
    const [x, z] = boatPos[idx] ?? [3 + idx * 0.7, -3]
    return {
      mint: c.mint,
      symbol: c.symbol,
      scale,
      tintHex: `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`,
      x,
      z,
      rotY: ((c.seed % 360) * Math.PI) / 180,
      phase: (c.change24hPct.raw ?? 0) * 0.15 + idx * 0.6,
    }
  })

  const shallowsSrc = story.tiers.shallows.slice(0, 24)
  const shallowPos = seededRingPositions(shallowsSrc.length, 2.5, 9.0, story.seed + 73)
  const shallowsSquares: ShallowsSquareItem[] = shallowsSrc.map((c, idx) => {
    const [x, z] = shallowPos[idx] ?? [-4 + idx * 0.4, -2]
    return {
      mint: c.mint,
      scale: lerp(0.42, 0.95, clampFraction((c.valueUsd.raw ?? 1) / 5000)),
      x,
      z,
      rotY: ((c.seed % 360) * Math.PI) / 180,
      phase: (c.change24hPct.raw ?? 0) * 0.2 + idx * 0.4,
    }
  })

  // Deep tier -> swaying algae ribbons (max 120)
  const deepSrc = story.tiers.deep.slice(0, 120)
  const algaePos = seededRingPositions(deepSrc.length, 1.6, 8.8, story.seed + 199)
  const algae: AlgaeInstance[] = deepSrc.map((c, idx) => {
    const valUsd = Math.max(0.01, c.valueUsd.raw ?? 0.5)
    const liq = Math.max(1000, c.liquidityUsd.raw ?? 5000)
    const height = logMap(valUsd, 0.01, 10_000, 0.55, 2.5)
    const rawRoot = -lerp(1.2, 4.2, 1 - invLerp(3.0, 5.4, Math.log10(liq)))
    // Keep algae tip + buoy cleanly below waterline y = -0.42 so nothing pokes into #boat
    const rootDepth = Math.min(rawRoot, -(height + 0.45))
    const [x, z] = algaePos[idx] ?? [Math.cos(idx) * 3.5, Math.sin(idx) * 3.5]
    const gt = c.gtScore.raw
    const colorRgb = gtColorRgb(gt, 1)
    const hasAuthorityFlag =
      c.flags.includes('mint_authority') || c.flags.includes('freeze_authority')
    return {
      mint: c.mint,
      symbol: c.symbol,
      x,
      y: rootDepth,
      z,
      height,
      rotY: ((c.seed % 360) * Math.PI) / 180,
      seed: (c.seed % 1000) / 100,
      colorRgb,
      emissive: gt !== null && gt >= 70 ? 0.18 : 0,
      hasAuthorityFlag,
      valueUsd: valUsd,
    }
  })

  // Abyss tier -> rocks on seabed y = -6.5 (max 120)
  const abyssSrc = story.tiers.abyss.slice(0, 120)
  const rockPos = seededRingPositions(abyssSrc.length, 1.4, 8.4, story.seed + 317)
  const oldestMint = story.longTail.oldestForgotten?.mint
  const rocks: RockInstance[] = abyssSrc.map((c, idx) => {
    const valUsd = Math.max(0.01, c.valueUsd.raw ?? 0.1)
    const scale = logMap(valUsd, 0.01, 1000, 0.15, 0.7)
    const [x, z] = rockPos[idx] ?? [Math.cos(idx + 1) * 3.2, Math.sin(idx + 1) * 3.2]
    const colorRgb = gtColorRgb(c.gtScore.raw, 0.75)
    return {
      mint: c.mint,
      symbol: c.symbol,
      x,
      y: -6.5 + scale * 0.45,
      z,
      scale,
      seed: (c.seed % 1000) / 100,
      colorRgb,
      isOldestForgotten: c.mint === oldestMint,
      valueUsd: valUsd,
    }
  })

  const overflowTotal = Math.max(0, story.tierCounts.deep + story.tierCounts.abyss - 240)
  const sedimentCount = Math.min(2000, overflowTotal * 8)

  // Up to 8 labels (top long tail by value + oldestForgotten)
  const cardByMint = new Map<string, TokenCard>(
    [...deepSrc, ...abyssSrc].map(c => [c.mint, c]),
  )
  const labelCandidates: SurfaceLabelTarget[] = []
  for (const a of algae) {
    const card = cardByMint.get(a.mint)
    if (!card) continue
    labelCandidates.push({
      mint: a.mint,
      symbol: a.symbol,
      valueDisplay: card.valueUsd.display,
      worldPos: [a.x, a.y + a.height + 0.12, a.z],
      priority: (card.valueUsd.raw ?? 0) + (a.mint === oldestMint ? 1e9 : 0),
    })
  }
  for (const r of rocks) {
    const card = cardByMint.get(r.mint)
    if (!card) continue
    labelCandidates.push({
      mint: r.mint,
      symbol: r.symbol,
      valueDisplay: card.valueUsd.display,
      worldPos: [r.x, r.y + r.scale + 0.15, r.z],
      priority: (card.valueUsd.raw ?? 0) + (r.isOldestForgotten ? 1e9 : 0),
    })
  }
  labelCandidates.sort((a, b) => b.priority - a.priority)
  const labelTargets = labelCandidates.slice(0, 8)

  const oldestRock =
    rocks.find(r => r.isOldestForgotten) ??
    (rocks.length > 0 ? rocks[0] : null)

  const oldestForgottenLabel = story.longTail.oldestForgotten
    ? `${story.longTail.oldestForgotten.symbol} \u00B7 ${story.longTail.oldestForgotten.lastTradeDisplay}`
    : oldestRock
      ? oldestRock.symbol
      : 'Long tail'

  return {
    variant,
    aboveCount: story.tierCounts.surface + story.tierCounts.shallows,
    belowCount: story.longTail.count,
    spamHidden: story.totals.spamHidden,
    dustCount: story.totals.dustCount,
    surfaceBoats,
    shallowsSquares,
    algae,
    rocks,
    sedimentCount,
    labelTargets,
    oldestForgottenRock: oldestRock,
    oldestForgottenLabel,
    debugText: `surface above=${story.tierCounts.surface + story.tierCounts.shallows} (${surfaceBoats.length} boats, ${shallowsSquares.length} sq) | below=${story.longTail.count} (${algae.length} algae, ${rocks.length} rocks)`,
  }
}

function clampFraction(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}
