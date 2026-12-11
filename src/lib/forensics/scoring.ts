import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { clamp, fmtCompact, fmtPct, fmtRatio, fmtUsd } from './format'
import type {
  DivergenceLabel,
  DivergencePoint,
  HoldingClassification,
  LiquidityVenue,
  OrderflowCohort,
  PoolSignal,
  PoolSignalInput,
  RawDossierInput,
  RegimeId,
  SlippageTier,
  TokenDossier,
  TreasurySummary,
  WalletHoldingAudit,
  WalletHoldingInput,
  WalletRiskReport,
  WireSummary,
} from './types'

export const WRAPPED_SOL_MINT = 'So11111111111111111111111111111111111111112'

export const REGULATED_STABLE_MINTS = new Set([
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
  '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo', // PYUSD
  'USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA', // USDS
])

export function isRegulatedStableMint(mint: string): boolean {
  return REGULATED_STABLE_MINTS.has(mint)
}

export function isCoreSettlementMint(mint: string): boolean {
  return mint === WRAPPED_SOL_MINT || REGULATED_STABLE_MINTS.has(mint)
}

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
  const turnover24h =
    input.reserveUsd > 0 ? input.volume24h / input.reserveUsd : input.volume24h > 0 ? 999 : 0

  const buyerTotal = input.buyers24h + input.sellers24h
  const buySellBalance =
    buyerTotal > 0 ? clamp(1 - Math.abs(input.buyers24h - input.sellers24h) / buyerTotal, 0, 1) : 0.5

  const breadthScore = clamp(100 - Math.max(0, txsPerTrader - 3.2) * 4.1, 0, 100)
  const logLiq = input.reserveUsd > 1 ? Math.log10(input.reserveUsd) : 0
  const liquidityScore = clamp(((logLiq - 4) / 3) * 100, 0, 100)
  const turnoverPenalty = Math.max(0, turnover24h - 5) * 2.7
  const turnoverScore = clamp(100 - turnoverPenalty, 0, 100)
  const logTraders = input.uniqueTraders24h > 1 ? Math.log10(input.uniqueTraders24h) : 0
  const traderCountScore = clamp(((logTraders - 1.3) / 2.8) * 100, 0, 100)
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
    regime =
      input.priceChange24h <= -10 && buySellBalance < 0.5 ? 'WHALE_DISTRIBUTION' : 'CROWDED_MOMENTUM'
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

export function buildWireNarrative(
  pools: PoolSignal[],
  rwaPools: PoolSignal[],
  treasury: TreasurySummary | null,
): WireSummary {
  const totalAuditedVolume24h = pools.reduce((s, p) => s + p.volume24h, 0)
  const organicPools = pools.filter(p => p.regime === 'ORGANIC_CONVICTION')
  const miragePools = pools.filter(
    p => p.regime === 'MIRAGE_WASH_RISK' || p.regime === 'THIN_BOOK_PUMP',
  )
  const organicVolumeUsd = organicPools.reduce((s, p) => s + p.volume24h, 0)
  const mirageVolumeUsd = miragePools.reduce((s, p) => s + p.volume24h, 0)
  const crowdedVolumeUsd = Math.max(0, totalAuditedVolume24h - organicVolumeUsd - mirageVolumeUsd)

  const organicVolumeSharePct =
    totalAuditedVolume24h > 0 ? (organicVolumeUsd / totalAuditedVolume24h) * 100 : 0

  const sortedTxs = [...pools].map(p => p.txsPerTrader).sort((a, b) => a - b)
  const medianTxsPerTrader =
    sortedTxs.length > 0 ? sortedTxs[Math.floor(sortedTxs.length / 2)] : 0

  const topMirage = [...miragePools].sort((a, b) => b.volume24h - a.volume24h)[0]
  const topOrganic = [...organicPools].sort((a, b) => b.volume24h - a.volume24h)[0]

  let headline = `${pools.length} Solana spot markets moved ${fmtUsd(totalAuditedVolume24h)} over 24h.`
  if (miragePools.length > 0 && organicPools.length > 0) {
    headline = `Only ${organicVolumeSharePct.toFixed(0)}% of top Solana DEX turnover came from wide wallet participation.`
  } else if (organicPools.length === pools.length && pools.length > 0) {
    headline = `Broad wallet participation holds across ${pools.length} top Solana pools (${fmtRatio(medianTxsPerTrader)} median churn).`
  }

  const parts: string[] = []
  if (topOrganic) {
    parts.push(
      `${topOrganic.symbol} topped genuine breadth with ${fmtUsd(topOrganic.volume24h)} across ${fmtCompact(topOrganic.uniqueTraders24h)} unique traders`,
    )
  }
  if (topMirage) {
    parts.push(
      `${topMirage.symbol} logged ${fmtRatio(topMirage.txsPerTrader)} trades per wallet across ${fmtUsd(topMirage.volume24h)}`,
    )
  }
  if (treasury && treasury.totalHoldingsSol > 0) {
    parts.push(
      `${treasury.companies.length} listed companies hold ${fmtCompact(treasury.totalHoldingsSol)} SOL`,
    )
  }

  return {
    totalAuditedVolume24h,
    organicVolumeUsd,
    crowdedVolumeUsd,
    mirageVolumeUsd,
    organicVolumeSharePct,
    mirageAlertCount: miragePools.length,
    organicCount: organicPools.length,
    rwaPoolCount: rwaPools.length,
    medianTxsPerTrader,
    headline,
    subhead:
      parts.length > 0
        ? `${parts.join('. ')}.`
        : 'Live cross-pool tape check across Solana liquidity venues.',
  }
}

