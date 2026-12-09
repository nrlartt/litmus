export interface Holding {
  mint: string
  isNative: boolean
  symbol: string
  name: string
  decimals: number
  amount: number
  priceUsd: number | null
  valueUsd: number | null
  change24hPct: number | null
  liquidityUsd: number | null
  coingeckoId: string | null
  imageUrl: string | null
  volume24hUsd: number | null
  lastTradeAt: number | null
  launchpadCompleted: boolean | null
  info?: {
    gtScore: number | null
    gtVerified: boolean | null
    mintAuthority: boolean | null
    freezeAuthority: boolean | null
    honeypot: 'yes' | 'no' | 'unknown'
    nsfw: boolean
    holders: number | null
    top10Pct: number | null
    categories: string[]
  }
  daily?: Array<{ t: number; c: number; h: number; l: number; v: number }>
  hourly?: Array<{ t: number; c: number }>
}

export interface Activity {
  signatures: Array<{ t: number | null; ok: boolean }>
  firstActivityAt: number | null
  firstActivityIsLowerBound: boolean
  lastActivityAt: number | null
  trades30d: Array<{
    t: number
    from: string
    to: string
    usd: number | null
    dex: string | null
    kind: 'buy' | 'sell'
  }> | null
  swapSource: 'coingecko_trades' | 'rpc_parse' | 'unavailable'
}

export interface WalletData {
  address: string
  fetchedAt: number
  network: 'solana'
  solPriceUsd: number | null
  holdings: Holding[]
  nftCount: number
  truncated: boolean
  activity: Activity
  pnl: { realizedUsd: number | null; unrealizedUsd: number | null } | null
  sources: {
    balances: 'cg_wallet' | 'rpc'
    ohlcv: 'cg_token' | 'cg_pool' | 'none'
    swaps: Activity['swapSource']
    plan: 'analyst' | 'demo' | 'fixtures'
  }
  warnings: string[]
}

export interface Num {
  raw: number | null
  display: string
}

export type Tier = 'surface' | 'shallows' | 'deep' | 'abyss'

export type TokenFlag =
  | 'mint_authority'
  | 'freeze_authority'
  | 'honeypot'
  | 'unfinished_curve'
  | 'stale_30d'
  | 'unverified'

export interface TokenCard {
  mint: string
  symbol: string
  name: string
  valueUsd: Num
  sharePct: Num
  liquidityUsd: Num
  gtScore: Num
  change24hPct: Num
  tier: Tier
  isStable: boolean
  isNative: boolean
  flags: TokenFlag[]
  imageUrl: string | null
  lastTradeAt: number | null
  lastTradeDisplay: string
  seed: number
}

export type SceneId =
  | 'report'
  | 'tower'
  | 'boat'
  | 'surface'
  | 'deep'
  | 'gauge'
  | 'gears'
  | 'swarm'
  | 'signature'

export type ErrorCode =
  | 'INVALID_ADDRESS'
  | 'RATE_LIMITED'
  | 'UPSTREAM_DOWN'
  | 'EMPTY_WALLET'
  | 'TIMEOUT'
  | 'INTERNAL'

export type StreamEvent =
  | { type: 'progress'; stage: 'reading' | 'pricing' | 'directing'; pct: number; label: string }
  | { type: 'partial'; key: 'balances' | 'activity'; summary: { tokens?: number; signatures?: number } }
  | { type: 'story'; story: StoryJSON }
  | { type: 'error'; code: ErrorCode; message: string; retryAfterSec?: number }

export interface HiddenTokenEntry {
  mint: string
  symbol: string
  name: string
  reason: string
  kind: 'spam' | 'dust'
}

export interface StoryJSON {
  version: 1
  address: string
  addressShort: string
  generatedAt: number
  dataAsOf: number
  hash: string
  seed: number

  totals: {
    totalUsd: Num
    tokenCount: number
    pricedCount: number
    spamHidden: number
    dustCount: number
    nftCount: number
    solBalance: Num
    solPriceUsd: Num
    change24hPct: Num
    change30dPct: Num
  }

  curve30d: {
    points: Array<{ t: number; usd: number }> | null
    coveragePct: Num
    min: Num
    max: Num
    note: string | null
  }

  anchor:
    | (TokenCard & {
        vol7dPct: Num
        hourly: number[] | null
      })
    | null

  tiers: {
    surface: TokenCard[]
    shallows: TokenCard[]
    deep: TokenCard[]
    abyss: TokenCard[]
  }
  tierCounts: Record<Tier, number>

  longTail: {
    count: number
    countPct: Num
    valueUsd: Num
    valuePct: Num
    valuePctDisplay: string
    under1kLiquidityCount: number
    oldestForgotten: TokenCard | null
    healthiest: TokenCard | null
    deadest: TokenCard | null
    medianGtScore: Num
  }

  concentration: {
    top1Pct: Num
    top3Pct: Num
    hhi: Num
    label: 'all-in' | 'concentrated' | 'balanced' | 'scattered'
  }

  activity: {
    signaturesScanned: number
    signaturesIsLowerBound: boolean
    firstActivityAt: number | null
    firstActivityDisplay: string
    firstIsLowerBound: boolean
    lastActivityAt: number | null
    walletAgeDays: Num
    tx30d: Num
    txPerDay: Num
    txPerDayIsLowerBound: boolean
    busiestHourUtc: number | null
    hourHistogramUtc: number[]
    distinctSwapped30d: Num
    swappedTokens30d: Array<{ mint: string; symbol: string; count: number }>
    swapVolume30dUsd: Num
    topDex: string | null
    failedTxPct: Num
    source: 'coingecko_trades' | 'rpc_parse' | 'unavailable'
  }

  rings: Array<{ mint: string; symbol: string; sharePct: number; tier: Tier; color: string }>
  signaturePattern: { cells: number[]; cols: number; rows: number; palette: string[] }

  pnl: { realizedUsd: Num; unrealizedUsd: Num } | null

  verdict: { id: string; line: string; ruleIds: string[] }

  counters: Record<SceneId, { value: number | null; caption: string }>
  scenes: Record<
    SceneId,
    { enabled: boolean; variant: 'normal' | 'sparse' | 'empty' | 'unavailable' }
  >

  meta: {
    sources: WalletData['sources']
    missing: string[]
    warnings: string[]
    hiddenTokens: HiddenTokenEntry[]
    stale: boolean
    truncated: boolean
    plan: string
  }
}
