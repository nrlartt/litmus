import type { CopycatTickerAlert, FlagBreakdownItem, PoolSignal } from './types'

const CORE_OR_GENERIC_SYMBOLS = new Set([
  'SOL',
  'WSOL',
  'USDC',
  'USDT',
  'WBTC',
  'WETH',
  'TOKEN',
  'UNKNOWN',
])

/**
 * Strips non-printable or broken glyph fragments from token symbols so
 * marquee tickers and screener rows never render blank badges.
 */
export function sanitizeTokenSymbol(
  symbol: string | null | undefined,
  fallbackName?: string,
): string {
  const clean = (symbol ?? '')
    .replace(/[\u0000-\u001F\u007F-\u009F\uFFFD]/g, '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
  if (clean.length >= 1) return clean.slice(0, 18)

  const fromName = (fallbackName ?? '')
    .split('/')[0]
    ?.replace(/[^\x20-\x7E]/g, '')
    .trim()
  if (fromName && fromName.length >= 1) return fromName.slice(0, 18)

  return 'TOKEN'
}

/**
 * Groups Solana pools by normalized uppercase symbol across distinct token
 * mints to surface copycat or impersonator launches sharing one ticker.
 */
export function detectCopycatTickers(allPools: PoolSignal[]): CopycatTickerAlert[] {
  const dedupByMint = new Map<string, PoolSignal>()
  for (const p of allPools) {
    const existing = dedupByMint.get(p.mint)
    if (!existing || p.volume24h > existing.volume24h) {
      dedupByMint.set(p.mint, p)
    }
  }

  const bySymbol = new Map<
    string,
    { mints: Set<string>; totalVolume24h: number; topMint: string; topVolume: number }
  >()

  for (const p of dedupByMint.values()) {
    const norm = p.symbol.trim().toUpperCase()
    if (norm.length < 2 || CORE_OR_GENERIC_SYMBOLS.has(norm)) continue

    const entry = bySymbol.get(norm) ?? {
      mints: new Set<string>(),
      totalVolume24h: 0,
      topMint: p.mint,
      topVolume: -1,
    }
    entry.mints.add(p.mint)
    entry.totalVolume24h += p.volume24h
    if (p.volume24h > entry.topVolume) {
      entry.topVolume = p.volume24h
      entry.topMint = p.mint
    }
    bySymbol.set(norm, entry)
  }

  const alerts: CopycatTickerAlert[] = []
  for (const [symbol, info] of bySymbol.entries()) {
    if (info.mints.size < 2) continue
    alerts.push({
      symbol,
      mintCount: info.mints.size,
      totalVolume24h: info.totalVolume24h,
      mints: Array.from(info.mints),
      topMint: info.topMint,
    })
  }

  return alerts
    .sort((a, b) => b.mintCount - a.mintCount || b.totalVolume24h - a.totalVolume24h)
    .slice(0, 10)
}

/**
 * Aggregates concrete liquidity and wash-churn risk drivers across all
 * deduplicated Solana pools in the active wire edition.
 */
export function computeFlagBreakdown(
  allPools: PoolSignal[],
  copycats: CopycatTickerAlert[],
): FlagBreakdownItem[] {
  const dedupByMint = new Map<string, PoolSignal>()
  for (const p of allPools) {
    const existing = dedupByMint.get(p.mint)
    if (!existing || p.volume24h > existing.volume24h) {
      dedupByMint.set(p.mint, p)
    }
  }

  const uniquePools = Array.from(dedupByMint.values())
  const denom = Math.max(1, uniquePools.length)
  const cloneSymbols = new Set(copycats.map(c => c.symbol.toUpperCase()))

  let highChurn = 0
  let extremeTurnover = 0
  let thinLiquidity = 0
  let cloneTicker = 0

  for (const p of uniquePools) {
    if (p.txsPerTrader >= 15) highChurn += 1
    if (p.turnover24h >= 20) extremeTurnover += 1
    if (p.reserveUsd < 50_000) thinLiquidity += 1
    if (cloneSymbols.has(p.symbol.trim().toUpperCase())) cloneTicker += 1
  }

  const items: FlagBreakdownItem[] = [
    {
      id: 'high_churn',
      label: 'Circular Churn >= 15x/wallet',
      count: highChurn,
      sharePct: (highChurn / denom) * 100,
    },
    {
      id: 'extreme_turnover',
      label: 'Extreme Vol/Liq >= 20x',
      count: extremeTurnover,
      sharePct: (extremeTurnover / denom) * 100,
    },
    {
      id: 'thin_liquidity',
      label: 'Thin Depth < $50K',
      count: thinLiquidity,
      sharePct: (thinLiquidity / denom) * 100,
    },
    {
      id: 'clone_ticker',
      label: 'Clone Ticker Impersonator',
      count: cloneTicker,
      sharePct: (cloneTicker / denom) * 100,
    },
  ]

  return items.sort((a, b) => b.count - a.count)
}
