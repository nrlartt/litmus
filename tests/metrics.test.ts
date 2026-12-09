import { describe, expect, it } from 'vitest'
import {
  ABYSS_LIQ,
  SHALLOWS_LIQ,
  SURFACE_LIQ,
} from '@/src/config/constants'
import {
  classifyTier,
  computeConcentration,
  computeCurve30d,
  computeVol7dPct,
  formatLongTailValuePct,
} from '@/src/story/metrics'
import type { Holding, TokenCard } from '@/src/story/types'

function holding(partial: Partial<Holding>): Holding {
  return {
    mint: 'Mint1111111111111111111111111111111111111111',
    isNative: false,
    symbol: 'TOK',
    name: 'Token',
    decimals: 6,
    amount: 100,
    priceUsd: 1,
    valueUsd: 100,
    change24hPct: 0,
    liquidityUsd: 10_000,
    coingeckoId: null,
    imageUrl: null,
    volume24hUsd: 1000,
    lastTradeAt: null,
    launchpadCompleted: true,
    ...partial,
  }
}

describe('metrics formulas (§8.4)', () => {
  it('computes 7d log-return sample stdev exactly on known close series', () => {
    const closes = [1, 1.1, 0.99, 1.05, 1.02, 1.08, 1.0, 1.04]
    const daily = closes.map((c, i) => ({ t: 1_700_000_000 + i * 86400, c, h: c, l: c, v: 100 }))
    const returns = closes.slice(1).map((c, idx) => Math.log(c / closes[idx]))
    const mean = returns.reduce((a, b) => a + b, 0) / returns.length
    const expected = Math.sqrt(returns.reduce((a, r) => a + (r - mean) ** 2, 0) / (returns.length - 1)) * 100

    const actual = computeVol7dPct(daily)
    expect(actual).not.toBeNull()
    expect(actual!).toBeCloseTo(expected, 8)
  })

  it('classifies tiers accurately at exact liquidity boundaries 1k / 250k / 5M', () => {
    const now = 1_760_000_000
    expect(classifyTier(holding({ liquidityUsd: SURFACE_LIQ }), false, now)).toBe('surface')
    expect(classifyTier(holding({ liquidityUsd: SURFACE_LIQ - 1 }), false, now)).toBe('shallows')
    expect(classifyTier(holding({ liquidityUsd: SHALLOWS_LIQ }), false, now)).toBe('shallows')
    expect(classifyTier(holding({ liquidityUsd: SHALLOWS_LIQ - 1 }), false, now)).toBe('deep')
    expect(classifyTier(holding({ liquidityUsd: ABYSS_LIQ }), false, now)).toBe('deep')
    expect(classifyTier(holding({ liquidityUsd: ABYSS_LIQ - 1 }), false, now)).toBe('abyss')
    expect(classifyTier(holding({ liquidityUsd: 500_000, launchpadCompleted: false }), false, now)).toBe('deep')
    expect(classifyTier(holding({ liquidityUsd: 500_000, lastTradeAt: now - 31 * 86400 }), false, now)).toBe('abyss')
  })

  it('back-fills 30d curve and appends a <30d history warning', () => {
    const now = 1_760_000_000
    const day0 = Math.floor(now / 86400) * 86400
    const h = holding({
      symbol: 'NEWB',
      amount: 10,
      priceUsd: 2,
      valueUsd: 20,
      daily: [
        { t: day0 - 4 * 86400, c: 1.5, h: 1.6, l: 1.4, v: 50 },
        { t: day0, c: 2, h: 2.1, l: 1.9, v: 80 },
      ],
    })
    const warnings: string[] = []
    const curve = computeCurve30d([h], 20, now, warnings)
    expect(curve.points).toHaveLength(30)
    expect(curve.points![0].usd).toBeCloseTo(15, 6) // back-filled 10 * 1.5
    expect(curve.points![29].usd).toBeCloseTo(20, 6) // current price 10 * 2.0
    expect(warnings).toContain('NEWB has < 30 days of history')
  })

  it('assigns HHI concentration labels accurately', () => {
    const card = (val: number): TokenCard => ({
      mint: `M${val}`,
      symbol: 'T',
      name: 'T',
      valueUsd: { raw: val, display: `$${val}` },
      sharePct: { raw: val, display: `${val}%` },
      liquidityUsd: { raw: 1000, display: '$1,000' },
      gtScore: { raw: 50, display: '50' },
      change24hPct: { raw: 0, display: '0.0%' },
      tier: 'surface',
      isStable: false,
      isNative: false,
      flags: [],
      imageUrl: null,
      lastTradeAt: null,
      lastTradeDisplay: 'unavailable',
      seed: 1,
    })

    expect(computeConcentration([card(90), card(10)], 100).label).toBe('all-in')
    expect(computeConcentration([card(50), card(40), card(10)], 100).label).toBe('concentrated')
    expect(
      computeConcentration(
        Array.from({ length: 12 }, () => card(10)),
        120,
      ).label,
    ).toBe('scattered')
    expect(computeConcentration([card(30), card(25), card(20), card(15), card(10)], 100).label).toBe(
      'balanced',
    )
  })

  it('formats long-tail value percentage with under 1% rule', () => {
    expect(formatLongTailValuePct(0, 0)).toBe('none')
    expect(formatLongTailValuePct(3, 0.04)).toBe('under 0.1%')
    expect(formatLongTailValuePct(5, 0.7)).toBe('under 1%')
    expect(formatLongTailValuePct(5, 4.64)).toBe('4.6%')
    expect(formatLongTailValuePct(5, 26.2)).toBe('26%')
  })
})
