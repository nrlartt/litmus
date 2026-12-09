import { describe, expect, it } from 'vitest'
import { createPrng } from '@/src/story/seed'
import type { StoryJSON, TokenCard } from '@/src/story/types'
import { generateVerdict } from '@/src/story/verdict'

function stubStory(overrides?: Partial<Omit<StoryJSON, 'verdict' | 'hash'>>): Omit<StoryJSON, 'verdict' | 'hash'> {
  return {
    version: 1,
    address: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
    addressShort: '7xKX\u2026gAsU',
    generatedAt: 1_760_000_000,
    dataAsOf: 1_760_000_000,
    seed: 123456789,
    totals: {
      totalUsd: { raw: 5000, display: '$5,000' },
      tokenCount: 10,
      pricedCount: 10,
      spamHidden: 2,
      dustCount: 1,
      nftCount: 0,
      solBalance: { raw: 10, display: '10.0' },
      solPriceUsd: { raw: 60, display: '$60' },
      change24hPct: { raw: 2, display: '+2.0%' },
      change30dPct: { raw: 5, display: '+5.0%' },
    },
    curve30d: {
      points: null,
      coveragePct: { raw: 100, display: '100%' },
      min: { raw: 4000, display: '$4,000' },
      max: { raw: 5500, display: '$5,500' },
      note: null,
    },
    anchor: null,
    tiers: { surface: [], shallows: [], deep: [], abyss: [] },
    tierCounts: { surface: 2, shallows: 2, deep: 3, abyss: 3 },
    longTail: {
      count: 6,
      countPct: { raw: 60, display: '60%' },
      valueUsd: { raw: 30, display: '$30' },
      valuePct: { raw: 0.6, display: '0.6%' },
      valuePctDisplay: 'under 1%',
      under1kLiquidityCount: 2,
      oldestForgotten: null,
      healthiest: null,
      deadest: null,
      medianGtScore: { raw: 40, display: '40' },
    },
    concentration: {
      top1Pct: { raw: 50, display: '50%' },
      top3Pct: { raw: 80, display: '80%' },
      hhi: { raw: 3000, display: '3,000' },
      label: 'concentrated',
    },
    activity: {
      signaturesScanned: 100,
      signaturesIsLowerBound: false,
      firstActivityAt: 1_720_000_000,
      firstActivityDisplay: 'Jul 3, 2024',
      firstIsLowerBound: false,
      lastActivityAt: 1_759_990_000,
      walletAgeDays: { raw: 460, display: '460' },
      tx30d: { raw: 15, display: '15' },
      txPerDay: { raw: 0.5, display: '0.5' },
      txPerDayIsLowerBound: false,
      busiestHourUtc: 14,
      hourHistogramUtc: new Array(24).fill(1),
      distinctSwapped30d: { raw: 4, display: '4' },
      swappedTokens30d: [],
      swapVolume30dUsd: { raw: 1000, display: '$1,000' },
      topDex: 'raydium',
      failedTxPct: { raw: 1, display: '1.0%' },
      source: 'coingecko_trades',
    },
    rings: [],
    signaturePattern: { cells: [], cols: 8, rows: 8, palette: [] },
    pnl: null,
    counters: {
      report: { value: 100, caption: 'signatures read' },
      tower: { value: 5000, caption: 'USD in the tower' },
      boat: { value: 2000, caption: 'USD on the boat' },
      surface: { value: 10, caption: 'tokens above and below' },
      deep: { value: 6, caption: 'tokens below the surface' },
      gauge: { value: 460, caption: 'days since first transaction' },
      gears: { value: 15, caption: 'transactions in 30 days' },
      swarm: { value: 4, caption: 'tokens swapped in 30 days' },
      signature: { value: 13, caption: 'tokens judged' },
    },
    scenes: {
      report: { enabled: true, variant: 'normal' },
      tower: { enabled: true, variant: 'normal' },
      boat: { enabled: true, variant: 'normal' },
      surface: { enabled: true, variant: 'normal' },
      deep: { enabled: true, variant: 'normal' },
      gauge: { enabled: true, variant: 'normal' },
      gears: { enabled: true, variant: 'normal' },
      swarm: { enabled: true, variant: 'normal' },
      signature: { enabled: true, variant: 'normal' },
    },
    meta: {
      sources: { balances: 'cg_wallet', ohlcv: 'cg_token', swaps: 'coingecko_trades', plan: 'analyst' },
      missing: [],
      warnings: [],
      hiddenTokens: [],
      stale: false,
      truncated: false,
      plan: 'analyst',
    },
    ...overrides,
  }
}

describe('verdict generator (§8.6)', () => {
  it('respects priority order and keeps verdict <= 64 characters', () => {
    const sEmpty = stubStory({
      totals: { ...stubStory().totals, tokenCount: 0 },
      activity: { ...stubStory().activity, tx30d: { raw: 0, display: '0' } },
    })
    expect(generateVerdict(sEmpty, [], 1_760_000_000).id).toBe('R01')

    const sWhale = stubStory({
      totals: { ...stubStory().totals, totalUsd: { raw: 2_500_000, display: '$2.50M' } },
    })
    const vWhale = generateVerdict(sWhale, [], 1_760_000_000)
    expect(vWhale.id).toBe('R03')
    expect(vWhale.line.length).toBeLessThanOrEqual(64)
  })

  it('property test: 500 random StoryJSON variants never emit bad placeholders or >64 chars', () => {
    const rng = createPrng(987654321)
    for (let i = 0; i < 500; i++) {
      const total = Math.floor(rng() * 3_000_000)
      const count = Math.floor(rng() * 120)
      const ltPct = rng() * 100
      const ltValPct = rng() * 60
      const base = stubStory({
        seed: Math.floor(rng() * 1_000_000_000),
        totals: {
          ...stubStory().totals,
          totalUsd: { raw: total, display: `$${total}` },
          tokenCount: count,
          change30dPct: { raw: (rng() - 0.5) * 90, display: '+12.3%' },
        },
        longTail: {
          ...stubStory().longTail,
          count: Math.round((ltPct / 100) * count),
          countPct: { raw: ltPct, display: `${Math.round(ltPct)}%` },
          valuePct: { raw: ltValPct, display: `${Math.round(ltValPct)}%` },
          valuePctDisplay: ltValPct < 1 ? 'under 1%' : `${Math.round(ltValPct)}%`,
        },
        activity: {
          ...stubStory().activity,
          tx30d: { raw: Math.floor(rng() * 500), display: '42' },
          txPerDay: { raw: rng() * 80, display: '12.5' },
          busiestHourUtc: Math.floor(rng() * 24),
          distinctSwapped30d: { raw: Math.floor(rng() * 40), display: '10' },
          walletAgeDays: { raw: Math.floor(rng() * 800), display: '200' },
        },
      })
      const cards: TokenCard[] = []
      const verdict = generateVerdict(base, cards, 1_760_000_000)
      expect(verdict.line.length).toBeGreaterThan(0)
      expect(verdict.line.length).toBeLessThanOrEqual(64)
      expect(verdict.line).not.toMatch(/\{|\}|undefined|NaN|null/)
    }
  })
})
