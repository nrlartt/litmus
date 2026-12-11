import { describe, expect, it } from 'vitest'
import {
  buildWireNarrative,
  computePoolQuickIntegrity,
  computeTokenDossier,
  computeWalletRiskReport,
  constantProductImpactPct,
} from '@/src/lib/forensics/scoring'
import type { RawDossierInput } from '@/src/lib/forensics/types'

function baseDossier(overrides?: Partial<RawDossierInput>): RawDossierInput {
  const now = Date.UTC(2026, 11, 10, 0, 0, 0)
  const dayMs = 86_400_000
  const dailyOhlcv = Array.from({ length: 10 }, (_, i) => ({
    ts: now - (9 - i) * dayMs,
    close: 1.0 + i * 0.02,
    volumeUsd: 500_000 + i * 10_000,
  }))
  const holdersSeries = Array.from({ length: 10 }, (_, i) => ({
    ts: now - (9 - i) * dayMs,
    holders: 10_000 + i * 120,
  }))

  return {
    asOf: '2026-12-10T12:00:00Z',
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    symbol: 'JUP',
    name: 'Jupiter',
    imageUrl: null,
    coingeckoCoinId: 'jupiter-exchange-solana',
    priceUsd: 1.18,
    priceChange24h: 4.5,
    marketCapUsd: 1_500_000_000,
    fdvUsd: 2_200_000_000,
    holderCount: 11_080,
    distribution: {
      top10Pct: 38,
      pct11to20: 9,
      pct21to40: 11,
      restPct: 42,
    },
    devHoldingPct: 0.4,
    gtScore: 89.6,
    gtDetails: { pool: 86, transaction: 100, creation: 100, info: 100, holders: 87 },
    links: { website: 'https://jup.ag', twitter: 'JupiterExchange' },
    dailyOhlcv,
    hourlyOhlcv: [],
    holdersSeries,
    trades: Array.from({ length: 60 }, (_, i) => ({
      txHash: `tx_${i}`,
      timestamp: '2026-12-10T11:59:00Z',
      kind: i % 3 === 0 ? 'sell' : 'buy',
      volumeUsd: i % 10 === 0 ? 32_000 : i % 4 === 0 ? 4_000 : 180,
      dex: i % 2 === 0 ? 'meteora' : 'orca',
      wallet: `wallet_${i}`,
      isAnomalous: false,
    })),
    topHolders: [
      { rank: 1, address: 'holder1', label: 'Vault', percentage: 12.5, valueUsd: 15_000_000 },
    ],
    pools: [
      {
        address: 'pool1',
        name: 'JUP / SOL',
        dexId: 'meteora',
        reserveUsd: 2_400_000,
        volume24h: 1_800_000,
        buys24h: 3_200,
        sells24h: 2_900,
        uniqueTraders24h: 2_600,
        priceUsd: 1.18,
        priceChange24h: 4.5,
        fdvUsd: 2_200_000_000,
        marketCapUsd: 1_500_000_000,
      },
      {
        address: 'pool2',
        name: 'JUP / USDC',
        dexId: 'orca',
        reserveUsd: 1_200_000,
        volume24h: 1_100_000,
        buys24h: 2_100,
        sells24h: 1_900,
        uniqueTraders24h: 1_800,
        priceUsd: 1.18,
        priceChange24h: 4.2,
        fdvUsd: 2_200_000_000,
        marketCapUsd: 1_500_000_000,
      },
    ],
    onChain: {
      verified: true,
      slot: 479_798_516,
      program: 'SPL Token',
      decimals: 6,
      supplyUi: 6_861_485_334,
      mintAuthority: null,
      freezeAuthority: null,
    },
    ...overrides,
  }
}

