import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { SOL_MINT } from '../src/config/mints'
import { buildStory } from '../src/story/buildStory'
import type { Holding, StoryJSON, WalletData } from '../src/story/types'

function loadFixture(name: 'whale' | 'degen' | 'empty'): WalletData {
  const p = path.join(process.cwd(), 'fixtures', `wallet-${name}.json`)
  return JSON.parse(readFileSync(p, 'utf8')) as WalletData
}

function collectDisplayStrings(obj: unknown, trail = ''): Array<{ path: string; val: string }> {
  const out: Array<{ path: string; val: string }> = []
  if (typeof obj === 'string') {
    out.push({ path: trail, val: obj })
    return out
  }
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => out.push(...collectDisplayStrings(v, `${trail}[${i}]`)))
    return out
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (k === 'imageUrl' || k === 'hash') continue
      out.push(...collectDisplayStrings(v, trail ? `${trail}.${k}` : k))
    }
  }
  return out
}

function assertInvariants(story: StoryJSON, input: WalletData) {
  // 1. No NaN / undefined / Infinity / $NaN in any serialized string
  const strings = collectDisplayStrings(story)
  for (const s of strings) {
    expect(s.val, `Bad string at ${s.path}`).not.toMatch(/\bNaN\b|\$NaN|undefined|\bInfinity\b/)
  }

  // 2. tierCounts sum equals tokenCount
  const tierSum =
    story.tierCounts.surface +
    story.tierCounts.shallows +
    story.tierCounts.deep +
    story.tierCounts.abyss
  expect(story.totals.tokenCount).toBe(tierSum)

  // 3. spam + dust + visible equals positive-amount holdings
  const positiveCount = input.holdings.filter(h => h.amount > 0).length
  expect(story.totals.spamHidden + story.totals.dustCount + story.totals.tokenCount).toBe(
    positiveCount,
  )

  // 4. Tier slices obey TIER_CAPS, and un-capped tier sums match totals.totalUsd within $0.01
  const caps = { surface: 12, shallows: 24, deep: 120, abyss: 120 } as const
  for (const t of ['surface', 'shallows', 'deep', 'abyss'] as const) {
    expect(story.tiers[t].length).toBe(Math.min(story.tierCounts[t], caps[t]))
  }
  const allRendered = [
    ...story.tiers.surface,
    ...story.tiers.shallows,
    ...story.tiers.deep,
    ...story.tiers.abyss,
  ]
  if (allRendered.length === story.totals.tokenCount && story.totals.totalUsd.raw !== null) {
    const sumUsd = allRendered.reduce((s, c) => s + (c.valueUsd.raw ?? 0), 0)
    expect(Math.abs(story.totals.totalUsd.raw - sumUsd)).toBeLessThanOrEqual(0.02)
  }

  // 5. Rings sum to 100 +/- 0.5 when positive total USD exists
  if (story.rings.length > 0 && (story.totals.totalUsd.raw ?? 0) > 0) {
    const ringSum = story.rings.reduce((s, r) => s + r.sharePct, 0)
    expect(ringSum).toBeGreaterThanOrEqual(99.5)
    expect(ringSum).toBeLessThanOrEqual(100.5)
  }

  // 6. Percent bounds [0, 100]
  if (story.longTail.countPct.raw !== null) {
    expect(story.longTail.countPct.raw).toBeGreaterThanOrEqual(0)
    expect(story.longTail.countPct.raw).toBeLessThanOrEqual(100)
  }
  if (story.curve30d.coveragePct.raw !== null) {
    expect(story.curve30d.coveragePct.raw).toBeGreaterThanOrEqual(0)
    expect(story.curve30d.coveragePct.raw).toBeLessThanOrEqual(100)
  }
  if (story.concentration.top1Pct.raw !== null) {
    expect(story.concentration.top1Pct.raw).toBeGreaterThanOrEqual(0)
    expect(story.concentration.top1Pct.raw).toBeLessThanOrEqual(100)
  }
  if (story.activity.failedTxPct.raw !== null) {
    expect(story.activity.failedTxPct.raw).toBeGreaterThanOrEqual(0)
    expect(story.activity.failedTxPct.raw).toBeLessThanOrEqual(100)
  }

  // 7. Counters match sources (§8.7)
  expect(story.counters.report.value).toBe(story.activity.signaturesScanned)
  expect(story.counters.tower.value).toBe(
    story.totals.totalUsd.raw !== null ? Math.round(story.totals.totalUsd.raw) : null,
  )
  expect(story.counters.boat.value).toBe(
    story.anchor && story.anchor.valueUsd.raw !== null ? Math.round(story.anchor.valueUsd.raw) : null,
  )
  expect(story.counters.surface.value).toBe(story.totals.tokenCount)
  expect(story.counters.deep.value).toBe(story.longTail.count)
  expect(story.counters.gauge.value).toBe(
    story.activity.walletAgeDays.raw !== null ? Math.round(story.activity.walletAgeDays.raw) : null,
  )
  expect(story.counters.gears.value).toBe(
    story.activity.tx30d.raw !== null ? Math.round(story.activity.tx30d.raw) : null,
  )
  expect(story.counters.swarm.value).toBe(
    story.activity.distinctSwapped30d.raw !== null
      ? Math.round(story.activity.distinctSwapped30d.raw)
      : null,
  )
  expect(story.counters.signature.value).toBe(
    story.totals.spamHidden + story.totals.dustCount + story.totals.tokenCount,
  )
}

