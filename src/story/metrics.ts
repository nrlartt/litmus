import {
  ABYSS_LIQ,
  COLORS,
  SHALLOWS_LIQ,
  STALE_SECONDS,
  SURFACE_LIQ,
} from '@/src/config/constants'
import { isStablecoin, KNOWN_STABLE_SYMBOLS, SOL_MINT } from '@/src/config/mints'
import {
  formatChangePct,
  formatDate,
  formatPct,
  formatRelativeTime,
  formatUsd,
  makeNum,
} from './format'
import { createPrng, tokenSeed } from './seed'
import type { Activity, Holding, Num, StoryJSON, Tier, TokenCard, TokenFlag } from './types'

export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const invLerp = (a: number, b: number, x: number) =>
  b === a ? 0 : clamp((x - a) / (b - a), 0, 1)
export const logMap = (x: number, x0: number, x1: number, y0: number, y1: number) =>
  lerp(y0, y1, invLerp(Math.log10(Math.max(x, x0)), Math.log10(x0), Math.log10(x1)))
export const smooth = (t: number) => t * t * (3 - 2 * t)

export function classifyTier(h: Holding, isStable: boolean, nowSec: number): Tier {
  const L = h.liquidityUsd
  if (h.isNative || isStable || (L !== null && L >= SURFACE_LIQ)) {
    return 'surface'
  }
  if (
    (L !== null && L < ABYSS_LIQ) ||
    (h.lastTradeAt !== null && nowSec - h.lastTradeAt > STALE_SECONDS) ||
    h.priceUsd === null
  ) {
    return 'abyss'
  }
  if (L === null || L < SHALLOWS_LIQ || h.launchpadCompleted === false) {
    return 'deep'
  }
  return 'shallows'
}

export function buildTokenCard(
  h: Holding,
  totalUsd: number,
  address: string,
  nowSec: number,
): TokenCard {
  const stable = isStablecoin({
    mint: h.mint,
    symbol: h.symbol,
    coingeckoId: h.coingeckoId,
    priceUsd: h.priceUsd,
  })
  const tier = classifyTier(h, stable, nowSec)
  const shareRaw =
    totalUsd > 0 && h.valueUsd !== null ? (h.valueUsd / totalUsd) * 100 : h.valueUsd === 0 ? 0 : null

  const flags: TokenFlag[] = []
  if (h.info?.mintAuthority) flags.push('mint_authority')
  if (h.info?.freezeAuthority) flags.push('freeze_authority')
  if (h.info?.honeypot === 'yes') flags.push('honeypot')
  if (h.launchpadCompleted === false) flags.push('unfinished_curve')
  if (h.lastTradeAt !== null && nowSec - h.lastTradeAt > STALE_SECONDS) flags.push('stale_30d')
  if (h.info && h.info.gtVerified === false) flags.push('unverified')

  return {
    mint: h.mint,
    symbol: h.symbol,
    name: h.name,
    valueUsd: makeNum(h.valueUsd, formatUsd),
    sharePct: makeNum(shareRaw, formatPct),
    liquidityUsd: makeNum(h.liquidityUsd, formatUsd),
    gtScore: makeNum(h.info?.gtScore ?? null, v => Math.round(v).toString()),
    change24hPct: makeNum(h.change24hPct, formatChangePct),
    tier,
    isStable: stable,
    isNative: h.isNative,
    flags,
    imageUrl: h.imageUrl,
    lastTradeAt: h.lastTradeAt,
    lastTradeDisplay: formatRelativeTime(h.lastTradeAt, nowSec),
    seed: tokenSeed(address, h.mint),
  }
}

export function computeVol7dPct(daily: Holding['daily']): number | null {
  if (!daily || daily.length < 5) return null
  const recent = daily.slice(-8)
  const returns: number[] = []
  for (let i = 1; i < recent.length; i++) {
    const prev = recent[i - 1].c
    const cur = recent[i].c
    if (prev > 0 && cur > 0) {
      returns.push(Math.log(cur / prev))
    }
  }
  if (returns.length < 4) return null
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / (returns.length - 1)
  return Math.sqrt(variance) * 100
}

export function normalizeHourly(hourly: Holding['hourly']): number[] | null {
  if (!hourly || hourly.length === 0) return null
  const closes = hourly.slice(-24).map(p => p.c)
  const min = Math.min(...closes)
  const max = Math.max(...closes)
  if (max === min) return closes.map(() => 0.5)
  return closes.map(c => (c - min) / (max - min))
}

