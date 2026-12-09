import { COLORS } from '@/src/config/constants'
import { formatCount } from '@/src/story/format'
import type { StoryJSON } from '@/src/story/types'
import { clamp01 } from '../../utils/color'

export type GearsVariant = 'normal' | 'inactive' | 'no_swaps'

export interface BeltTokenItem {
  mint: string
  symbol: string
  fill: string
  textColor: string
  stroke?: string
}

export interface GearsMapping {
  variant: GearsVariant
  isStatic: boolean
  swapsUnavailable: boolean
  gearsWord: string
  headlineText: string
  statsStripText: string
  omegaA: number
  beltSpeedPx: number
  startPhaseA: number
  beltItems: BeltTokenItem[]
  histogramNorm: number[]
  busiestUtcHour: number | null
  busiestUtcLabel: string
  busiestLocalLabel: string
  debugText: string
}

function hashSeed(input: string, fallback: number): number {
  let h = fallback ^ 0x811c9dc5
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

const BELT_PALETTE: Array<{
  fill: string
  textColor: string
  stroke?: string
}> = [
  { fill: COLORS.primaryBlue, textColor: COLORS.paper },
  { fill: COLORS.yellow, textColor: COLORS.ink },
  { fill: COLORS.down, textColor: COLORS.paper },
  { fill: COLORS.paper, textColor: COLORS.ink, stroke: COLORS.ink },
]

export function getGearsWord(txPerDayRaw: number | null): string {
  if (txPerDayRaw === null) return 'keeps its secrets.'
  if (txPerDayRaw >= 20) return 'never sleeps.'
  if (txPerDayRaw >= 5) return 'keeps busy.'
  if (txPerDayRaw >= 0.5) return 'takes its time.'
  return 'mostly naps.'
}

function formatUtcToLocalHour(utcHour: number): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    const ref = new Date(Date.UTC(2025, 0, 15, utcHour, 0, 0))
    const parts = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hour12: false,
      timeZone: tz,
    }).formatToParts(ref)
    const hr = parts.find((p) => p.type === 'hour')?.value
    return hr ? `${hr.padStart(2, '0')}:00 your time` : `${String(utcHour).padStart(2, '0')}:00 local`
  } catch {
    return `${String(utcHour).padStart(2, '0')}:00 local`
  }
}

export function mapGearsData(story: StoryJSON): GearsMapping {
  const { activity } = story
  const tx30dRaw = activity.tx30d.raw
  const isStatic = tx30dRaw === 0
  const swapsUnavailable =
    activity.source === 'unavailable' ||
    (activity.swappedTokens30d.length === 0 && !isStatic)

  const variant: GearsVariant = isStatic
    ? 'inactive'
    : swapsUnavailable
      ? 'no_swaps'
      : 'normal'

  const gearsWord = isStatic ? 'mostly naps.' : getGearsWord(activity.txPerDay.raw)
  const headlineText = `So your wallet ${gearsWord}`

  const txPerDayVal = Math.max(activity.txPerDay.raw ?? 0.5, 0.1)
  const logNorm = clamp01(
    (Math.log10(Math.min(200, txPerDayVal)) - Math.log10(0.1)) /
      (Math.log10(200) - Math.log10(0.1)),
  )
  const omegaA = isStatic ? 0 : 0.15 + (2.4 - 0.15) * logNorm
  const beltSpeedPx = isStatic
    ? 0
    : Math.max(40, Math.min(260, 80 * omegaA))

  const startPhaseA = ((story.seed % 628) / 100) * 0.4

  const beltItems: BeltTokenItem[] = activity.swappedTokens30d
    .slice(0, 20)
    .map((tok, i) => {
      const idx = hashSeed(tok.mint || tok.symbol, story.seed + i) % BELT_PALETTE.length
      const palette = BELT_PALETTE[idx]
      const cleanSymbol = tok.symbol.slice(0, 6) || 'TOK'
      return {
        mint: tok.mint,
        symbol: cleanSymbol,
        fill: palette.fill,
        textColor: palette.textColor,
        stroke: palette.stroke,
      }
    })

  // Pad swapped items smoothly up to 20 slots by repeating if at least 1 exists
  if (beltItems.length > 0 && beltItems.length < 20) {
    const base = [...beltItems]
    let k = 0
    while (beltItems.length < 20) {
      beltItems.push(base[k % base.length])
      k += 1
    }
  }

  const hist = activity.hourHistogramUtc.length === 24
    ? activity.hourHistogramUtc
    : Array.from({ length: 24 }, () => 0)
  const maxBin = Math.max(...hist, 0)
  const histogramNorm = hist.map((v) => (maxBin > 0 ? v / maxBin : 0))

  const busiestHour =
    maxBin > 0 && activity.busiestHourUtc !== null
      ? activity.busiestHourUtc
      : maxBin > 0
        ? hist.indexOf(maxBin)
        : null

  const busiestUtcLabel =
    busiestHour !== null
      ? `Busiest: ${String(busiestHour).padStart(2, '0')}:00 UTC`
      : 'Hourly activity unavailable'
  const busiestLocalLabel =
    busiestHour !== null ? `(${formatUtcToLocalHour(busiestHour)})` : ''

  // Build stats strip dropping any unavailable clause
  const clauses: string[] = []
  if (tx30dRaw !== null) {
    clauses.push(`${formatCount(tx30dRaw)} transactions in 30 days`)
  }
  if (activity.txPerDay.raw !== null) {
    clauses.push(
      `${activity.txPerDay.display}${activity.txPerDayIsLowerBound ? '+' : ''}/day`,
    )
  }
  if (activity.failedTxPct.raw !== null) {
    clauses.push(`${activity.failedTxPct.display} failed`)
  }
  if (activity.topDex) {
    clauses.push(`top DEX: ${activity.topDex}`)
  }
  const statsStripText =
    clauses.length > 0
      ? clauses.join(' \u00B7 ')
      : 'Activity history unavailable for this wallet.'

  return {
    variant,
    isStatic,
    swapsUnavailable,
    gearsWord,
    headlineText,
    statsStripText,
    omegaA,
    beltSpeedPx,
    startPhaseA,
    beltItems,
    histogramNorm,
    busiestUtcHour: busiestHour,
    busiestUtcLabel,
    busiestLocalLabel,
    debugText: `gears tx30d=${activity.tx30d.display} wA=${omegaA.toFixed(2)}r/s belt=${beltSpeedPx.toFixed(0)}px/s`,
  }
}
