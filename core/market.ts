export interface Tree {
  mint: string
  symbol: string
  /** The indexed launch-curve venue, never inferred from a ticker or mint suffix. */
  venue: string
  /** Token-side reserves summed across CoinGecko-indexed pools, in USD. */
  liquidity: number | null
  /** Creation time of the observed launch pool, in Unix seconds. */
  created: number
  /** USD observations in the first hour after days 7, 14, 21 and 28. */
  weeks: (number | null)[]
  day7: number | null
}

export interface Hour {
  /** Start of a completed UTC hour in Unix seconds. */
  at: number
  open: number
  close: number
  volume: number
}

export interface MarketData {
  asOf: number
  trees: Tree[]
  hourly: Hour[]
  /** The indexed WSOL/USDC pool address behind the candles. */
  pool: string
  /** Distinct addresses in one page of pools created in the past 24 hours. */
  newPools24h: number | null
  coverage: string
}

export const HOUR = 3_600
export const DAY = 24 * HOUR
export const WEEK = 7 * DAY

export function reserve(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : null
}

export function observedRings(
  created: number, asOf: number, liquidity: number | null, previous?: (number | null)[],
) {
  const weeks = Array.from({length: 4}, (_, i) => previous?.[i] ?? null)
  const age = asOf - created
  const index = Math.floor(age / WEEK) - 1
  if (index >= 0 && index < weeks.length && age % WEEK < HOUR && weeks[index] === null) {
    weeks[index] = liquidity
  }
  return weeks
}

export function completedHours(candles: unknown[], asOf: number): Hour[] {
  const end = Math.floor(asOf / HOUR) * HOUR
  const hours = new Map<number, Hour>()
  for (const c of candles) {
    if (!Array.isArray(c)) continue
    const [at, open, , , close, volume] = c.map(reserve)
    if (at == null || open == null || close == null || volume == null || open <= 0 || close <= 0) continue
    if (at < end - DAY || at >= end || at % HOUR !== 0) continue
    hours.set(at, {at, open, close, volume})
  }
  return [...hours.values()].sort((a, b) => a.at - b.at)
}
