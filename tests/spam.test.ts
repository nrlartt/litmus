import { describe, expect, it } from 'vitest'
import { USDC_MINT } from '@/src/config/mints'
import { filterHoldings } from '@/src/story/spam'
import type { Holding } from '@/src/story/types'

function makeHolding(overrides: Partial<Holding> & { mint: string; symbol: string }): Holding {
  return {
    isNative: false,
    name: overrides.name ?? overrides.symbol,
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
    ...overrides,
  }
}

describe('spam and dust filter (§8.3)', () => {
  it('hides 3 fake MONERO clones and keeps the single liquid MONERO', () => {
    const res = filterHoldings([
      makeHolding({ mint: 'MintRealMonero111111111111111111111111111111', symbol: 'MONERO', liquidityUsd: 200_000, coingeckoId: 'monero-wrapped' }),
      makeHolding({ mint: 'MintClone11111111111111111111111111111111111', symbol: 'MONERO', liquidityUsd: 50 }),
      makeHolding({ mint: 'MintClone22222222222222222222222222222222222', symbol: 'monero', liquidityUsd: 10 }),
      makeHolding({ mint: 'MintClone33333333333333333333333333333333333', symbol: 'MONERO!', liquidityUsd: 0 }),
    ])
    expect(res.kept).toHaveLength(1)
    expect(res.kept[0].mint).toBe('MintRealMonero111111111111111111111111111111')
    expect(res.spamHidden).toBe(3)
    expect(res.dustCount).toBe(0)
  })

  it('hides fake USDC with non-canonical mint while keeping real USDC', () => {
    const res = filterHoldings([
      makeHolding({ mint: USDC_MINT, symbol: 'USDC', liquidityUsd: 50_000_000, coingeckoId: 'usd-coin' }),
      makeHolding({ mint: 'FakeUsdcMint11111111111111111111111111111111', symbol: 'USDC', liquidityUsd: 120_000 }),
    ])
    expect(res.kept).toHaveLength(1)
    expect(res.kept[0].mint).toBe(USDC_MINT)
    expect(res.spamHidden).toBe(1)
  })

  it('hides promo/URL spam tokens like visit-claim.xyz', () => {
    const res = filterHoldings([
      makeHolding({ mint: 'PromoMint1111111111111111111111111111111111', symbol: 'CLAIM', name: 'visit-claim.xyz Airdrop $500' }),
    ])
    expect(res.kept).toHaveLength(0)
    expect(res.spamHidden).toBe(1)
  })

  it('keeps two real tokens sharing a symbol when both have >= $50k liquidity', () => {
    const res = filterHoldings([
      makeHolding({ mint: 'RealA111111111111111111111111111111111111111', symbol: 'PEPE', liquidityUsd: 120_000 }),
      makeHolding({ mint: 'RealB222222222222222222222222222222222222222', symbol: 'PEPE', liquidityUsd: 75_000 }),
    ])
    expect(res.kept).toHaveLength(2)
    expect(res.spamHidden).toBe(0)
  })

  it('hides homoglyph impersonators and counts dust separately from spam', () => {
    const res = filterHoldings([
      makeHolding({ mint: 'HomoMint111111111111111111111111111111111111', symbol: 'S\u041EL', name: 'S\u041El\u0430n\u0430' }),
      makeHolding({ mint: 'DustMint111111111111111111111111111111111111', symbol: 'DUST', valueUsd: 0.004, liquidityUsd: 5000 }),
    ])
    expect(res.kept).toHaveLength(0)
    expect(res.spamHidden).toBe(1)
    expect(res.dustCount).toBe(1)
  })

  it('masks NSFW token symbol and name without hiding it', () => {
    const res = filterHoldings([
      makeHolding({
        mint: 'NsfwMint111111111111111111111111111111111111',
        symbol: 'BAD',
        name: 'Explicit Token',
        info: {
          gtScore: 45,
          gtVerified: false,
          mintAuthority: false,
          freezeAuthority: false,
          honeypot: 'no',
          nsfw: true,
          holders: 100,
          top10Pct: 20,
          categories: [],
        },
      }),
    ])
    expect(res.kept).toHaveLength(1)
    expect(res.kept[0].symbol).toBe('NSFW token')
    expect(res.kept[0].name).toBe('NSFW token')
  })
})