export function computeTokenDossier(raw: RawDossierInput): TokenDossier {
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
      rangeLabel: '$250 - $2.5k',
      buyUsd: 0,
      sellUsd: 0,
      netUsd: 0,
      tradeCount: 0,
    },
    shark: {
      id: 'shark',
      label: 'Shark',
      rangeLabel: '$2.5k - $25k',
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
  let orderflowSummaryLine = `Balanced orderbook with ${fmtUsd(netFlowUsd)} net flow across ${sampleSize} prints.`
  if (sampleSize === 0) {
    orderflowSummaryLine = 'Recent trade tape unavailable for this mint.'
  } else if (largeNet < -5000 && retailNet > 500) {
    orderflowSummaryLine = `Large wallets net-sold ${fmtUsd(largeNet)} while retail tickets added +${fmtUsd(retailNet)} across ${sampleSize} prints.`
  } else if (largeNet > 5000 && retailNet < -500) {
    orderflowSummaryLine = `Large tickets accumulated +${fmtUsd(largeNet)} against retail selling (${fmtUsd(retailNet)}) across ${sampleSize} prints.`
  } else if (netFlowUsd >= 0) {
    orderflowSummaryLine = `Buyers hold +${fmtUsd(netFlowUsd)} net edge across ${uniqueWallets} wallets.`
  } else {
    orderflowSummaryLine = `Sellers hold ${fmtUsd(netFlowUsd)} net edge across ${uniqueWallets} wallets.`
  }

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
    priceChangePct =
      ((points[points.length - 1].priceUsd - points[0].priceUsd) / points[0].priceUsd) * 100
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

  const coreSettlement = isCoreSettlementMint(raw.mint)
  const regulatedStable = isRegulatedStableMint(raw.mint)
  const isWrappedSol = raw.mint === WRAPPED_SOL_MINT

  // Scale-aware breadth: genuine 2,500+ trader deep arbitrage corridors (e.g. SOL/USDC) tolerate
  // higher healthy market-maker cadence than 40-wallet low-liquidity wash farms.
  const freeChurnThreshold =
    totalReserveUsd >= 1_000_000 && uniqueTraders24h >= 2_500
      ? 3 + clamp(Math.log10(uniqueTraders24h / 500) * 4.5, 0, 9)
      : 3

  const breadthSub =
    raw.pools.length > 0 || sampleSize > 0
      ? Math.round(
          clamp(
            (raw.pools.length > 0
              ? clamp(100 - Math.max(0, weightedTxsPerTrader - freeChurnThreshold) * 4.2, 0, 100) *
                0.55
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

  let convictionSub: number | null = null
  if (holderChangePct !== null) {
    if (coreSettlement) {
      // wSOL wraps/unwraps dynamically during swaps and regulated stables sweep through CEX vaults;
      // reflect entrenched holder scale while keeping the exact delta visible on the divergence chart.
      convictionSub = Math.round(
        clamp(
          58 +
            Math.log10(Math.max(10, raw.holderCount ?? 1_000)) * 5.2 +
            clamp(holderChangePct * 0.45, -8, 12),
          68,
          96,
        ),
      )
    } else {
      const negativeFloor =
        (raw.holderCount ?? 0) >= 250_000 && totalReserveUsd >= 2_000_000 ? -20 : -30
      convictionSub = Math.round(
        clamp(
          55 +
            clamp(holderChangePct * 2.4, negativeFloor, 30) +
            (divergenceSpreadPct !== null ? clamp(divergenceSpreadPct * 0.35, -15, 15) : 0),
          0,
          100,
        ),
      )
    }
  } else if (coreSettlement && (raw.holderCount ?? 0) >= 50_000) {
    convictionSub = Math.round(
      clamp(58 + Math.log10(Math.max(10, raw.holderCount ?? 50_000)) * 5.2, 72, 92),
    )
  }

  const netRatio = totalTapeUsd > 0 ? netFlowUsd / totalTapeUsd : 0
  const whaleShareRatio =
    totalTapeUsd > 0 ? (whaleNet + sharkNet * 0.5) / totalTapeUsd : 0
  // Healthy two-sided deep orderbooks exhibit broad wallet participation with zero anomalous sweeps.
  const twoSidedBonus =
    sampleSize >= 50 &&
    anomalousCount === 0 &&
    uniqueWalletRatio >= 0.45 &&
    top5WalletVolumeSharePct <= 55
      ? totalReserveUsd >= 1_000_000
        ? clamp((uniqueWalletRatio - 0.35) * 38, 0, 22)
        : clamp((uniqueWalletRatio - 0.45) * 20, 0, 10)
      : 0
  const orderflowSub =
    sampleSize > 0
      ? Math.round(clamp(55 + netRatio * 40 + whaleShareRatio * 35 + twoSidedBonus, 0, 100))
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
      let top10Score = clamp(100 - Math.max(0, raw.distribution.top10Pct - 35) * 1.8, 10, 100)
      if (isWrappedSol) {
        // Top wSOL accounts are canonical DEX AMM vaults and staking/router contracts.
        top10Score = Math.max(85, top10Score)
      }
      scoreAcc += top10Score * 0.45
      wAcc += 0.45
    }
    if (raw.gtScore !== null) {
      scoreAcc += clamp(raw.gtScore, 0, 100) * 0.35
      wAcc += 0.35
    }
    if (raw.onChain.verified) {
      // Regulated stablecoins legally retain issuer Mint/Freeze authority (Circle/Tether compliance).
      const authClean = regulatedStable
        ? 85
        : (raw.onChain.mintAuthority === null ? 55 : 0) +
          (raw.onChain.freezeAuthority === null ? 45 : 0)
      scoreAcc += authClean * 0.2
      wAcc += 0.2
    }
    supplySub = wAcc > 0 ? Math.round(clamp(scoreAcc / wAcc, 0, 100)) : null
    if (supplySub !== null && raw.devHoldingPct !== null && raw.devHoldingPct > 8 && !coreSettlement) {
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
  } else if (
    largeNet < -15_000 &&
    retailNet > 1000 &&
    (raw.priceChange24h < 0 || divergenceLabel === 'Distribution')
  ) {
    regime = 'WHALE_DISTRIBUTION'
  } else if (integrityScore >= 67) {
    regime = 'ORGANIC_CONVICTION'
  } else {
    regime = 'CROWDED_MOMENTUM'
  }

  const regimeLabel = REGIME_META[regime].label
  const symbol = raw.symbol || 'TOKEN'
  const windowStr = useDaily ? `${points.length}d` : '48h'

  let headline = `${symbol} scores ${integrityScore}/100 flow integrity (${regimeLabel}).`
  if (coreSettlement && totalReserveUsd >= 5_000_000 && integrityScore >= 72) {
    headline = regulatedStable
      ? `${symbol} maintains deep regulated settlement liquidity across Solana spot venues.`
      : `${symbol} anchors deep two-sided Solana liquidity across ${venues.length || 1} DEX venue${venues.length === 1 ? '' : 's'}.`
  } else if (regime === 'MIRAGE_WASH_RISK') {
    headline = `${symbol} flags Mirage Wash Risk at ${fmtRatio(weightedTxsPerTrader)} trades per wallet.`
  } else if (regime === 'THIN_BOOK_PUMP') {
    headline = `${symbol} runs on a thin book with ${fmtUsd(totalReserveUsd)} total pool depth.`
  } else if (regime === 'STEALTH_ACCUMULATION') {
    headline = `${symbol} adds holders steadily even after a ${fmtPct(priceChangePct)} price pullback.`
  } else if (regime === 'WHALE_DISTRIBUTION') {
    headline = `${symbol} sees large-wallet net selling into retail buys.`
  } else if (regime === 'ORGANIC_CONVICTION') {
    headline = `${symbol} shows healthy two-sided spot breadth across ${venues.length || 1} Solana DEX venue${venues.length === 1 ? '' : 's'}.`
  }

  const holderPhrase =
    holderChangePct !== null
      ? `Holders moved ${fmtPct(holderChangePct)} over ${windowStr} against a ${fmtPct(priceChangePct)} price shift (${divergenceLabel}).`
      : `Price moved ${fmtPct(priceChangePct)} over ${windowStr}; holder series is still building.`

  const impact50k = slippage.find(s => s.tradeUsd === 50_000)?.aggregatedImpactPct ?? 0
  const liqPhrase = `Across ${raw.pools.length} pool${raw.pools.length === 1 ? '' : 's'} holding ${fmtUsd(totalReserveUsd)}, a $50K sell moves price ${impact50k.toFixed(2)}%.`
  const thesis = `${holderPhrase} ${orderflowSummaryLine} ${liqPhrase}`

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
    windows: raw.windows ?? [],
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

export function computeWalletRiskReport(raw: {
  address: string
  asOf: string
  reportedTotalUsd: number
  holdingsCount: number
  items: WalletHoldingInput[]
}): WalletRiskReport {
  const sumItemsUsd = raw.items.reduce((s, x) => s + x.valueUsd, 0)
  const denominator = Math.max(1, raw.reportedTotalUsd, sumItemsUsd)

  let coreValueUsd = 0
  let organicValueUsd = 0
  let crowdedValueUsd = 0
  let mirageValueUsd = 0
  let weightedScoreAcc = 0
  let scoredWeightAcc = 0
  let weightedSlipAcc = 0

  const holdings: WalletHoldingAudit[] = [...raw.items]
    .sort((a, b) => b.valueUsd - a.valueUsd)
    .map(item => {
      const weightPct = (item.valueUsd / denominator) * 100
      const pool = item.poolSignal ?? null
      const reserve = Math.max(item.totalReserveUsd ?? 0, pool?.reserveUsd ?? 0)
      const exitSlippagePct = constantProductImpactPct(item.valueUsd, reserve)

      let classification: HoldingClassification = 'unrated'
      let quickScore: number | null = pool?.quickScore ?? null
      let regime: RegimeId | null = pool?.regime ?? null
      const txsPerTrader: number | null = pool?.txsPerTrader ?? null

      if (item.isNativeOrStable) {
        classification = 'core'
        quickScore = 95
        regime = 'ORGANIC_CONVICTION'
        coreValueUsd += item.valueUsd
      } else if (pool) {
        if (pool.regime === 'MIRAGE_WASH_RISK' || pool.regime === 'THIN_BOOK_PUMP') {
          classification = 'mirage'
          mirageValueUsd += item.valueUsd
        } else if (pool.regime === 'ORGANIC_CONVICTION' || pool.regime === 'STEALTH_ACCUMULATION') {
          classification = 'organic'
          organicValueUsd += item.valueUsd
        } else {
          classification = 'crowded'
          crowdedValueUsd += item.valueUsd
        }
      } else if (reserve > 0 && reserve < 50_000 && item.valueUsd > 250) {
        classification = 'mirage'
        quickScore = 30
        mirageValueUsd += item.valueUsd
      } else {
        classification = 'unrated'
      }

      if (quickScore !== null && item.valueUsd > 0) {
        weightedScoreAcc += quickScore * item.valueUsd
        scoredWeightAcc += item.valueUsd
      }
      if (item.valueUsd > 0) {
        weightedSlipAcc += exitSlippagePct * item.valueUsd
      }

      return {
        mint: item.mint,
        symbol: item.symbol,
        name: item.name,
        balance: item.balance,
        priceUsd: item.priceUsd,
        valueUsd: item.valueUsd,
        portfolioWeightPct: weightPct,
        priceChange24h: item.priceChange24h,
        totalReserveUsd: reserve,
        quickScore,
        regime,
        txsPerTrader,
        classification,
        exitSlippagePct,
      }
    })

  const portfolioScore =
    scoredWeightAcc > 0 ? Math.round(clamp(weightedScoreAcc / scoredWeightAcc, 0, 100)) : 50
  const avgExitImpactPct = sumItemsUsd > 0 ? weightedSlipAcc / sumItemsUsd : 0
  const mirageExposurePct = (mirageValueUsd / denominator) * 100

  let headline = `${holdings.length} active Solana positions valued at ${fmtUsd(raw.reportedTotalUsd)} with a ${portfolioScore}/100 liquidity score.`
  if (raw.reportedTotalUsd < 1 && holdings.length === 0) {
    headline = 'No priced SPL token balances detected on Solana for this wallet.'
  } else if (mirageExposurePct >= 25) {
    headline = `${mirageExposurePct.toFixed(0)}% of wallet value (${fmtUsd(mirageValueUsd)}) sits in mirage-churn or thin-liquidity pools.`
  } else if (coreValueUsd + organicValueUsd >= denominator * 0.75) {
    headline = `Clean portfolio allocation: ${(((coreValueUsd + organicValueUsd) / denominator) * 100).toFixed(0)}% sits in SOL, stables, or high-breadth organic pools.`
  }

  return {
    address: raw.address,
    asOf: raw.asOf,
    totalValueUsd: raw.reportedTotalUsd,
    auditedValueUsd: sumItemsUsd,
    holdingsCount: raw.holdingsCount,
    portfolioScore,
    coreValueUsd,
    organicValueUsd,
    crowdedValueUsd,
    mirageValueUsd,
    mirageExposurePct,
    avgExitImpactPct,
    headline,
    holdings,
  }
}
