import { describe, expect, it } from 'vitest'
import { computePoolQuickIntegrity } from '@/src/lib/forensics/scoring'
import type { PoolSignal } from '@/src/lib/forensics/types'
import {
  computeFlagBreakdown,
  detectCopycatTickers,
  sanitizeTokenSymbol,
} from '@/src/lib/forensics/wireSignals'

function makePool(overrides: Partial<Parameters<typeof computePoolQuickIntegrity>[0]>): PoolSignal {
  return computePoolQuickIntegrity({
    mint: 'MintA111111111111111111111111111111111111111',
    poolAddress: 'PoolA111111111111111111111111111111111111111',
    name: 'Test / SOL',
    symbol: 'TEST',
    imageUrl: null,
    dexId: 'raydium',
    category: 'volume',
    priceUsd: 1,
    priceChange24h: 4,
    volume24h: 250_000,
    reserveUsd: 120_000,
    fdvUsd: 1_000_000,
    marketCapUsd: 1_000_000,
    buys24h: 400,
    sells24h: 350,
    buyers24h: 180,
    sellers24h: 160,
    uniqueTraders24h: 280,
    poolCreatedAt: null,
    ...overrides,
  })
}

describe('wireSignals helpers', () => {
  it('sanitizes broken non-ASCII token symbols with clean fallback', () => {
    expect(sanitizeTokenSymbol('  ', 'DOGCOIN / SOL')).toBe('DOGCOIN')
    expect(sanitizeTokenSymbol('\uFFFD\u0007', 'ALPHA / USDC')).toBe('ALPHA')
    expect(sanitizeTokenSymbol('🚀🌕', 'MOON / SOL')).toBe('MOON')
    expect(sanitizeTokenSymbol('', '')).toBe('TOKEN')
    expect(sanitizeTokenSymbol('JUP', 'Jupiter')).toBe('JUP')
  })

  it('detects copycat tickers across distinct mints while excluding core tokens', () => {
    const pools: PoolSignal[] = [
      makePool({ mint: 'MintClone1', symbol: 'STRN', volume24h: 500_000 }),
      makePool({ mint: 'MintClone2', symbol: 'strn', volume24h: 1_200_000 }),
      makePool({ mint: 'MintClone3', symbol: 'STRN', volume24h: 100_000 }),
      makePool({ mint: 'MintSol1', symbol: 'SOL', volume24h: 9_000_000 }),
      makePool({ mint: 'MintSol2', symbol: 'SOL', volume24h: 2_000_000 }),
      makePool({ mint: 'MintUnique', symbol: 'UNIQ', volume24h: 800_000 }),
    ]

    const alerts = detectCopycatTickers(pools)
    expect(alerts).toHaveLength(1)
    expect(alerts[0]?.symbol).toBe('STRN')
    expect(alerts[0]?.mintCount).toBe(3)
    expect(alerts[0]?.topMint).toBe('MintClone2')
    expect(alerts[0]?.totalVolume24h).toBe(1_800_000)
  })

  it('computes sorted risk driver breakdown across deduplicated pools', () => {
    const pools: PoolSignal[] = [
      // High churn + extreme turnover + thin depth + clone
      makePool({
        mint: 'M1',
        symbol: 'FAKE',
        volume24h: 1_000_000,
        reserveUsd: 10_000,
        buys24h: 5000,
        sells24h: 5000,
        uniqueTraders24h: 200,
      }),
      // Duplicate mint should only be counted once, with higher volume entry kept
      makePool({
        mint: 'M1',
        symbol: 'FAKE',
        volume24h: 1_200_000,
        reserveUsd: 10_000,
        buys24h: 5000,
        sells24h: 5000,
        uniqueTraders24h: 200,
      }),
      // Clone only (clean depth & organic churn)
      makePool({
        mint: 'M2',
        symbol: 'FAKE',
        volume24h: 300_000,
        reserveUsd: 400_000,
        buys24h: 250,
        sells24h: 200,
        uniqueTraders24h: 300,
      }),
      // Clean unrelated token
      makePool({
        mint: 'M3',
        symbol: 'GOOD',
        volume24h: 200_000,
        reserveUsd: 500_000,
        buys24h: 150,
        sells24h: 120,
        uniqueTraders24h: 220,
      }),
    ]

    const copycats = detectCopycatTickers(pools)
    const breakdown = computeFlagBreakdown(pools, copycats)

    const byId = Object.fromEntries(breakdown.map(b => [b.id, b]))
    expect(byId.clone_ticker.count).toBe(2)
    expect(byId.clone_ticker.sharePct).toBeCloseTo((2 / 3) * 100, 1)
    expect(byId.high_churn.count).toBe(1)
    expect(byId.extreme_turnover.count).toBe(1)
    expect(byId.thin_liquidity.count).toBe(1)
    expect(breakdown[0]?.id).toBe('clone_ticker')
  })
})
