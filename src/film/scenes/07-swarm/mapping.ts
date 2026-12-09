import { COLORS } from '@/src/config/constants'
import { formatPct } from '@/src/story/format'
import type { StoryJSON, Tier } from '@/src/story/types'
import type { AspectRatio } from '../../store'

export type SwarmVariant = 'normal' | 'single' | 'empty'

export interface RingVisual {
  id: string
  symbol: string
  sharePct: number
  shareLabel: string
  tier: Tier | 'clip'
  fill: string
  hasOutline: boolean
  radius: number
  thickness: number
  notchAnglesDeg: [number, number]
  startAngleRad: number
  speedRadPerSec: number
  drawOrderIndex: number // 0 = innermost (draws first)
}

export interface LeaderLabel {
  id: string
  symbol: string
  shareLabel: string
  ringRadius: number
  anchorAngleRad: number
  side: 'left' | 'right'
  labelX: number
  labelY: number
  elbowX: number
  elbowY: number
  anchorX: number
  anchorY: number
}

export interface SwarmMapping {
  variant: SwarmVariant
  rings: RingVisual[]
  labels: LeaderLabel[]
  patternCells: number[]
  cols: number
  rows: number
  palette: string[]
  cardCaption: string
  singleRingCaption: string | null
  debugText: string
}

const TIER_FILL: Record<Tier | 'clip', string> = {
  surface: COLORS.primaryBlue,
  shallows: COLORS.paper,
  deep: COLORS.yellow,
  abyss: COLORS.red,
  clip: COLORS.clip,
}

function seededUnit(seed: number, salt: number): number {
  let x = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0
  x ^= x >>> 16
  x = Math.imul(x, 0x85ebca6b) >>> 0
  x ^= x >>> 13
  x = Math.imul(x, 0xc2b2ae35) >>> 0
  x ^= x >>> 16
  return (x >>> 0) / 4294967296
}

