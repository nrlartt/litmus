import { toNum } from '@/src/lib/forensics/format'
import type { z } from 'zod'
import type { PoolItemSchema } from './schemas'

export type RawPoolItem = z.infer<typeof PoolItemSchema>
export type PoolTokenRole = 'base' | 'quote' | 'unknown'

/** Strip CoinGecko `solana_` prefix from a relationship token ID. */
export function extractMintFromTokenId(id?: string | null): string | null {
  if (!id) return null
  return id.startsWith('solana_') ? id.slice('solana_'.length) : id
}

/** Identify whether the target mint sits on the base or quote side of a CoinGecko pool. */
export function getPoolTokenRole(pool: RawPoolItem, mint: string): PoolTokenRole {
  const baseMint = extractMintFromTokenId(pool.relationships?.base_token?.data?.id)
  if (baseMint === mint) return 'base'
  const quoteMint = extractMintFromTokenId(pool.relationships?.quote_token?.data?.id)
  if (quoteMint === mint) return 'quote'
  return 'unknown'
}

/** Extract the USD price specifically for the queried token mint from a CoinGecko pool record. */
export function extractPoolTokenPrice(pool: RawPoolItem, mint: string): number | null {
  const role = getPoolTokenRole(pool, mint)
  if (role === 'base') return toNum(pool.attributes.base_token_price_usd)
  if (role === 'quote') return toNum(pool.attributes.quote_token_price_usd)
  return null
}

/**
 * Filter extreme spoofed-reserve scam pools (for example $1B-$9B reported TVL with <2% daily turnover)
 * while leaving real institutional pools (e.g. $14M SOL/USDC with $65M volume) intact.
 */
export function isSpoofedReservePool(pool: RawPoolItem): boolean {
  const reserveUsd = toNum(pool.attributes.reserve_in_usd) ?? 0
  const volume24h = toNum(pool.attributes.volume_usd?.h24) ?? 0
  return reserveUsd > 25_000_000 && volume24h < reserveUsd * 0.02
}

function comparePoolsByActivity(a: RawPoolItem, b: RawPoolItem): number {
  const volDiff = (toNum(b.attributes.volume_usd?.h24) ?? 0) - (toNum(a.attributes.volume_usd?.h24) ?? 0)
  if (volDiff !== 0) return volDiff
  return (toNum(b.attributes.reserve_in_usd) ?? 0) - (toNum(a.attributes.reserve_in_usd) ?? 0)
}

export interface RankedTokenPools {
  /** Pools selected for forensic scoring, liquidity simulation, and timeframe aggregation. */
  auditPools: RawPoolItem[]
  /** Highest-activity pool where this token appears cleanly. */
  primaryPool: RawPoolItem | null
  /** Highest-activity pool where this token is the base asset (safe for pool-level % delta & MCap). */
  primaryBasePool: RawPoolItem | null
}

/**
 * Sanitize spoofed pools, split base-side vs. quote-side liquidity, and select authoritative
 * markets for any Solana SPL token (including quote-heavy assets such as SOL, USDC, and USDT).
 */
export function sanitizeAndRankTokenPools(
  pools: RawPoolItem[],
  mint: string,
): RankedTokenPools {
  if (pools.length === 0) {
    return { auditPools: [], primaryPool: null, primaryBasePool: null }
  }

  const clean = pools.filter(p => !isSpoofedReservePool(p))
  const working = clean.length > 0 ? clean : pools

  const basePools = working.filter(p => getPoolTokenRole(p, mint) === 'base').sort(comparePoolsByActivity)
  const quotePools = working.filter(p => getPoolTokenRole(p, mint) === 'quote').sort(comparePoolsByActivity)
  const otherPools = working.filter(p => getPoolTokenRole(p, mint) === 'unknown').sort(comparePoolsByActivity)

  const baseVolume24h = basePools.reduce((sum, p) => sum + (toNum(p.attributes.volume_usd?.h24) ?? 0), 0)
  const useBasePriority = basePools.length > 0 && (baseVolume24h >= 50_000 || quotePools.length === 0)

  const ordered = useBasePriority
    ? [...basePools, ...quotePools, ...otherPools]
    : [...quotePools, ...basePools, ...otherPools]

  const auditPools =
    useBasePriority && basePools.length >= 3
      ? basePools
      : ordered

  return {
    auditPools,
    primaryPool: auditPools[0] ?? null,
    primaryBasePool: basePools[0] ?? null,
  }
}

/**
 * Compute trailing 24h percentage change directly from the token's own OHLCV closes
 * when no base-side pool is available (preventing quote-side counterparty deltas from leaking).
 */
export function computeOhlcvChange24h(
  dailyList: ReadonlyArray<ReadonlyArray<number>>,
  hourlyList: ReadonlyArray<ReadonlyArray<number>>,
): number {
  if (dailyList.length >= 2) {
    const latest = dailyList[0]?.[4] ?? 0
    const prev = dailyList[1]?.[4] ?? 0
    if (prev > 0 && latest > 0) return ((latest - prev) / prev) * 100
  }
  if (hourlyList.length >= 2) {
    const latest = hourlyList[0]?.[4] ?? 0
    const prevIdx = Math.min(24, hourlyList.length - 1)
    const prev = hourlyList[prevIdx]?.[4] ?? 0
    if (prev > 0 && latest > 0) return ((latest - prev) / prev) * 100
  }
  return 0
}