export function computeCurve30d(
  holdings: Holding[],
  totalUsd: number,
  nowSec: number,
  warnings: string[],
): StoryJSON['curve30d'] {
  const candidates = [...holdings]
    .filter(h => (h.valueUsd ?? 0) > 0 && h.daily && h.daily.length >= 2)
    .sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0))
    .slice(0, 8)

  if (candidates.length === 0) {
    return {
      points: null,
      coveragePct: makeNum(null, formatPct),
      min: makeNum(null, formatUsd),
      max: makeNum(null, formatUsd),
      note: null,
    }
  }

  const todayMidnight = Math.floor(nowSec / 86400) * 86400
  const days = Array.from({ length: 30 }, (_, d) => todayMidnight - (29 - d) * 86400)

  const filledSeries = candidates.map(h => {
    const dailySorted = [...(h.daily ?? [])].sort((a, b) => a.t - b.t)
    const firstClose = dailySorted[0].c
    if (dailySorted[0].t > days[0]) {
      warnings.push(`${h.symbol} has < 30 days of history`)
    }

    const byDay = new Map<number, number>()
    for (const bar of dailySorted) {
      const dayTs = Math.floor(bar.t / 86400) * 86400
      byDay.set(dayTs, bar.c)
    }

    const closes: number[] = []
    let lastKnown: number | null = null
    for (let i = 0; i < days.length; i++) {
      const ts = days[i]
      if (i === days.length - 1 && h.priceUsd !== null && h.priceUsd > 0) {
        closes.push(h.priceUsd)
        lastKnown = h.priceUsd
      } else if (byDay.has(ts)) {
        const c = byDay.get(ts)!
        closes.push(c)
        lastKnown = c
      } else if (lastKnown !== null) {
        closes.push(lastKnown)
      } else {
        closes.push(firstClose)
      }
    }
    return { holding: h, closes }
  })

  const coveredSum = candidates.reduce((acc, h) => acc + (h.valueUsd ?? 0), 0)
  const rest = Math.max(0, totalUsd - coveredSum)
  const points = days.map((t, idx) => {
    const kSum = filledSeries.reduce((acc, s) => acc + s.holding.amount * s.closes[idx], 0)
    return { t, usd: kSum + rest }
  })

  const values = points.map(p => p.usd)
  const minVal = Math.min(...values)
  const maxVal = Math.max(...values)
  const covPct = totalUsd > 0 ? clamp((coveredSum / totalUsd) * 100, 0, 100) : 0
  const note =
    covPct < 50 ? `History covers ${Math.round(covPct)}% of value` : null

  return {
    points,
    coveragePct: makeNum(covPct, formatPct),
    min: makeNum(minVal, formatUsd),
    max: makeNum(maxVal, formatUsd),
    note,
  }
}

export function formatLongTailValuePct(count: number, valuePct: number): string {
  if (count === 0) return 'none'
  if (valuePct < 0.1) return 'under 0.1%'
  if (valuePct < 1) return 'under 1%'
  if (valuePct < 10) return `${valuePct.toFixed(1)}%`
  return `${Math.round(valuePct)}%`
}

export function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export function computeConcentration(cards: TokenCard[], totalUsd: number): StoryJSON['concentration'] {
  if (totalUsd <= 0 || cards.length === 0) {
    return {
      top1Pct: makeNum(null, formatPct),
      top3Pct: makeNum(null, formatPct),
      hhi: makeNum(null, v => Math.round(v).toLocaleString('en-US')),
      label: 'scattered',
    }
  }
  const weights = cards.map(c => (c.valueUsd.raw ?? 0) / totalUsd).sort((a, b) => b - a)
  const top1 = weights[0] * 100
  const top3 = weights.slice(0, 3).reduce((a, b) => a + b, 0) * 100
  const hhi = weights.reduce((a, w) => a + w * w, 0) * 10_000

  const label =
    hhi >= 5000
      ? 'all-in'
      : hhi >= 2500
        ? 'concentrated'
        : hhi >= 1000
          ? 'balanced'
          : 'scattered'

  return {
    top1Pct: makeNum(top1, formatPct),
    top3Pct: makeNum(top3, formatPct),
    hhi: makeNum(hhi, v => Math.round(v).toLocaleString('en-US')),
    label,
  }
}