export function mapSwarmData(
  story: StoryJSON,
  aspect: AspectRatio,
  centerX: number,
  centerY: number,
): SwarmMapping {
  const srcRings = story.rings.slice(0, 13) // up to 12 tokens + Other
  const tokenCount = story.totals.tokenCount

  const variant: SwarmVariant =
    tokenCount === 0 || srcRings.length === 0
      ? 'empty'
      : tokenCount === 1 || srcRings.length === 1
        ? 'single'
        : 'normal'

  // Fit concentric rings smoothly around the 220x220 centre card (clear >= 152px inner radius)
  const scaleFactor = aspect === '9:16' ? 0.88 : aspect === '1:1' ? 0.86 : 1.0
  const minInnerR = aspect === '9:16' ? 148 : 158
  const maxOuterR = aspect === '9:16' ? 425 : aspect === '1:1' ? 425 : 445
  const gap = 6

  const maxShare = Math.max(...srcRings.map((r) => r.sharePct), 1)
  const rawThicknesses = srcRings.map((r) => {
    if (variant === 'single') return 64 * scaleFactor
    const tNorm = Math.sqrt(Math.max(0, r.sharePct) / maxShare)
    return (10 + (90 - 10) * tNorm) * scaleFactor
  })

  const availableSpan = Math.max(80, maxOuterR - minInnerR - gap * Math.max(0, srcRings.length - 1))
  const totalRaw = rawThicknesses.reduce((a, b) => a + b, 0) || 1
  const compress = totalRaw > availableSpan ? availableSpan / totalRaw : 1

  // Build from outer (index 0, largest share) inward, then reverse drawOrderIndex so centre draws outward
  const rings: RingVisual[] = []
  let cursorOuter =
    variant === 'single'
      ? minInnerR + rawThicknesses[0]
      : Math.min(maxOuterR, minInnerR + totalRaw * compress + gap * Math.max(0, srcRings.length - 1))

  for (let i = 0; i < srcRings.length; i += 1) {
    const r = srcRings[i]
    const thickness = Math.max(8, rawThicknesses[i] * compress)
    const radius = cursorOuter - thickness * 0.5
    cursorOuter -= thickness + gap

    const tierKey: Tier | 'clip' = r.symbol === 'Other' ? 'clip' : r.tier
    const n1 = Math.floor(seededUnit(story.seed, i * 7 + 1) * 360)
    const n2 = (n1 + 120 + Math.floor(seededUnit(story.seed, i * 7 + 2) * 120)) % 360
    const startAngleRad = seededUnit(story.seed, i * 7 + 3) * Math.PI * 2
    const speedMag = 0.05 + seededUnit(story.seed, i * 7 + 4) * 0.15
    const dir = i % 2 === 0 ? 1 : -1

    rings.push({
      id: `${r.mint}-${i}`,
      symbol: r.symbol,
      sharePct: r.sharePct,
      shareLabel: formatPct(r.sharePct),
      tier: tierKey,
      fill: TIER_FILL[tierKey] ?? r.color,
      hasOutline: tierKey === 'shallows',
      radius,
      thickness,
      notchAnglesDeg: [n1, n2],
      startAngleRad,
      speedRadPerSec: speedMag * dir,
      drawOrderIndex: srcRings.length - 1 - i,
    })
  }

  // Leader labels for top 6 rings (top 4 on 9:16), sorted by angle and placed alternately L/R without overlap
  const maxLabels = aspect === '9:16' ? 4 : 6
  const topRings = rings
    .filter((r) => r.symbol !== 'Other')
    .slice(0, maxLabels)

  const candidates = topRings.map((ring, idx) => {
    const angle = (-Math.PI * 0.72 + idx * ((Math.PI * 1.44) / Math.max(1, topRings.length)))
    return { ring, angle }
  })

  const leftItems: typeof candidates = []
  const rightItems: typeof candidates = []
  candidates
    .sort((a, b) => Math.sin(a.angle) - Math.sin(b.angle))
    .forEach((c, idx) => {
      if (idx % 2 === 0) leftItems.push(c)
      else rightItems.push(c)
    })

  const minRowGap = aspect === '9:16' ? 42 : 46
  const buildSideLabels = (
    items: typeof candidates,
    side: 'left' | 'right',
  ): LeaderLabel[] => {
    const xBase =
      side === 'left'
        ? centerX - (aspect === '9:16' ? 450 : 535)
        : centerX + (aspect === '9:16' ? 450 : 535)
    const startY = centerY - ((items.length - 1) * minRowGap) * 0.5

    return items.map((item, idx) => {
      const targetAngle =
        side === 'left'
          ? Math.PI - (idx - (items.length - 1) * 0.5) * 0.42
          : (idx - (items.length - 1) * 0.5) * 0.42

      const anchorX = centerX + Math.cos(targetAngle) * item.ring.radius
      const anchorY = centerY + Math.sin(targetAngle) * item.ring.radius
      const labelY = startY + idx * minRowGap
      const elbowOffset = side === 'left' ? 75 : -75
      const elbowX = xBase + elbowOffset
      const elbowY = labelY

      return {
        id: item.ring.id,
        symbol: item.ring.symbol,
        shareLabel: item.ring.shareLabel,
        ringRadius: item.ring.radius,
        anchorAngleRad: targetAngle,
        side,
        labelX: xBase,
        labelY,
        elbowX,
        elbowY,
        anchorX,
        anchorY,
      }
    })
  }

  const labels = [
    ...buildSideLabels(leftItems, 'left'),
    ...buildSideLabels(rightItems, 'right'),
  ]

  // Map primary palette cobalt from signaturePattern to contrast-safe COLORS.primaryBlue
  const safePalette = story.signaturePattern.palette.map((c) =>
    c.toUpperCase() === '#2F6BFF' ? COLORS.primaryBlue : c,
  )

  return {
    variant,
    rings,
    labels,
    patternCells: story.signaturePattern.cells,
    cols: story.signaturePattern.cols,
    rows: story.signaturePattern.rows,
    palette: safePalette,
    cardCaption: `Wallet signature \u00B7 ${story.addressShort}`,
    singleRingCaption: variant === 'single' ? 'One ring to rule them all.' : null,
    debugText: `swarm rings=${rings.length} variant=${variant} labels=${labels.length}`,
  }
}
