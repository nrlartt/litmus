export type RegimeId =
  | 'ORGANIC_CONVICTION'
  | 'STEALTH_ACCUMULATION'
  | 'CROWDED_MOMENTUM'
  | 'THIN_BOOK_PUMP'
  | 'MIRAGE_WASH_RISK'
  | 'WHALE_DISTRIBUTION'

export type DivergenceLabel =
  | 'Accumulation'
  | 'Stealth Base'
  | 'Hollow Rally'
  | 'Distribution'
  | 'Balanced'

export interface PoolSignalInput {
  mint: string
  poolAddress: string
  name: string
  symbol: string
  imageUrl: string | null
  dexId: string
  category: 'trending' | 'volume' | 'rwa' | 'new'
  priceUsd: number
  priceChange24h: number
  volume24h: number
  reserveUsd: number
  fdvUsd: number | null
  marketCapUsd: number | null
  buys24h: number
  sells24h: number
  buyers24h: number
  sellers24h: number
  uniqueTraders24h: number
  poolCreatedAt: string | null
}

export interface PoolSignal extends PoolSignalInput {
  txsPerTrader: number
  turnover24h: number
  buySellBalance: number
  quickScore: number
  regime: RegimeId
  regimeLabel: string
}

export interface TreasuryCompany {
  name: string
  symbol: string
  country: string
  holdings: number
  currentValueUsd: number
  supplySharePct: number
}

export interface TreasurySummary {
  totalHoldingsSol: number
  totalValueUsd: number
  supplyDominancePct: number
  companies: TreasuryCompany[]
}

export interface CategoryFlow {
  id: string
  name: string
  marketCapUsd: number
  volume24hUsd: number
  change24hPct: number
}

export interface WireSummary {
  totalAuditedVolume24h: number
  organicVolumeUsd: number
  crowdedVolumeUsd: number
  mirageVolumeUsd: number
  organicVolumeSharePct: number
  mirageAlertCount: number
  organicCount: number
  rwaPoolCount: number
  medianTxsPerTrader: number
  headline: string
  subhead: string
}

export interface CopycatTickerAlert {
  symbol: string
  mintCount: number
  totalVolume24h: number
  mints: string[]
  topMint: string
}

export interface FlagBreakdownItem {
  id: 'high_churn' | 'extreme_turnover' | 'thin_liquidity' | 'clone_ticker'
  label: string
  count: number
  sharePct: number
}

export interface WireEdition {
  asOf: string
  solSpot: {
    priceUsd: number
    change24h: number
    marketCapUsd: number
  }
  summary: WireSummary
  pools: PoolSignal[]
  newPools: PoolSignal[]
  rwaPools: PoolSignal[]
  copycatTickers: CopycatTickerAlert[]
  flagBreakdown: FlagBreakdownItem[]
  treasury: TreasurySummary | null
  categories: CategoryFlow[]
}

export interface SolanaMintVerification {
  verified: boolean
  slot: number | null
  program: 'SPL Token' | 'Token-2022' | 'Unknown'
  decimals: number | null
  supplyUi: number | null
  mintAuthority: string | null
  freezeAuthority: string | null
  error?: string
}

export interface DivergencePoint {
  ts: number
  dateLabel: string
  priceUsd: number
  holders: number | null
  volumeUsd: number
}

export interface OrderflowCohort {
  id: 'retail' | 'active' | 'shark' | 'whale'
  label: string
  rangeLabel: string
  buyUsd: number
  sellUsd: number
  netUsd: number
  tradeCount: number
}

export interface NotableTrade {
  txHash: string
  timestamp: string
  kind: 'buy' | 'sell'
  volumeUsd: number
  dex: string
  wallet: string
  isAnomalous: boolean
}

export interface LiquidityVenue {
  dexId: string
  label: string
  reserveUsd: number
  volume24h: number
  sharePct: number
  poolCount: number
}

export interface SlippageTier {
  tradeUsd: number
  primaryPoolImpactPct: number
  aggregatedImpactPct: number
}

export interface TopHolderEntry {
  rank: number
  address: string
  label: string | null
  percentage: number
  valueUsd: number | null
}

export interface TimeframeSnapshot {
  window: 'm5' | 'm15' | 'h1' | 'h6' | 'h24'
  label: string
  buys: number
  sells: number
  buyers: number
  sellers: number
  uniqueTraders: number
  volumeUsd: number
  priceChangePct: number | null
  txsPerTrader: number
}

export interface RawTradeInput {
  txHash: string
  timestamp: string
  kind: 'buy' | 'sell'
  volumeUsd: number
  dex: string
  wallet: string
  isAnomalous: boolean
}