describe('forensics/scoring', () => {
  it('separates organic pools from mirage wash-churned pools', () => {
    const organic = computePoolQuickIntegrity({
      mint: 'mint1',
      poolAddress: 'pool1',
      name: 'SOL / USDC',
      symbol: 'SOL',
      imageUrl: null,
      dexId: 'orca',
      category: 'volume',
      priceUsd: 60,
      priceChange24h: 2.1,
      volume24h: 12_000_000,
      reserveUsd: 14_000_000,
      fdvUsd: 800_000_000,
      marketCapUsd: 800_000_000,
      buys24h: 8_000,
      sells24h: 7_500,
      buyers24h: 4_100,
      sellers24h: 4_200,
      uniqueTraders24h: 7_400,
      poolCreatedAt: '2026-01-01T00:00:00Z',
    })

    const wash = computePoolQuickIntegrity({
      mint: 'mint2',
      poolAddress: 'pool2',
      name: 'BOT / SOL',
      symbol: 'BOT',
      imageUrl: null,
      dexId: 'raydium',
      category: 'trending',
      priceUsd: 0.01,
      priceChange24h: 145,
      volume24h: 8_000_000,
      reserveUsd: 90_000,
      fdvUsd: 10_000_000,
      marketCapUsd: null,
      buys24h: 24_000,
      sells24h: 23_500,
      buyers24h: 500,
      sellers24h: 490,
      uniqueTraders24h: 850,
      poolCreatedAt: '2026-12-09T00:00:00Z',
    })

    expect(organic.regime).toBe('ORGANIC_CONVICTION')
    expect(organic.quickScore).toBeGreaterThanOrEqual(75)
    expect(wash.regime).toBe('MIRAGE_WASH_RISK')
    expect(wash.quickScore).toBeLessThan(40)
    expect(wash.txsPerTrader).toBeGreaterThan(22)
  })

  it('handles young tokens (<4 daily candles) without NaN and switches to intraday_48h', () => {
    const young = computeTokenDossier(
      baseDossier({
        dailyOhlcv: [{ ts: Date.UTC(2026, 11, 10), close: 0.05, volumeUsd: 100_000 }],
        hourlyOhlcv: [
          { ts: Date.UTC(2026, 11, 10, 10), close: 0.04, volumeUsd: 20_000 },
          { ts: Date.UTC(2026, 11, 10, 11), close: 0.05, volumeUsd: 35_000 },
        ],
        holdersSeries: [],
        pools: [
          {
            address: 'p1',
            name: 'NEW / SOL',
            dexId: 'pumpswap',
            reserveUsd: 60_000,
            volume24h: 2_100_000,
            buys24h: 3_000,
            sells24h: 2_800,
            uniqueTraders24h: 1_900,
            priceUsd: 0.05,
            priceChange24h: 40,
            fdvUsd: 500_000,
            marketCapUsd: 500_000,
          },
        ],
      }),
    )

    expect(young.divergence.mode).toBe('intraday_48h')
    expect(young.divergence.holderChangePct).toBeNull()
    expect(Number.isFinite(young.integrityScore)).toBe(true)
    expect(young.regime).toBe('THIN_BOOK_PUMP')
    expect(young.memoPayload).toMatch(/^LITMUS\|v1\|/)
  })

  it('detects stealth accumulation when holders rise during a price drawdown', () => {
    const now = Date.UTC(2026, 11, 10, 0, 0, 0)
    const dayMs = 86_400_000
    const dossier = computeTokenDossier(
      baseDossier({
        priceChange24h: -8,
        dailyOhlcv: Array.from({ length: 10 }, (_, i) => ({
          ts: now - (9 - i) * dayMs,
          close: 2.0 - i * 0.04,
          volumeUsd: 300_000,
        })),
        holdersSeries: Array.from({ length: 10 }, (_, i) => ({
          ts: now - (9 - i) * dayMs,
          holders: 10_000 + i * 250,
        })),
      }),
    )

    expect(dossier.divergence.label).toBe('Stealth Base')
    expect(dossier.regime).toBe('STEALTH_ACCUMULATION')
    expect(dossier.divergence.holderChangePct).toBeGreaterThan(15)
    expect(dossier.divergence.priceChangePct).toBeLessThan(-10)
  })

  it('computes constant-product exit impact monotonically across trade sizes', () => {
    const s10 = constantProductImpactPct(10_000, 1_000_000)
    const s50 = constantProductImpactPct(50_000, 1_000_000)
    const s250 = constantProductImpactPct(250_000, 1_000_000)
    expect(s10).toBeGreaterThan(0)
    expect(s50).toBeGreaterThan(s10)
    expect(s250).toBeGreaterThan(s50)
    expect(s250).toBeLessThan(100)
  })

  it('produces deterministic memo payload and snapshot hash', () => {
    const a = computeTokenDossier(baseDossier())
    const b = computeTokenDossier(baseDossier())
    expect(a.snapshotHash).toHaveLength(12)
    expect(a.snapshotHash).toBe(b.snapshotHash)
    expect(a.memoPayload).toBe(b.memoPayload)
    expect(a.liquidity.hhi).toBeCloseTo(0.5556, 2)
  })

  it('builds coherent market wire summary narrative from live pools', () => {
    const p1 = computePoolQuickIntegrity({
      mint: 'm1',
      poolAddress: 'p1',
      name: 'A / SOL',
      symbol: 'AAA',
      imageUrl: null,
      dexId: 'orca',
      category: 'volume',
      priceUsd: 1,
      priceChange24h: 3,
      volume24h: 10_000_000,
      reserveUsd: 8_000_000,
      fdvUsd: 100_000_000,
      marketCapUsd: 100_000_000,
      buys24h: 5_000,
      sells24h: 5_000,
      buyers24h: 3_000,
      sellers24h: 3_100,
      uniqueTraders24h: 5_000,
      poolCreatedAt: null,
    })
    const summary = buildWireNarrative([p1], [], null)
    expect(summary.totalAuditedVolume24h).toBe(10_000_000)
    expect(summary.organicCount).toBe(1)
    expect(summary.organicVolumeUsd).toBe(10_000_000)
    expect(summary.headline.length).toBeGreaterThan(20)
  })

  it('computes wallet wash-risk exposure and weighted exit slippage accurately', () => {
    const miragePool = computePoolQuickIntegrity({
      mint: 'mirageMint',
      poolAddress: 'pM',
      name: 'WASH / SOL',
      symbol: 'WASH',
      imageUrl: null,
      dexId: 'pumpswap',
      category: 'trending',
      priceUsd: 0.01,
      priceChange24h: 88,
      volume24h: 5_000_000,
      reserveUsd: 20_000,
      fdvUsd: 2_000_000,
      marketCapUsd: null,
      buys24h: 15_000,
      sells24h: 14_000,
      buyers24h: 300,
      sellers24h: 290,
      uniqueTraders24h: 500,
      poolCreatedAt: null,
    })

    const report = computeWalletRiskReport({
      address: 'vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg',
      asOf: '2026-12-10T12:00:00Z',
      reportedTotalUsd: 10_000,
      holdingsCount: 2,
      items: [
        {
          mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
          symbol: 'USDC',
          name: 'USD Coin',
          balance: 6000,
          priceUsd: 1,
          valueUsd: 6000,
          priceChange24h: 0,
          totalReserveUsd: 250_000_000,
          isNativeOrStable: true,
        },
        {
          mint: 'mirageMint',
          symbol: 'WASH',
          name: 'Wash Token',
          balance: 400_000,
          priceUsd: 0.01,
          valueUsd: 4000,
          priceChange24h: 88,
          totalReserveUsd: 20_000,
          isNativeOrStable: false,
          poolSignal: miragePool,
        },
      ],
    })

    expect(report.coreValueUsd).toBe(6000)
    expect(report.mirageValueUsd).toBe(4000)
    expect(report.mirageExposurePct).toBeCloseTo(40, 1)
    expect(report.portfolioScore).toBeLessThan(80)
    expect(report.holdings[1].exitSlippagePct).toBeGreaterThan(20)
  })

  it('calibrates core settlement assets (wSOL & regulated USDC) cleanly without sparing wash farms', () => {
    const balancedTrades = Array.from({ length: 120 }, (_, i) => ({
      txHash: `soltx-${i}`,
      timestamp: `2026-12-10T11:${String(i % 60).padStart(2, '0')}:00Z`,
      kind: (i % 2 === 0 ? 'buy' : 'sell') as 'buy' | 'sell',
      volumeUsd: 300 + (i % 7) * 90,
      dex: 'orca',
      wallet: `solWallet-${i % 90}`,
      isAnomalous: false,
    }))

    const wsol = computeTokenDossier(
      baseDossier({
        mint: 'So11111111111111111111111111111111111111112',
        symbol: 'SOL',
        name: 'Wrapped SOL',
        holderCount: 4_400_000,
        distribution: { top10Pct: 68, pct11to20: 10, pct21to40: 8, restPct: 14 },
        gtScore: 90,
        dailyOhlcv: [
          { ts: Date.UTC(2026, 11, 1), close: 56, volumeUsd: 100_000_000 },
          { ts: Date.UTC(2026, 11, 10), close: 58, volumeUsd: 110_000_000 },
        ],
        holdersSeries: [
          { ts: Date.UTC(2026, 11, 1), holders: 4_900_000 },
          { ts: Date.UTC(2026, 11, 10), holders: 4_400_000 }, // ephemeral wSOL unwrap dip
        ],
        trades: balancedTrades,
        pools: [
          {
            address: 'solUsdc',
            name: 'SOL / USDC',
            dexId: 'orca',
            reserveUsd: 14_200_000,
            volume24h: 64_000_000,
            buys24h: 95_000,
            sells24h: 93_000,
            uniqueTraders24h: 19_500,
            priceUsd: 58,
            priceChange24h: -3.2,
            fdvUsd: 815_000_000,
            marketCapUsd: 814_000_000,
          },
          {
            address: 'solUsdt',
            name: 'SOL / USDT',
            dexId: 'raydium-clmm',
            reserveUsd: 19_100_000,
            volume24h: 32_000_000,
            buys24h: 42_000,
            sells24h: 40_000,
            uniqueTraders24h: 9_000,
            priceUsd: 58,
            priceChange24h: -3.1,
            fdvUsd: 815_000_000,
            marketCapUsd: 814_000_000,
          },
        ],
      }),
    )

    const usdc = computeTokenDossier(
      baseDossier({
        mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
        symbol: 'USDC',
        name: 'USD Coin',
        holderCount: 4_200_000,
        distribution: { top10Pct: 24, pct11to20: 9, pct21to40: 11, restPct: 56 },
        gtScore: 95,
        trades: balancedTrades,
        onChain: {
          verified: true,
          slot: 480_000_000,
          program: 'SPL Token',
          decimals: 6,
          supplyUi: 8_500_000_000,
          mintAuthority: 'BJE5MMbqVY3jAF772L3xK91m7B63N4f',
          freezeAuthority: '7dGbd2QZcCKcTndnHcTL8q7SMVXAkp688NTQYwrRCrar',
        },
        pools: [
          {
            address: 'solUsdc',
            name: 'SOL / USDC',
            dexId: 'orca',
            reserveUsd: 14_200_000,
            volume24h: 64_000_000,
            buys24h: 95_000,
            sells24h: 93_000,
            uniqueTraders24h: 19_500,
            priceUsd: 1.0,
            priceChange24h: 0.01,
            fdvUsd: 8_500_000_000,
            marketCapUsd: 69_000_000_000,
          },
        ],
      }),
    )

    const scamWash = computeTokenDossier(
      baseDossier({
        mint: 'ScamMint1111111111111111111111111111111111',
        symbol: 'BOTSCAM',
        holderCount: 300,
        distribution: { top10Pct: 86, pct11to20: 6, pct21to40: 4, restPct: 4 },
        devHoldingPct: 22,
        gtScore: 28,
        onChain: {
          verified: true,
          slot: 480_000_000,
          program: 'SPL Token',
          decimals: 6,
          supplyUi: 1_000_000_000,
          mintAuthority: 'ScamDevAuthority11111111111111111111111',
          freezeAuthority: 'ScamFreezeAuthority11111111111111111111',
        },
        trades: Array.from({ length: 80 }, (_, i) => ({
          txHash: `scam-${i}`,
          timestamp: '2026-12-10T11:00:00Z',
          kind: i % 2 === 0 ? 'buy' : 'sell',
          volumeUsd: 600,
          dex: 'pumpswap',
          wallet: `bot-${i % 4}`,
          isAnomalous: true,
        })),
        pools: [
          {
            address: 'scamPool',
            name: 'BOTSCAM / SOL',
            dexId: 'pumpswap',
            reserveUsd: 45_000,
            volume24h: 18_000_000,
            buys24h: 25_000,
            sells24h: 25_000,
            uniqueTraders24h: 1_200,
            priceUsd: 0.01,
            priceChange24h: 320,
            fdvUsd: 10_000_000,
            marketCapUsd: 10_000_000,
          },
        ],
      }),
    )

    expect(wsol.integrityScore).toBeGreaterThanOrEqual(80)
    expect(wsol.regime).toBe('ORGANIC_CONVICTION')
    expect(usdc.integrityScore).toBeGreaterThanOrEqual(78)
    expect(usdc.regime).toBe('ORGANIC_CONVICTION')
    expect(scamWash.integrityScore).toBeLessThan(35)
    expect(scamWash.regime).toBe('MIRAGE_WASH_RISK')
  })
})
