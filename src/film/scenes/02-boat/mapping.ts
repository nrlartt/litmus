import type { StoryJSON } from '@/src/story/types'
import { clamp01, invLerp, lerp } from '../../utils/color'

export interface BoatMapping {
  variant: 'normal' | 'unavailable' | 'empty'
  symbol: string
  shareDisplay: string
  valueDisplay: string
  volDisplay: string
  change24hDisplay: string
  liquidityDisplay: string
  waveSeverity: number // 0..1 from 7d vol
  bobAmplitude: number // 0.03..0.32 m
  bobPeriod: number // 3.4..1.6 s
  rollDeg: number // 2..12 deg
  pitchDeg: number // 1..7 deg
  distortionScale: number // 1.5..6.0
  waterSpeed: number // 0.35..1.1
  sunElevDeg: number // 2..18 deg
  hasLongTail: boolean
  ladderRungs: number // 3..12 when long tail > 0
  seed: number
  debugText: string
}

export function mapBoatData(story: StoryJSON): BoatMapping {
  const a = story.anchor
  if (!a) {
    return {
      variant: 'empty',
      symbol: '',
      shareDisplay: '',
      valueDisplay: '',
      volDisplay: 'unavailable',
      change24hDisplay: 'unavailable',
      liquidityDisplay: 'unavailable',
      waveSeverity: 0.25,
      bobAmplitude: 0.08,
      bobPeriod: 2.8,
      rollDeg: 4,
      pitchDeg: 2,
      distortionScale: 2.6,
      waterSpeed: 0.55,
      sunElevDeg: 6,
      hasLongTail: story.longTail.count > 0,
      ladderRungs: Math.max(3, Math.min(12, story.longTail.count)),
      seed: story.seed || 1,
      debugText: 'boat: empty (no anchor) -> calm sunset sea',
    }
  }

  const volRaw = a.vol7dPct.raw
  const variant: BoatMapping['variant'] = volRaw === null ? 'unavailable' : 'normal'
  // Medium waves when volatility is unavailable (§10.2)
  const v = volRaw === null ? 0.35 : invLerp(0, 12, volRaw)

  const bobAmplitude = lerp(0.03, 0.32, v)
  const bobPeriod = lerp(3.4, 1.6, v)
  const rollDeg = lerp(2, 12, v)
  const pitchDeg = lerp(1, 7, v)
  const distortionScale = lerp(1.5, 6.0, v)
  const waterSpeed = lerp(0.35, 1.1, v)

  const ch24 = a.change24hPct.raw
  const sunElevDeg = ch24 === null ? 6 : lerp(2, 18, invLerp(-10, 10, ch24))

  const hasLongTail = story.longTail.count > 0
  const ladderRungs = Math.max(3, Math.min(12, story.longTail.count))

  return {
    variant,
    symbol: a.symbol,
    shareDisplay: a.sharePct.display,
    valueDisplay: a.valueUsd.display,
    volDisplay: a.vol7dPct.display,
    change24hDisplay: a.change24hPct.display,
    liquidityDisplay: a.liquidityUsd.display,
    waveSeverity: clamp01(v),
    bobAmplitude,
    bobPeriod,
    rollDeg,
    pitchDeg,
    distortionScale,
    waterSpeed,
    sunElevDeg,
    hasLongTail,
    ladderRungs,
    seed: story.seed || 1,
    debugText: `boat ${a.symbol} (${a.valueUsd.display}) | 7dVol=${a.vol7dPct.display} amp=${bobAmplitude.toFixed(2)}m | sun=${sunElevDeg.toFixed(1)}deg`,
  }
}