export function computeActivity(
  activity: Activity,
  holdings: Holding[],
  nowSec: number,
): StoryJSON['activity'] {
  const sigs = activity.signatures.filter(s => s.t !== null) as Array<{ t: number; ok: boolean }>
  const sigCount = activity.signatures.length
  const cutoff30d = nowSec - STALE_SECONDS

  if (sigCount === 0 && activity.swapSource === 'unavailable') {
    return {
      signaturesScanned: 0,
      signaturesIsLowerBound: false,
      firstActivityAt: null,
      firstActivityDisplay: 'unavailable',
      firstIsLowerBound: false,
      lastActivityAt: null,
      walletAgeDays: makeNum(null, v => `${Math.round(v)}`),
      tx30d: makeNum(null, v => Math.round(v).toLocaleString('en-US')),
      txPerDay: makeNum(null, v => v.toFixed(1)),
      txPerDayIsLowerBound: false,
      busiestHourUtc: null,
      hourHistogramUtc: new Array(24).fill(0),
      distinctSwapped30d: makeNum(null, v => Math.round(v).toString()),
      swappedTokens30d: [],
      swapVolume30dUsd: makeNum(null, formatUsd),
      topDex: null,
      failedTxPct: makeNum(null, formatPct),
      source: activity.swapSource,
    }
  }

  const firstAt = activity.firstActivityAt
  const lastAt = activity.lastActivityAt
  const ageDays = firstAt !== null ? Math.max(0, (nowSec - firstAt) / 86400) : null
  const tx30dCount = sigs.filter(s => s.t >= cutoff30d).length
  const activeSpanDays = firstAt !== null ? clamp((nowSec - firstAt) / 86400, 1, 30) : 30
  const txPerDayRaw = sigCount > 0 ? Math.round((tx30dCount / activeSpanDays) * 10) / 10 : null
  const txPerDayIsLowerBound =
    sigCount >= 5000 && sigs.length > 0 && sigs.every(s => s.t >= cutoff30d)

  const recent1k = activity.signatures.slice(0, 1000)
  const failedPctRaw =
    recent1k.length > 0 ? (recent1k.filter(s => !s.ok).length / recent1k.length) * 100 : null

  const hourHistogramUtc = new Array<number>(24).fill(0)
  const trades = activity.trades30d
  if (trades && trades.length >= 20) {
    for (const tr of trades) {
      const hr = new Date(tr.t * 1000).getUTCHours()
      hourHistogramUtc[hr]++
    }
  } else {
    for (const s of recent1k) {
      if (s.t === null) continue
      const hr = new Date(s.t * 1000).getUTCHours()
      hourHistogramUtc[hr]++
    }
  }

  let busiestHourUtc: number | null = null
  const totalHourHits = hourHistogramUtc.reduce((a, b) => a + b, 0)
  if (totalHourHits > 0) {
    let bestHr = 0
    for (let h = 1; h < 24; h++) {
      if (hourHistogramUtc[h] > hourHistogramUtc[bestHr]) bestHr = h
    }
    busiestHourUtc = bestHr
  }

  const holdingSymByMint = new Map<string, string>()
  const stableMintSet = new Set<string>()
  for (const h of holdings) {
    holdingSymByMint.set(h.mint, h.symbol)
    if (
      isStablecoin({
        mint: h.mint,
        symbol: h.symbol,
        coingeckoId: h.coingeckoId,
        priceUsd: h.priceUsd,
      })
    ) {
      stableMintSet.add(h.mint)
    }
  }

  let distinctSwapped30d: Num = makeNum(null, v => Math.round(v).toString())
  let swappedTokens30d: Array<{ mint: string; symbol: string; count: number }> = []
  let swapVolume30dUsd: Num = makeNum(null, formatUsd)
  let topDex: string | null = null

  if (trades !== null) {
    const counts = new Map<string, number>()
    const dexCounts = new Map<string, number>()
    let volSum = 0
    let hasVol = false

    for (const tr of trades) {
      if (tr.usd !== null && Number.isFinite(tr.usd)) {
        volSum += tr.usd
        hasVol = true
      }
      if (tr.dex) {
        dexCounts.set(tr.dex, (dexCounts.get(tr.dex) ?? 0) + 1)
      }
      for (const mint of [tr.from, tr.to]) {
        if (!mint || mint === SOL_MINT || stableMintSet.has(mint)) continue
        const sym = holdingSymByMint.get(mint)
        if (sym && KNOWN_STABLE_SYMBOLS.has(sym.toUpperCase())) continue
        counts.set(mint, (counts.get(mint) ?? 0) + 1)
      }
    }

    swappedTokens30d = Array.from(counts.entries())
      .map(([mint, count]) => ({
        mint,
        symbol:
          holdingSymByMint.get(mint) ?? `${mint.slice(0, 4)}\u2026${mint.slice(-4)}`,
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 60)

    distinctSwapped30d = makeNum(counts.size, v => Math.round(v).toLocaleString('en-US'))
    swapVolume30dUsd = makeNum(hasVol ? volSum : trades.length === 0 ? 0 : null, formatUsd)

    let bestDexCount = 0
    for (const [dex, cnt] of dexCounts) {
      if (cnt > bestDexCount) {
        bestDexCount = cnt
        topDex = dex
      }
    }
  }

  return {
    signaturesScanned: sigCount,
    signaturesIsLowerBound: activity.firstActivityIsLowerBound,
    firstActivityAt: firstAt,
    firstActivityDisplay: firstAt !== null ? formatDate(firstAt) : 'unavailable',
    firstIsLowerBound: activity.firstActivityIsLowerBound,
    lastActivityAt: lastAt,
    walletAgeDays: makeNum(ageDays, v => `${Math.round(v).toLocaleString('en-US')}`),
    tx30d: makeNum(sigCount > 0 ? tx30dCount : null, v =>
      Math.round(v).toLocaleString('en-US'),
    ),
    txPerDay: makeNum(txPerDayRaw, v => v.toFixed(1)),
    txPerDayIsLowerBound,
    busiestHourUtc,
    hourHistogramUtc,
    distinctSwapped30d,
    swappedTokens30d,
    swapVolume30dUsd,
    topDex,
    failedTxPct: makeNum(failedPctRaw, formatPct),
    source: activity.swapSource,
  }
}

export function buildRings(cards: TokenCard[], totalUsd: number): StoryJSON['rings'] {
  if (totalUsd <= 0 || cards.length === 0) return []
  const tierColor: Record<Tier, string> = {
    surface: COLORS.primaryBlue,
    shallows: COLORS.paper,
    deep: COLORS.yellow,
    abyss: COLORS.red,
  }
  const sorted = [...cards]
    .filter(c => (c.sharePct.raw ?? 0) > 0)
    .sort((a, b) => (b.sharePct.raw ?? 0) - (a.sharePct.raw ?? 0))

  const top12 = sorted.slice(0, 12)
  const rings: StoryJSON['rings'] = top12.map(c => ({
    mint: c.mint,
    symbol: c.symbol,
    sharePct: c.sharePct.raw ?? 0,
    tier: c.tier,
    color: tierColor[c.tier],
  }))

  const rest = sorted.slice(12)
  if (rest.length > 0) {
    const otherShare = rest.reduce((acc, c) => acc + (c.sharePct.raw ?? 0), 0)
    if (otherShare > 0.01) {
      rings.push({
        mint: 'other',
        symbol: 'Other',
        sharePct: otherShare,
        tier: 'deep',
        color: COLORS.clip,
      })
    }
  }
  return rings
}

export function buildSignaturePattern(
  seed: number,
  tokenCount: number,
): StoryJSON['signaturePattern'] {
  const palette = [COLORS.primaryBlue, COLORS.yellow, COLORS.red, COLORS.ink]
  const cols = 8
  const rows = 8
  const total = cols * rows
  const filledCount = clamp(tokenCount, 12, 56)
  const rng = createPrng(seed ^ 0x51a7b3c9)

  // Pick filled positions deterministically
  const indices = Array.from({ length: total }, (_, i) => i)
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = indices[i]
    indices[i] = indices[j]
    indices[j] = tmp
  }
  const filledSet = new Set(indices.slice(0, filledCount))

  // Each cell encodes glyph (0=empty, 1..5 glyphs) + rotation (0..3) + color index (0..3)
  // Packed as glyph * 16 + rot * 4 + colIdx
  const cells = new Array<number>(total).fill(0)
  for (let i = 0; i < total; i++) {
    if (!filledSet.has(i)) {
      cells[i] = 0
      continue
    }
    const glyph = 1 + Math.floor(rng() * 5) // 1..5
    const rot = Math.floor(rng() * 4)
    const colIdx = Math.floor(rng() * palette.length)
    cells[i] = glyph * 16 + rot * 4 + colIdx
  }

  return { cells, cols, rows, palette }
}