export interface RawPoolInput {
  address: string
  name: string
  dexId: string
  reserveUsd: number
  volume24h: number
  buys24h: number
  sells24h: number
  uniqueTraders24h: number
  priceUsd: number
  priceChange24h: number
  fdvUsd: number | null
  marketCapUsd: number | null
}

export interface RawDossierInput {
  asOf: string
  mint: string
  symbol: string
  name: string
  imageUrl: string | null
  coingeckoCoinId: string | null
  priceUsd: number
  priceChange24h: number
  marketCapUsd: number | null
  fdvUsd: number | null
  holderCount: number | null
  distribution: {
    top10Pct: number | null
    pct11to20: number | null
    pct21to40: number | null
    restPct: number | null
  }
  devHoldingPct: number | null
  gtScore: number | null
  gtDetails: Record<string, number> | null
  links: {
    website: string | null
    twitter: string | null
  }
  dailyOhlcv: Array<{ ts: number; close: number; volumeUsd: number }>
  hourlyOhlcv: Array<{ ts: number; close: number; volumeUsd: number }>
  holdersSeries: Array<{ ts: number; holders: number }>
  trades: RawTradeInput[]
  topHolders: TopHolderEntry[]
  pools: RawPoolInput[]
  windows?: TimeframeSnapshot[]
  onChain: SolanaMintVerification
}

export interface TokenDossier {
  asOf: string
  mint: string
  symbol: string
  name: string
  imageUrl: string | null
  coingeckoCoinId: string | null
  priceUsd: number
  priceChange24h: number
  marketCapUsd: number | null
  fdvUsd: number | null
  totalReserveUsd: number
  totalVolume24h: number
  integrityScore: number
  regime: RegimeId
  regimeLabel: string
  headline: string
  thesis: string
  snapshotHash: string
  memoPayload: string
  subScores: {
    breadth: number | null
    conviction: number | null
    orderflow: number | null
    liquidity: number | null
    supply: number | null
  }
  metrics: {
    weightedTxsPerTrader: number
    uniqueTraders24h: number
    turnover24h: number
  }
  windows: TimeframeSnapshot[]
  divergence: {
    mode: 'daily_30d' | 'intraday_48h'
    priceChangePct: number
    holderChangePct: number | null
    divergenceSpreadPct: number | null
    label: DivergenceLabel
    points: DivergencePoint[]
  }
  orderflow: {
    sampleSize: number
    uniqueWallets: number
    uniqueWalletRatio: number
    top5WalletVolumeSharePct: number
    anomalousCount: number
    totalBuyUsd: number
    totalSellUsd: number
    netFlowUsd: number
    summaryLine: string
    cohorts: OrderflowCohort[]
    recentNotable: NotableTrade[]
  }
  liquidity: {
    poolCount: number
    dexCount: number
    hhi: number
    turnover24h: number
    venues: LiquidityVenue[]
    slippage: SlippageTier[]
    topPools: Array<{
      address: string
      name: string
      dexId: string
      reserveUsd: number
      volume24h: number
      txsPerTrader: number
      uniqueTraders24h: number
    }>
  }
  supply: {
    holderCount: number | null
    top10Pct: number | null
    pct11to20: number | null
    pct21to40: number | null
    restPct: number | null
    devHoldingPct: number | null
    gtScore: number | null
    gtDetails: Record<string, number> | null
    topHolders: TopHolderEntry[]
  }
  onChain: SolanaMintVerification
  links: {
    website: string | null
    twitter: string | null
    solscan: string
  }
}

export interface SearchTokenResult {
  mint: string
  poolAddress: string
  symbol: string
  name: string
  imageUrl: string | null
  priceUsd: number
  volume24h: number
  reserveUsd: number
  dexId: string
}

export type HoldingClassification = 'core' | 'organic' | 'crowded' | 'mirage' | 'unrated'

export interface WalletHoldingInput {
  mint: string
  symbol: string
  name: string
  balance: number
  priceUsd: number
  valueUsd: number
  priceChange24h: number | null
  totalReserveUsd: number | null
  isNativeOrStable: boolean
  poolSignal?: PoolSignal | null
}

export interface WalletHoldingAudit {
  mint: string
  symbol: string
  name: string
  balance: number
  priceUsd: number
  valueUsd: number
  portfolioWeightPct: number
  priceChange24h: number | null
  totalReserveUsd: number
  quickScore: number | null
  regime: RegimeId | null
  txsPerTrader: number | null
  classification: HoldingClassification
  exitSlippagePct: number
}

export interface WalletRiskReport {
  address: string
  asOf: string
  totalValueUsd: number
  auditedValueUsd: number
  holdingsCount: number
  portfolioScore: number
  coreValueUsd: number
  organicValueUsd: number
  crowdedValueUsd: number
  mirageValueUsd: number
  mirageExposurePct: number
  avgExitImpactPct: number
  headline: string
  holdings: WalletHoldingAudit[]
}
