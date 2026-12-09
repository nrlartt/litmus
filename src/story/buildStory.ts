import { STORY_VERSION, TIER_CAPS } from '@/src/config/constants'
import {
  formatAddressShort,
  formatChangePct,
  formatDecimal,
  formatPct,
  formatUsd,
  makeNum,
} from './format'
import { computeStoryHash } from './hash'
import {
  buildRings,
  buildSignaturePattern,
  buildTokenCard,
  computeActivity,
  computeConcentration,
  computeCurve30d,
  computeMedian,
  computeVol7dPct,
  formatLongTailValuePct,
  normalizeHourly,
} from './metrics'
import { addressSeed } from './seed'
import { filterHoldings } from './spam'
import type { StoryJSON, Tier, TokenCard, WalletData } from './types'
import { generateVerdict } from './verdict'

export interface BuildStoryOpts {
  now: number // unix ms or unix seconds (auto-normalized: >1e12 treated as ms)
  locale?: string
  stale?: boolean
}

export function buildStory(data: WalletData, opts: BuildStoryOpts): StoryJSON {
  const nowSec = opts.now > 1e12 ? Math.floor(opts.now / 1000) : Math.floor(opts.now)
  const warnings = [...data.warnings]
  const missing: string[] = []

  // 1. Normalise positive-amount non-NFT holdings
  const nonZero = data.holdings.filter(h => h.amount > 0 && Number.isFinite(h.amount))

  // 2. Spam + dust filter
  const { kept, spamHidden, dustCount, hiddenTokens } = filterHoldings(nonZero)

  // Compute totalUsd strictly from kept holdings (§8.4.1)
  const totalUsdRaw = kept.reduce((acc, h) => acc + (h.valueUsd ?? 0), 0)
  const pricedCount = kept.filter(h => h.valueUsd !== null).length
  const tokenCount = kept.length

  // Native SOL balance
  const nativeHolding = kept.find(h => h.isNative)
  const solBalanceRaw = nativeHolding ? nativeHolding.amount : 0

  // Value-weighted 24h change (>=50% coverage required)
  let c24Weighted = 0
  let c24KnownVal = 0
  for (const h of kept) {
    if (h.valueUsd !== null && h.change24hPct !== null) {
      c24Weighted += h.valueUsd * h.change24hPct
      c24KnownVal += h.valueUsd
    }
  }
  const change24hRaw =
    totalUsdRaw > 0 && c24KnownVal >= totalUsdRaw * 0.5 ? c24Weighted / c24KnownVal : null

  // 3. Build TokenCards & classify into tiers
  const allCards = kept
    .map(h => buildTokenCard(h, totalUsdRaw, data.address, nowSec))
    .sort((a, b) => (b.valueUsd.raw ?? -1) - (a.valueUsd.raw ?? -1))

  const tiersFull: Record<Tier, TokenCard[]> = {
    surface: [],
    shallows: [],
    deep: [],
    abyss: [],
  }
  for (const card of allCards) {
    tiersFull[card.tier].push(card)
  }

  const tierCounts: Record<Tier, number> = {
    surface: tiersFull.surface.length,
    shallows: tiersFull.shallows.length,
    deep: tiersFull.deep.length,
    abyss: tiersFull.abyss.length,
  }

  const tiers: StoryJSON['tiers'] = {
    surface: tiersFull.surface.slice(0, TIER_CAPS.surface),
    shallows: tiersFull.shallows.slice(0, TIER_CAPS.shallows),
    deep: tiersFull.deep.slice(0, TIER_CAPS.deep),
    abyss: tiersFull.abyss.slice(0, TIER_CAPS.abyss),
  }

  // 4. Curve 30d & change30dPct
  const curve30d = computeCurve30d(kept, totalUsdRaw, nowSec, warnings)
  let change30dRaw: number | null = null
  if (curve30d.points && curve30d.points.length >= 2) {
    const firstUsd = curve30d.points[0].usd
    const lastUsd = curve30d.points[curve30d.points.length - 1].usd
    if (firstUsd > 0) {
      change30dRaw = ((lastUsd - firstUsd) / firstUsd) * 100
    }
  } else {
    missing.push('ohlcv_30d')
  }

  // 5. Anchor token (#boat)
  const anchorCard = allCards.length > 0 ? allCards[0] : null
  const anchorHolding = anchorCard ? kept.find(h => h.mint === anchorCard.mint) ?? null : null
  const vol7dRaw = anchorHolding ? computeVol7dPct(anchorHolding.daily) : null
  if (anchorHolding && vol7dRaw === null) missing.push('anchor_vol7d')
  const anchor: StoryJSON['anchor'] = anchorCard
    ? {
        ...anchorCard,
        vol7dPct: makeNum(vol7dRaw, formatPct),
        hourly: anchorHolding ? normalizeHourly(anchorHolding.hourly) : null,
      }
    : null

  // 6. Long Tail (deep ∪ abyss)
  const ltCards = [...tiersFull.deep, ...tiersFull.abyss]
  const ltCount = ltCards.length
  const ltCountPctRaw = tokenCount > 0 ? (ltCount / tokenCount) * 100 : 0
  const ltValueUsdRaw = ltCards.reduce((acc, c) => acc + (c.valueUsd.raw ?? 0), 0)
  const ltValuePctRaw = totalUsdRaw > 0 ? (ltValueUsdRaw / totalUsdRaw) * 100 : 0
  const under1kLiquidityCount = kept.filter(
    h => h.liquidityUsd !== null && h.liquidityUsd < 1000,
  ).length

  let oldestForgotten: TokenCard | null = null
  if (ltCards.length > 0) {
    oldestForgotten = [...ltCards].sort((a, b) => {
      if (a.lastTradeAt !== null && b.lastTradeAt !== null) return a.lastTradeAt - b.lastTradeAt
      if (a.lastTradeAt !== null) return -1
      if (b.lastTradeAt !== null) return 1
      const gDiff = (a.gtScore.raw ?? 999) - (b.gtScore.raw ?? 999)
      if (gDiff !== 0) return gDiff
      return (a.liquidityUsd.raw ?? Infinity) - (b.liquidityUsd.raw ?? Infinity)
    })[0]
  }

  const ltWithGt = ltCards.filter(c => c.gtScore.raw !== null)
  const healthiest =
    ltWithGt.length > 0
      ? [...ltWithGt].sort((a, b) => (b.gtScore.raw ?? -1) - (a.gtScore.raw ?? -1))[0]
      : null
  const deadest =
    ltWithGt.length > 0
      ? [...ltWithGt].sort((a, b) => {
          const gDiff = (a.gtScore.raw ?? 999) - (b.gtScore.raw ?? 999)
          if (gDiff !== 0) return gDiff
          return (a.liquidityUsd.raw ?? Infinity) - (b.liquidityUsd.raw ?? Infinity)
        })[0]
      : null

  const medianGtRaw = computeMedian(ltWithGt.map(c => c.gtScore.raw!))

  const longTail: StoryJSON['longTail'] = {
    count: ltCount,
    countPct: makeNum(ltCountPctRaw, formatPct),
    valueUsd: makeNum(ltValueUsdRaw, formatUsd),
    valuePct: makeNum(ltValuePctRaw, formatPct),
    valuePctDisplay: formatLongTailValuePct(ltCount, ltValuePctRaw),
    under1kLiquidityCount,
    oldestForgotten,
    healthiest,
    deadest,
    medianGtScore: makeNum(medianGtRaw, v => Math.round(v).toString()),
  }

  // 7. Concentration & Activity
  const concentration = computeConcentration(allCards, totalUsdRaw)
  const activity = computeActivity(data.activity, kept, nowSec)
  if (activity.source === 'unavailable') missing.push('swaps')
  if (activity.signaturesScanned === 0) missing.push('signatures')

  const rings = buildRings(allCards, totalUsdRaw)
  const seed = addressSeed(data.address)
  const signaturePattern = buildSignaturePattern(seed, tokenCount)

  const pnl: StoryJSON['pnl'] = data.pnl
    ? {
        realizedUsd: makeNum(data.pnl.realizedUsd, formatUsd),
        unrealizedUsd: makeNum(data.pnl.unrealizedUsd, formatUsd),
      }
    : null
  if (!pnl) missing.push('pnl')

  // 8. Counters (§8.7)
  const counters: StoryJSON['counters'] = {
    report: {
      value: activity.signaturesScanned,
      caption: activity.signaturesIsLowerBound ? 'signatures read+' : 'signatures read',
    },
    tower: {
      value: Math.round(totalUsdRaw),
      caption: 'USD in the tower',
    },
    boat: {
      value: anchor && anchor.valueUsd.raw !== null ? Math.round(anchor.valueUsd.raw) : null,
      caption: anchor ? `USD on the boat \u00B7 ${anchor.symbol}` : 'USD on the boat \u00B7 unavailable',
    },
    surface: {
      value: tokenCount,
      caption: 'tokens above and below',
    },
    deep: {
      value: ltCount,
      caption: 'tokens below the surface',
    },
    gauge: {
      value:
        activity.walletAgeDays.raw !== null ? Math.round(activity.walletAgeDays.raw) : null,
      caption:
        activity.walletAgeDays.raw !== null
          ? 'days since first transaction'
          : 'days since first transaction \u00B7 unavailable',
    },
    gears: {
      value: activity.tx30d.raw !== null ? Math.round(activity.tx30d.raw) : null,
      caption:
        activity.tx30d.raw !== null
          ? 'transactions in 30 days'
          : 'transactions in 30 days \u00B7 unavailable',
    },
    swarm: {
      value:
        activity.distinctSwapped30d.raw !== null
          ? Math.round(activity.distinctSwapped30d.raw)
          : null,
      caption:
        activity.distinctSwapped30d.raw !== null
          ? 'tokens swapped in 30 days'
          : 'tokens swapped in 30 days \u00B7 unavailable',
    },
    signature: {
      value: spamHidden + dustCount + tokenCount,
      caption: 'tokens judged',
    },
  }

  // 9. Scene variants (§8.7 + §11)
  const variantForCount = (n: number): 'normal' | 'sparse' | 'empty' =>
    n === 0 ? 'empty' : n <= 2 ? 'sparse' : 'normal'

  const scenes: StoryJSON['scenes'] = {
    report: { enabled: true, variant: 'normal' },
    tower: {
      enabled: true,
      variant:
        totalUsdRaw === 0
          ? 'empty'
          : curve30d.points === null
            ? 'unavailable'
            : 'normal',
    },
    boat: {
      enabled: true,
      variant:
        anchor === null
          ? 'empty'
          : anchor.vol7dPct.raw === null
            ? 'unavailable'
            : 'normal',
    },
    surface: { enabled: true, variant: variantForCount(tokenCount) },
    deep: { enabled: true, variant: variantForCount(ltCount) },
    gauge: { enabled: true, variant: ltCount === 0 ? 'empty' : 'normal' },
    gears: {
      enabled: true,
      variant:
        activity.signaturesScanned === 0
          ? 'unavailable'
          : (activity.tx30d.raw ?? 0) === 0
            ? 'empty'
            : 'normal',
    },
    swarm: {
      enabled: true,
      variant:
        tokenCount === 0
          ? 'empty'
          : tokenCount === 1
            ? 'sparse'
            : 'normal',
    },
    signature: { enabled: true, variant: tokenCount === 0 ? 'empty' : 'normal' },
  }

  const baseStory: Omit<StoryJSON, 'verdict' | 'hash'> = {
    version: STORY_VERSION as 1,
    address: data.address,
    addressShort: formatAddressShort(data.address),
    generatedAt: nowSec,
    dataAsOf: data.fetchedAt,
    seed,
    totals: {
      totalUsd: makeNum(totalUsdRaw, formatUsd),
      tokenCount,
      pricedCount,
      spamHidden,
      dustCount,
      nftCount: data.nftCount,
      solBalance: makeNum(solBalanceRaw, v => formatDecimal(v, v >= 10 ? 2 : 3)),
      solPriceUsd: makeNum(data.solPriceUsd, formatUsd),
      change24hPct: makeNum(change24hRaw, formatChangePct),
      change30dPct: makeNum(change30dRaw, formatChangePct),
    },
    curve30d,
    anchor,
    tiers,
    tierCounts,
    longTail,
    concentration,
    activity,
    rings,
    signaturePattern,
    pnl,
    counters,
    scenes,
    meta: {
      sources: data.sources,
      missing,
      warnings,
      hiddenTokens,
      stale: Boolean(opts.stale),
      truncated: data.truncated,
      plan: data.sources.plan,
    },
  }

  const verdict = generateVerdict(baseStory, allCards, nowSec)
  const storyNoHash: Omit<StoryJSON, 'hash'> = { ...baseStory, verdict }
  const hash = computeStoryHash(storyNoHash)

  return {
    ...storyNoHash,
    hash,
  }
}