function makeSyntheticBase(holdings: Holding[]): WalletData {
  return {
    address: 'FkaLnX17cXZGyeu3kZGdHCNdFMJJzBrPPYVvd18B3MZp',
    fetchedAt: 1796775000,
    network: 'solana',
    solPriceUsd: 200,
    holdings,
    nftCount: 0,
    truncated: false,
    activity: {
      signatures: [],
      firstActivityAt: null,
      firstActivityIsLowerBound: false,
      lastActivityAt: null,
      trades30d: null,
      swapSource: 'unavailable',
    },
    pnl: null,
    sources: {
      balances: 'cg_wallet',
      ohlcv: 'none',
      swaps: 'unavailable',
      plan: 'analyst',
    },
    warnings: [],
  }
}

describe('buildStory on recorded fixtures & synthetic edge cases', () => {
  it('verifies invariants and snapshots across whale, degen, and empty fixtures', () => {
    for (const name of ['whale', 'degen', 'empty'] as const) {
      const data = loadFixture(name)
      const s1 = buildStory(data, { now: data.fetchedAt })
      const s2 = buildStory(data, { now: data.fetchedAt })

      assertInvariants(s1, data)
      expect(s1.hash).toBe(s2.hash)
      expect(s1.signaturePattern.cells).toHaveLength(64)
      expect(s1.activity.hourHistogramUtc).toHaveLength(24)

      const mutatedData: WalletData = {
        ...data,
        holdings: data.holdings.map((h, i) =>
          i === 0 ? { ...h, amount: h.amount * 1.5, valueUsd: (h.valueUsd ?? 1) * 1.5 } : h,
        ),
      }
      const mutated = buildStory(mutatedData, { now: data.fetchedAt })
      expect(mutated.hash).not.toBe(s1.hash)
    }

    const whale = loadFixture('whale')
    const whaleStory = buildStory(whale, { now: whale.fetchedAt })
    expect(whaleStory.totals.tokenCount).toBeGreaterThan(100)
    expect(whaleStory.totals.spamHidden).toBeGreaterThan(50)
    expect(whaleStory.scenes.deep.variant).toBe('normal')

    const degen = loadFixture('degen')
    const degenStory = buildStory(degen, { now: degen.fetchedAt })
    expect(degenStory.longTail.countPct.raw!).toBeGreaterThan(80)
    expect(degenStory.scenes.swarm.variant).toBe('normal')

    const empty = loadFixture('empty')
    const emptyStory = buildStory(empty, { now: empty.fetchedAt })
    expect(emptyStory.totals.tokenCount).toBe(2)
    expect(emptyStory.scenes.deep.variant).toBe('empty')
    expect(emptyStory.scenes.deep.enabled).toBe(true)
  })

  it('handles 0 tokens + 2 RPC transactions cleanly', () => {
    const data = makeSyntheticBase([])
    data.activity.signatures = [
      { t: 1796774000, ok: true },
      { t: 1796774500, ok: true },
    ]
    data.activity.firstActivityAt = 1796774000
    data.activity.lastActivityAt = 1796774500
    const story = buildStory(data, { now: data.fetchedAt })

    assertInvariants(story, data)
    expect(story.totals.tokenCount).toBe(0)
    expect(story.totals.totalUsd.raw).toBe(0)
    expect(story.anchor).toBeNull()
    expect(story.scenes.tower.variant).toBe('empty')
    expect(story.scenes.deep.variant).toBe('empty')
    expect(story.verdict.line.length).toBeGreaterThan(0)
    expect(story.verdict.line.length).toBeLessThanOrEqual(64)
  })

  it('handles 500 tokens cleanly without overflow', () => {
    const holdings: Holding[] = Array.from({ length: 500 }, (_, i) => ({
      mint: i === 0 ? SOL_MINT : `Mint${String(i).padStart(40, '0')}`,
      isNative: i === 0,
      symbol: i === 0 ? 'SOL' : `T${i}`,
      name: `Token ${i}`,
      decimals: 6,
      amount: 100,
      priceUsd: i === 0 ? 100 : 1,
      valueUsd: i === 0 ? 10_000 : 100,
      change24hPct: (i % 10) - 5,
      liquidityUsd: i < 5 ? 5_000_000 : 500,
      coingeckoId: i === 0 ? 'solana' : null,
      imageUrl: null,
      volume24hUsd: 10_000,
      lastTradeAt: 1796774000,
      launchpadCompleted: true,
      info: {
        gtScore: 65,
        gtVerified: true,
        mintAuthority: false,
        freezeAuthority: false,
        honeypot: 'no',
        nsfw: false,
        holders: 1000,
        top10Pct: 20,
        categories: [],
      },
    }))

    const data = makeSyntheticBase(holdings)
    const story = buildStory(data, { now: data.fetchedAt })
    assertInvariants(story, data)
    expect(story.totals.tokenCount).toBe(500)
    expect(story.rings.length).toBeLessThanOrEqual(13)
  })

  it('handles missing OHLCV and missing activity gracefully with unavailable strings', () => {
    const data = makeSyntheticBase([
      {
        mint: SOL_MINT,
        isNative: true,
        symbol: 'SOL',
        name: 'Solana',
        decimals: 9,
        amount: 2,
        priceUsd: 200,
        valueUsd: 400,
        change24hPct: null,
        liquidityUsd: 1e9,
        coingeckoId: 'solana',
        imageUrl: null,
        volume24hUsd: 1e8,
        lastTradeAt: null,
        launchpadCompleted: null,
      },
    ])
    const story = buildStory(data, { now: data.fetchedAt })
    assertInvariants(story, data)
    expect(story.curve30d.points).toBeNull()
    expect(story.activity.tx30d.display).toBe('unavailable')
    expect(story.activity.distinctSwapped30d.display).toBe('unavailable')
    expect(story.scenes.boat.variant).toBe('unavailable')
    expect(story.scenes.gears.variant).toBe('unavailable')
    expect(story.scenes.swarm.variant).toBe('sparse')
  })
})
