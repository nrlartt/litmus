import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { clamp, fmtCompact, fmtPct, fmtRatio, fmtUsd } from './format'
import type {
  DivergenceLabel,
  DivergencePoint,
  LiquidityVenue,
  OrderflowCohort,
  PoolSignal,
  PoolSignalInput,
  PulseSummary,
  RawDossierInput,
  RegimeId,
  SlippageTier,
  TokenDossier,
  TreasurySummary,
} from './types'

export const REGIME_META: Record<
  RegimeId,
  { label: string; shortLabel: string; tone: 'emerald' | 'cobalt' | 'ochre' | 'vermilion' }
> = {
  ORGANIC_CONVICTION: {
    label: 'Organic Conviction',
    shortLabel: 'Organic',
    tone: 'emerald',
  },
  STEALTH_ACCUMULATION: {
    label: 'Stealth Accumulation',
    shortLabel: 'Stealth',
    tone: 'cobalt',
  },
  CROWDED_MOMENTUM: {
    label: 'Crowded Momentum',
    shortLabel: 'Crowded',
    tone: 'ochre',
  },
  THIN_BOOK_PUMP: {
    label: 'Thin-Book Pump',
    shortLabel: 'Thin Book',
    tone: 'vermilion',
  },
  MIRAGE_WASH_RISK: {
    label: 'Mirage Wash Risk',
    shortLabel: 'Mirage Risk',
    tone: 'vermilion',
  },
  WHALE_DISTRIBUTION: {
    label: 'Whale Distribution',
    shortLabel: 'Distribution',
    tone: 'ochre',
  },
}

const DEX_LABELS: Record<string, string> = {
  raydium: 'Raydium AMM',
  'raydium-clmm': 'Raydium CLMM',
  'raydium-cpmm': 'Raydium CPMM',
  orca: 'Orca Whirlpool',
  meteora: 'Meteora DLMM',
  'meteora-dbc': 'Meteora DBC',
  'meteora-damm-v2': 'Meteora DAMM v2',
  pumpswap: 'PumpSwap',
  'pump-fun': 'Pump.fun',
  fluxbeam: 'FluxBeam',
  byreal: 'Byreal',
  'pancakeswap-v3-solana': 'PancakeSwap v3',
}

export function formatDexLabel(dexId: string): string {
  if (DEX_LABELS[dexId]) return DEX_LABELS[dexId]
  return dexId
    .split('-')
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

export function constantProductImpactPct(tradeUsd: number, reserveUsd: number): number {
  if (tradeUsd <= 0) return 0
  if (reserveUsd <= 0) return 100
  const quoteDepth = reserveUsd / 2
  return clamp((tradeUsd / (quoteDepth + tradeUsd)) * 100, 0, 100)
}

export function computePoolQuickIntegrity(input: PoolSignalInput): PoolSignal {
  const totalTxs = Math.max(0, input.buys24h + input.sells24h)
  const traders = Math.max(1, input.uniqueTraders24h)
  const txsPerTrader = totalTxs > 0 ? totalTxs / traders : 1
  const turnover24h = input.reserveUsd > 0 ? input.volume24h / input.reserveUsd : input.volume24h > 0 ? 999 : 0

  const buyerTotal = input.buyers24h + input.sellers24h
  const buySellBalance =
    buyerTotal > 0 ? clamp(1 - Math.abs(input.buyers24h - input.sellers24h) / buyerTotal, 0, 1) : 0.5

  // 1) Breadth score (35%): penalizes repetitive bot churn above ~3.5 txs/trader
  const breadthScore = clamp(100 - Math.max(0, txsPerTrader - 3.2) * 4.1, 0, 100)

  // 2) Liquidity depth (25%): log scale from $10k (0) to $10M+ (100)
  const logLiq = input.reserveUsd > 1 ? Math.log10(input.reserveUsd) : 0
  const liquidityScore = clamp(((logLiq - 4) / 3) * 100, 0, 100)

  // 3) Turnover sanity (20%): moderate turnover (0.2x-6x) healthy; >18x signals thin-book or churn
  const turnoverPenalty = Math.max(0, turnover24h - 5) * 2.7
  const turnoverScore = clamp(100 - turnoverPenalty, 0, 100)

  // 4) Trader breadth count (10%): log scale from 20 traders (0) to 15k+ traders (100)
  const logTraders = input.uniqueTraders24h > 1 ? Math.log10(input.uniqueTraders24h) : 0
  const traderCountScore = clamp(((logTraders - 1.3) / 2.8) * 100, 0, 100)

  // 5) Two-sided participation (10%)
  const balanceScore = buySellBalance * 100

  const quickScore = Math.round(
    clamp(
      breadthScore * 0.35 +
        liquidityScore * 0.25 +
        turnoverScore * 0.2 +
        traderCountScore * 0.1 +
        balanceScore * 0.1,
      0,
      100,
    ),
  )

  let regime: RegimeId
  if (txsPerTrader >= 22 || (txsPerTrader >= 11 && turnover24h >= 18)) {
    regime = 'MIRAGE_WASH_RISK'
  } else if (turnover24h >= 24 && input.reserveUsd < 300_000) {
    regime = 'THIN_BOOK_PUMP'
  } else if (quickScore >= 68 && input.uniqueTraders24h >= 250) {
    regime = 'ORGANIC_CONVICTION'
  } else if (quickScore >= 46) {
    regime = input.priceChange24h <= -10 && buySellBalance < 0.5 ? 'WHALE_DISTRIBUTION' : 'CROWDED_MOMENTUM'
  } else {
    regime = txsPerTrader > 9 ? 'MIRAGE_WASH_RISK' : 'THIN_BOOK_PUMP'
  }

  return {
    ...input,
    txsPerTrader,
    turnover24h,
    buySellBalance,
    quickScore,
    regime,
    regimeLabel: REGIME_META[regime].label,
  }
}

function isoDateKey(tsMs: number): string {
  return new Date(tsMs).toISOString().slice(0, 10)
}

function formatShortDate(tsMs: number, intraday: boolean): string {
  const d = new Date(tsMs)
  if (intraday) {
    return `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')} ${String(d.getUTCHours()).padStart(2, '0')}h`
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export function buildPulseNarrative(
  pools: PoolSignal[],
  rwaPools: PoolSignal[],
  treasury: TreasurySummary | null,
): PulseSummary {
  const totalAuditedVolume24h = pools.reduce((s, p) => s + p.volume24h, 0)
  const organicPools = pools.filter(p => p.regime === 'ORGANIC_CONVICTION')
  const miragePools = pools.filter(
    p => p.regime === 'MIRAGE_WASH_RISK' || p.regime === 'THIN_BOOK_PUMP',
  )
  const organicVol = organicPools.reduce((s, p) => s + p.volume24h, 0)
  const organicVolumeSharePct =
    totalAuditedVolume24h > 0 ? (organicVol / totalAuditedVolume24h) * 100 : 0

  const sortedTxs = [...pools].map(p => p.txsPerTrader).sort((a, b) => a - b)
  const medianTxsPerTrader =
    sortedTxs.length > 0 ? sortedTxs[Math.floor(sortedTxs.length / 2)] : 0

  const topMirage = [...miragePools].sort((a, b) => b.volume24h - a.volume24h)[0]
  const topOrganic = [...organicPools].sort((a, b) => b.volume24h - a.volume24h)[0]

  let headline = `Auditing ${pools.length} live Solana liquidity hubs covering ${fmtUsd(totalAuditedVolume24h)} in 24h flow.`
  if (miragePools.length > 0 && organicPools.length > 0) {
    headline = `${organicVolumeSharePct.toFixed(0)}% of audited Solana DEX volume passes organic breadth checks; ${miragePools.length} high-churn venues flagged.`
  } else if (organicPools.length === pools.length && pools.length > 0) {
    headline = `Broad spot participation across top Solana venues with ${fmtRatio(medianTxsPerTrader)} median trades per wallet.`
  }

  const parts: string[] = []
  if (topOrganic) {
    parts.push(
      `${topOrganic.symbol} leads organic flow (${fmtUsd(topOrganic.volume24h)} across ${fmtCompact(topOrganic.uniqueTraders24h)} traders)`,
    )
  }
  if (topMirage) {
    parts.push(
      `${topMirage.symbol} exhibits ${fmtRatio(topMirage.txsPerTrader)} trades/wallet churn`,
    )
  }
  if (treasury && treasury.totalHoldingsSol > 0) {
    parts.push(
      `${treasury.companies.length} public treasuries hold ${fmtCompact(treasury.totalHoldingsSol)} SOL`,
    )
  }

  return {
    totalAuditedVolume24h,
    organicVolumeSharePct,
    mirageAlertCount: miragePools.length,
    organicCount: organicPools.length,
    rwaPoolCount: rwaPools.length,
    medianTxsPerTrader,
    headline,
    subhead:
      parts.length > 0
        ? `${parts.join('; ')}.`
        : 'Real-time wash-flow separation powered by CoinGecko Onchain API & Solana Mainnet RPC.',
  }
}

export function computeTokenDossier(raw: RawDossierInput): TokenDossier {
  // 1. Liquidity & Venues
  const totalReserveUsd = raw.pools.reduce((s, p) => s + p.reserveUsd, 0)
  const totalPoolVolume24h = raw.pools.reduce((s, p) => s + p.volume24h, 0)
  const primaryPool = [...raw.pools].sort((a, b) => b.reserveUsd - a.reserveUsd)[0]

  const dexMap = new Map<string, { reserveUsd: number; volume24h: number; poolCount: number }>()
  for (const p of raw.pools) {
    const cur = dexMap.get(p.dexId) ?? { reserveUsd: 0, volume24h: 0, poolCount: 0 }
    cur.reserveUsd += p.reserveUsd
    cur.volume24h += p.volume24h
    cur.poolCount += 1
    dexMap.set(p.dexId, cur)
  }

  const venues: LiquidityVenue[] = Array.from(dexMap.entries())
    .map(([dexId, stats]) => ({
      dexId,
      label: formatDexLabel(dexId),
      reserveUsd: stats.reserveUsd,
      volume24h: stats.volume24h,
      sharePct: totalReserveUsd > 0 ? (stats.reserveUsd / totalReserveUsd) * 100 : 0,
      poolCount: stats.poolCount,
    }))
    .sort((a, b) => b.reserveUsd - a.reserveUsd)

  const hhi =
    totalReserveUsd > 0
      ? venues.reduce((acc, v) => acc + (v.reserveUsd / totalReserveUsd) ** 2, 0)
      : 1

  const turnover24h = totalReserveUsd > 0 ? totalPoolVolume24h / totalReserveUsd : 0
  const primaryReserve = primaryPool?.reserveUsd ?? totalReserveUsd

  const slippage: SlippageTier[] = [10_000, 50_000, 250_000].map(tradeUsd => ({
    tradeUsd,
    primaryPoolImpactPct: constantProductImpactPct(tradeUsd, primaryReserve),
    aggregatedImpactPct: constantProductImpactPct(tradeUsd, totalReserveUsd),
  }))

  // Weighted pool churn & unique traders across all discovered pools
  let weightedTxsPerTrader = 1
  if (totalPoolVolume24h > 0) {
    let sumWeight = 0
    for (const p of raw.pools) {
      const txs = p.buys24h + p.sells24h
      const ratio = p.uniqueTraders24h > 0 ? txs / p.uniqueTraders24h : 1
      sumWeight += ratio * p.volume24h
    }
    weightedTxsPerTrader = sumWeight / totalPoolVolume24h
  } else if (raw.pools.length > 0) {
    const p = raw.pools[0]
    weightedTxsPerTrader = p.uniqueTraders24h > 0 ? (p.buys24h + p.sells24h) / p.uniqueTraders24h : 1
  }
  const uniqueTraders24h = raw.pools.reduce((s, p) => s + p.uniqueTraders24h, 0)

  // 2. Orderflow & Trade Cohort Tape
  const walletVolume = new Map<string, number>()
  let anomalousCount = 0
  let totalBuyUsd = 0
  let totalSellUsd = 0

  const buckets: Record<'retail' | 'active' | 'shark' | 'whale', OrderflowCohort> = {
    retail: {
      id: 'retail',
      label: 'Retail',
      rangeLabel: '< $250',
      buyUsd: 0,
      sellUsd: 0,
      netUsd: 0,
      tradeCount: 0,
    },
    active: {
      id: 'active',
      label: 'Active',
      rangeLabel: '$250 – $2.5k',
      buyUsd: 0,
      sellUsd: 0,
      netUsd: 0,
      tradeCount: 0,
    },
    shark: {
      id: 'shark',
      label: 'Shark',
      rangeLabel: '$2.5k – $25k',
      buyUsd: 0,
      sellUsd: 0,
      netUsd: 0,
      tradeCount: 0,
    },
    whale: {
      id: 'whale',
      label: 'Whale',
      rangeLabel: '> $25k',
      buyUsd: 0,
      sellUsd: 0,
      netUsd: 0,
      tradeCount: 0,
    },
  }

  for (const t of raw.trades) {
    if (t.isAnomalous) anomalousCount += 1
    if (t.wallet) {
      walletVolume.set(t.wallet, (walletVolume.get(t.wallet) ?? 0) + t.volumeUsd)
    }
    if (t.kind === 'buy') totalBuyUsd += t.volumeUsd
    else totalSellUsd += t.volumeUsd

    const tier =
      t.volumeUsd < 250
        ? buckets.retail
        : t.volumeUsd < 2500
          ? buckets.active
          : t.volumeUsd < 25_000
            ? buckets.shark
            : buckets.whale

    tier.tradeCount += 1
    if (t.kind === 'buy') tier.buyUsd += t.volumeUsd
    else tier.sellUsd += t.volumeUsd
  }

  const cohorts = (['retail', 'active', 'shark', 'whale'] as const).map(k => ({
    ...buckets[k],
    netUsd: buckets[k].buyUsd - buckets[k].sellUsd,
  }))

  const sampleSize = raw.trades.length
  const uniqueWallets = walletVolume.size
  const uniqueWalletRatio = sampleSize > 0 ? uniqueWallets / sampleSize : 0
  const totalTapeUsd = totalBuyUsd + totalSellUsd
  const top5Vol = Array.from(walletVolume.values())
    .sort((a, b) => b - a)
    .slice(0, 5)
    .reduce((s, v) => s + v, 0)
  const top5WalletVolumeSharePct = totalTapeUsd > 0 ? (top5Vol / totalTapeUsd) * 100 : 0
  const netFlowUsd = totalBuyUsd - totalSellUsd

  const whaleNet = buckets.whale.buyUsd - buckets.whale.sellUsd
  const sharkNet = buckets.shark.buyUsd - buckets.shark.sellUsd
  const largeNet = whaleNet + sharkNet
  const retailNet = buckets.retail.buyUsd - buckets.retail.sellUsd
  let orderflowSummaryLine = `Balanced tape with ${fmtUsd(netFlowUsd)} net flow across ${sampleSize} recent trades.`
  if (sampleSize === 0) {
    orderflowSummaryLine = 'Recent trade tape unavailable for this mint.'
  } else if (largeNet < -5000 && retailNet > 500) {
    orderflowSummaryLine = `Sharks & whales net-sold ${fmtUsd(largeNet)} while retail absorbed +${fmtUsd(retailNet)} across ${sampleSize} trades.`
  } else if (largeNet > 5000 && retailNet < -500) {
    orderflowSummaryLine = `Larger tickets accumulated +${fmtUsd(largeNet)} into retail selling (${fmtUsd(retailNet)}) across ${sampleSize} trades.`
  } else if (netFlowUsd >= 0) {
    orderflowSummaryLine = `Buyers lead recent tape by +${fmtUsd(netFlowUsd)} across ${uniqueWallets} unique wallets.`
  } else {
    orderflowSummaryLine = `Sellers outweigh buyers by ${fmtUsd(netFlowUsd)} across ${uniqueWallets} unique wallets.`
  }

  // 3. Divergence: Daily 30d vs Intraday 48h fallback
  const holderByDay = new Map<string, number>()
  for (const h of raw.holdersSeries) {
    holderByDay.set(isoDateKey(h.ts), h.holders)
  }

  const useDaily = raw.dailyOhlcv.length >= 4
  const mode: 'daily_30d' | 'intraday_48h' = useDaily ? 'daily_30d' : 'intraday_48h'
  const sourceCandles = useDaily ? raw.dailyOhlcv : raw.hourlyOhlcv

  const sortedCandles = [...sourceCandles].sort((a, b) => a.ts - b.ts)
  const points: DivergencePoint[] = sortedCandles.map(c => ({
    ts: c.ts,
    dateLabel: formatShortDate(c.ts, !useDaily),
    priceUsd: c.close,
    holders: useDaily ? (holderByDay.get(isoDateKey(c.ts)) ?? null) : null,
    volumeUsd: c.volumeUsd,
  }))

  let priceChangePct = raw.priceChange24h
  if (points.length >= 2 && points[0].priceUsd > 0) {
    priceChangePct = ((points[points.length - 1].priceUsd - points[0].priceUsd) / points[0].priceUsd) * 100
  }

  const holderPoints = points.filter((p): p is DivergencePoint & { holders: number } => p.holders !== null)
  let holderChangePct: number | null = null
  if (holderPoints.length >= 2 && holderPoints[0].holders > 0) {
    const first = holderPoints[0].holders
    const last = holderPoints[holderPoints.length - 1].holders
    holderChangePct = ((last - first) / first) * 100
  } else if (raw.holdersSeries.length >= 2) {
    const sortedHolders = [...raw.holdersSeries].sort((a, b) => a.ts - b.ts)
    const first = sortedHolders[0].holders
    const last = sortedHolders[sortedHolders.length - 1].holders
    if (first > 0) holderChangePct = ((last - first) / first) * 100
  }

  const divergenceSpreadPct = holderChangePct !== null ? holderChangePct - priceChangePct : null

  let divergenceLabel: DivergenceLabel = 'Balanced'
  if (holderChangePct !== null) {
    if (holderChangePct >= 2 && priceChangePct >= -5) divergenceLabel = 'Accumulation'
    else if (holderChangePct >= 2 && priceChangePct < -5) divergenceLabel = 'Stealth Base'
    else if (priceChangePct >= 10 && holderChangePct <= -1) divergenceLabel = 'Hollow Rally'
    else if (priceChangePct < -5 && holderChangePct <= -1) divergenceLabel = 'Distribution'
  }

  // 4. Five Forensic Sub-Scores (0..100, skip null cleanly)
  const breadthSub =
    raw.pools.length > 0 || sampleSize > 0
      ? Math.round(
          clamp(
            (raw.pools.length > 0
              ? clamp(100 - Math.max(0, weightedTxsPerTrader - 3) * 4.2, 0, 100) * 0.55
              : 30) +
              (sampleSize > 0
                ? clamp(uniqueWalletRatio * 100, 0, 100) * 0.25 +
                  clamp(100 - Math.max(0, top5WalletVolumeSharePct - 20) * 1.4, 0, 100) * 0.2
                : 25) -
              anomalousCount * 2.5,
            0,
            100,
          ),
        )
      : null

  const convictionSub =
    holderChangePct !== null
      ? Math.round(
          clamp(
            55 +
              clamp(holderChangePct * 2.4, -30, 30) +
              (divergenceSpreadPct !== null ? clamp(divergenceSpreadPct * 0.35, -15, 15) : 0),
            0,
            100,
          ),
        )
      : null

  const netRatio = totalTapeUsd > 0 ? netFlowUsd / totalTapeUsd : 0
  const whaleShareRatio =
    totalTapeUsd > 0 ? (whaleNet + sharkNet * 0.5) / totalTapeUsd : 0
  const orderflowSub =
    sampleSize > 0
      ? Math.round(clamp(55 + netRatio * 40 + whaleShareRatio * 35, 0, 100))
      : null

  const depthScore =
    totalReserveUsd > 1 ? clamp(((Math.log10(totalReserveUsd) - 4) / 3) * 100, 0, 100) : 0
  const dispersionScore = clamp((1 - hhi) * 130, 0, 100)
  const turnoverPenalty = Math.max(0, turnover24h - 5) * 2.5
  const liquiditySub =
    raw.pools.length > 0
      ? Math.round(clamp(depthScore * 0.55 + dispersionScore * 0.25 + (100 - turnoverPenalty) * 0.2, 0, 100))
      : null

  let supplySub: number | null = null
  if (raw.distribution.top10Pct !== null || raw.gtScore !== null || raw.onChain.verified) {
    let scoreAcc = 0
    let wAcc = 0
    if (raw.distribution.top10Pct !== null) {
      // In Solana DEX pools, LP vaults often hold 15-35%, so <= 40% is clean; > 75% is concentrated
      const top10Score = clamp(100 - Math.max(0, raw.distribution.top10Pct - 35) * 1.8, 10, 100)
      scoreAcc += top10Score * 0.45
      wAcc += 0.45
    }
    if (raw.gtScore !== null) {
      scoreAcc += clamp(raw.gtScore, 0, 100) * 0.35
      wAcc += 0.35
    }
    if (raw.onChain.verified) {
      const authClean =
        (raw.onChain.mintAuthority === null ? 55 : 0) +
        (raw.onChain.freezeAuthority === null ? 45 : 0)
      scoreAcc += authClean * 0.2
      wAcc += 0.2
    }
    supplySub = wAcc > 0 ? Math.round(clamp(scoreAcc / wAcc, 0, 100)) : null
    if (supplySub !== null && raw.devHoldingPct !== null && raw.devHoldingPct > 8) {
      supplySub = Math.max(0, supplySub - Math.round((raw.devHoldingPct - 8) * 1.5))
    }
  }

  const weightedParts: Array<{ score: number | null; weight: number }> = [
    { score: breadthSub, weight: 0.25 },
    { score: convictionSub, weight: 0.25 },
    { score: orderflowSub, weight: 0.2 },
    { score: liquiditySub, weight: 0.15 },
    { score: supplySub, weight: 0.15 },
  ]
  const activeParts = weightedParts.filter((p): p is { score: number; weight: number } => p.score !== null)
  const totalWeight = activeParts.reduce((s, p) => s + p.weight, 0)
  const integrityScore =
    totalWeight > 0
      ? Math.round(activeParts.reduce((s, p) => s + p.score * p.weight, 0) / totalWeight)
      : 50

  // 5. Regime classification
  let regime: RegimeId
  if (
    weightedTxsPerTrader >= 22 ||
    (weightedTxsPerTrader >= 11 &&
      ((sampleSize >= 50 && uniqueWalletRatio < 0.2) || top5WalletVolumeSharePct > 78)) ||
    (integrityScore < 42 && weightedTxsPerTrader >= 9)
  ) {
    regime = 'MIRAGE_WASH_RISK'
  } else if (turnover24h >= 24 && totalReserveUsd < 300_000) {
    regime = 'THIN_BOOK_PUMP'
  } else if (divergenceLabel === 'Stealth Base' && integrityScore >= 52) {
    regime = 'STEALTH_ACCUMULATION'
  } else if (largeNet < -15_000 && retailNet > 1000 && (raw.priceChange24h < 0 || divergenceLabel === 'Distribution')) {
    regime = 'WHALE_DISTRIBUTION'
  } else if (integrityScore >= 67) {
    regime = 'ORGANIC_CONVICTION'
  } else {
    regime = 'CROWDED_MOMENTUM'
  }

  const regimeLabel = REGIME_META[regime].label

  // 6. Sharp deterministic headline & thesis
  const symbol = raw.symbol || 'TOKEN'
  const windowStr = useDaily ? `${points.length}d` : '48h'
  let headline = `${symbol} posts ${integrityScore}/100 flow integrity (${regimeLabel}).`
  if (regime === 'MIRAGE_WASH_RISK') {
    headline = `${symbol} flashes Mirage Wash Risk: ${fmtRatio(weightedTxsPerTrader)} trades per wallet.`
  } else if (regime === 'THIN_BOOK_PUMP') {
    headline = `${symbol} shows Thin-Book Pump dynamics on ${fmtUsd(totalReserveUsd)} depth.`
  } else if (regime === 'STEALTH_ACCUMULATION') {
    headline = `${symbol} draws stealth holder growth despite ${fmtPct(priceChangePct)} price pullback.`
  } else if (regime === 'WHALE_DISTRIBUTION') {
    headline = `${symbol} shows whale net selling into smaller-ticket demand.`
  } else if (regime === 'ORGANIC_CONVICTION') {
    headline = `${symbol} demonstrates broad organic conviction across ${venues.length || 1} Solana DEX venue${venues.length === 1 ? '' : 's'}.`
  }

  const holderPhrase =
    holderChangePct !== null
      ? `Holder count shifted ${fmtPct(holderChangePct)} over ${windowStr} against a ${fmtPct(priceChangePct)} price move (${divergenceLabel}).`
      : `Price moved ${fmtPct(priceChangePct)} over ${windowStr}; live holder history is still forming.`

  const impact50k = slippage.find(s => s.tradeUsd === 50_000)?.aggregatedImpactPct ?? 0
  const liqPhrase = `Across ${raw.pools.length} pool${raw.pools.length === 1 ? '' : 's'} totaling ${fmtUsd(totalReserveUsd)} liquidity, a $50K exit models ${impact50k.toFixed(2)}% aggregated impact.`
  const thesis = `${holderPhrase} ${orderflowSummaryLine} ${liqPhrase}`

  // Deterministic 12-hex snapshot fingerprint + SPL Memo payload (<= 110 bytes)
  const digestInput = `${raw.mint}|${integrityScore}|${regime}|${Math.round(totalPoolVolume24h)}|${Math.round(totalReserveUsd)}|${raw.holderCount ?? 0}`
  const snapshotHash = bytesToHex(sha256(new TextEncoder().encode(digestInput))).slice(0, 12)
  const memoPayload = `LITMUS|v1|${raw.mint.slice(0, 8)}|${integrityScore}|${regime}|${snapshotHash}`

  return {
    asOf: raw.asOf,
    mint: raw.mint,
    symbol: raw.symbol,
    name: raw.name,
    imageUrl: raw.imageUrl,
    coingeckoCoinId: raw.coingeckoCoinId,
    priceUsd: raw.priceUsd,
    priceChange24h: raw.priceChange24h,
    marketCapUsd: raw.marketCapUsd,
    fdvUsd: raw.fdvUsd,
    totalReserveUsd,
    totalVolume24h: totalPoolVolume24h,
    integrityScore,
    regime,
    regimeLabel,
    headline,
    thesis,
    snapshotHash,
    memoPayload,
    subScores: {
      breadth: breadthSub,
      conviction: convictionSub,
      orderflow: orderflowSub,
      liquidity: liquiditySub,
      supply: supplySub,
    },
    metrics: {
      weightedTxsPerTrader,
      uniqueTraders24h,
      turnover24h,
    },
    divergence: {
      mode,
      priceChangePct,
      holderChangePct,
      divergenceSpreadPct,
      label: divergenceLabel,
      points,
    },
    orderflow: {
      sampleSize,
      uniqueWallets,
      uniqueWalletRatio,
      top5WalletVolumeSharePct,
      anomalousCount,
      totalBuyUsd,
      totalSellUsd,
      netFlowUsd,
      summaryLine: orderflowSummaryLine,
      cohorts,
      recentNotable: [...raw.trades].sort((a, b) => b.volumeUsd - a.volumeUsd).slice(0, 10),
    },
    liquidity: {
      poolCount: raw.pools.length,
      dexCount: venues.length,
      hhi,
      turnover24h,
      venues,
      slippage,
      topPools: [...raw.pools]
        .sort((a, b) => b.reserveUsd - a.reserveUsd)
        .slice(0, 8)
        .map(p => ({
          address: p.address,
          name: p.name,
          dexId: p.dexId,
          reserveUsd: p.reserveUsd,
          volume24h: p.volume24h,
          txsPerTrader: p.uniqueTraders24h > 0 ? (p.buys24h + p.sells24h) / p.uniqueTraders24h : 1,
          uniqueTraders24h: p.uniqueTraders24h,
        })),
    },
    supply: {
      holderCount: raw.holderCount,
      top10Pct: raw.distribution.top10Pct,
      pct11to20: raw.distribution.pct11to20,
      pct21to40: raw.distribution.pct21to40,
      restPct: raw.distribution.restPct,
      devHoldingPct: raw.devHoldingPct,
      gtScore: raw.gtScore,
      gtDetails: raw.gtDetails,
      topHolders: raw.topHolders.slice(0, 15),
    },
    onChain: raw.onChain,
    links: {
      website: raw.links.website,
      twitter: raw.links.twitter,
      solscan: `https://solscan.io/token/${raw.mint}`,
    },
  }
}
