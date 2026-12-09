import { NATIVE_SOL_SYSTEM_ADDRESS, SOL_MINT } from '@/src/config/mints'
import { createHash } from 'node:crypto'
import { dedupeInFlight, getFreshCache, getStaleCache, setCache } from '../cache'
import { getEnv } from '../env'
import { logUpstream } from '../log'
import { cgFetch } from './client'
import {
  E1BalancesResponseSchema,
  E2MultiResponseSchema,
  E3InfoResponseSchema,
  E4OhlcvResponseSchema,
  E5PoolsResponseSchema,
  E6TradesResponseSchema,
  E7PnlResponseSchema,
  E8SimplePriceResponseSchema,
  E9TopHoldersResponseSchema,
  parseDecimal,
} from './schemas'
import type { Holding } from '@/src/story/types'

async function cachedCg<T>(
  key: string,
  ttlSec: number,
  staleSec: number,
  fetcher: () => Promise<T>,
  endpointLabel: string,
): Promise<T> {
  const hit = await getFreshCache<T>(key)
  if (hit) {
    logUpstream({ endpoint: endpointLabel, status: 200, ms: 0, cacheHit: true, attempt: 0 })
    return hit.data
  }
  return dedupeInFlight(key, async () => {
    try {
      const data = await fetcher()
      await setCache(key, data, ttlSec, staleSec)
      return data
    } catch (err) {
      const stale = await getStaleCache<T>(key)
      if (stale) return stale.data
      throw err
    }
  })
}

export interface WalletBalancesResult {
  holdings: Holding[]
  apiTotalUsd: number | null
  totalHoldings: number
  truncated: boolean
}

export async function fetchWalletBalancesE1(
  address: string,
  opts?: { deadlineMs?: number; countCall?: () => void },
): Promise<WalletBalancesResult> {
  const allRows: Array<import('zod').infer<typeof import('./schemas').E1BalanceItemSchema>> = []
  let apiTotalUsd: number | null = null
  let totalHoldings = 0

  for (let page = 1; page <= 10; page++) {
    const cacheKey = `cg:balances:${address}:${page}`
    const path = `/onchain/wallets/${address}/balances?networks=solana&sort=value_usd_desc&per_page=100&page=${page}`
    const res = await cachedCg(
      cacheKey,
      120,
      3600,
      () => cgFetch('balances', path, E1BalancesResponseSchema, opts),
      path,
    )
    const attrs = res.data.attributes
    if (page === 1) {
      apiTotalUsd = parseDecimal(attrs.total_value_usd)
      totalHoldings = attrs.total_holdings
    }
    allRows.push(...attrs.balances)
    if (attrs.balances.length < 100 || page * 100 >= totalHoldings) break
  }

  const byMint = new Map<string, Holding>()
  for (const row of allRows) {
    const isNative =
      row.token_type === 'native' || row.address === NATIVE_SOL_SYSTEM_ADDRESS
    const mint = isNative ? SOL_MINT : row.address
    const decimals = row.decimals ?? 0
    const parsedBal = parseDecimal(row.balance)
    const rawBal = parseDecimal(row.balance_raw)
    const amount =
      parsedBal !== null
        ? parsedBal
        : rawBal !== null
          ? rawBal / 10 ** decimals
          : 0
    if (!Number.isFinite(amount) || amount <= 0) continue

    const priceUsd = parseDecimal(row.price_usd)
    const valueUsd = parseDecimal(row.value_usd) ?? (priceUsd !== null ? amount * priceUsd : null)
    const change24hPct = parseDecimal(row.h24_price_change_percentage)
    const liquidityUsd = parseDecimal(row.total_reserve_in_usd)

    const existing = byMint.get(mint)
    if (existing) {
      existing.amount += amount
      existing.isNative = existing.isNative || isNative
      if (valueUsd !== null) existing.valueUsd = (existing.valueUsd ?? 0) + valueUsd
      if (liquidityUsd !== null) existing.liquidityUsd = Math.max(existing.liquidityUsd ?? 0, liquidityUsd)
    } else {
      byMint.set(mint, {
        mint,
        isNative,
        symbol: row.symbol || (isNative ? 'SOL' : mint.slice(0, 4)),
        name: row.name || (isNative ? 'Solana' : row.symbol || mint.slice(0, 6)),
        decimals,
        amount,
        priceUsd,
        valueUsd,
        change24hPct,
        liquidityUsd,
        coingeckoId: row.coingecko_coin_id ?? (isNative ? 'solana' : null),
        imageUrl: null,
        volume24hUsd: null,
        lastTradeAt: null,
        launchpadCompleted: null,
      })
    }
  }

  return {
    holdings: Array.from(byMint.values()),
    apiTotalUsd,
    totalHoldings,
    truncated: totalHoldings > 1000,
  }
}

export interface TokenMultiEnrichment {
  address: string
  name: string
  symbol: string
  imageUrl: string | null
  coingeckoId: string | null
  priceUsd: number | null
  liquidityUsd: number | null
  volume24hUsd: number | null
  lastTradeAt: number | null
  launchpadCompleted: boolean | null
  topPoolAddress: string | null
}

export async function fetchTokensMultiE2(
  addresses: string[],
  includeTopPools: boolean,
  opts?: { deadlineMs?: number; countCall?: () => void },
): Promise<Map<string, TokenMultiEnrichment>> {
  const result = new Map<string, TokenMultiEnrichment>()
  if (addresses.length === 0) return result

  const batchSize = getEnv().COINGECKO_PLAN === 'demo' ? 30 : 50
  const chunks: string[][] = []
  for (let i = 0; i < addresses.length; i += batchSize) {
    chunks.push(addresses.slice(i, i + batchSize))
  }

  for (const chunk of chunks.slice(0, 4)) {
    const sorted = [...chunk].sort()
    const addrHash = createHash('sha256')
      .update(`${includeTopPools ? 'p:' : ''}${sorted.join(',')}`)
      .digest('hex')
      .slice(0, 16)
    const path = `/onchain/networks/solana/tokens/multi/${sorted.join(',')}${includeTopPools ? '?include=top_pools' : ''}`

    const res = await cachedCg(
      `cg:multi:${addrHash}`,
      300,
      3600,
      () => cgFetch('tokensMulti', path, E2MultiResponseSchema, opts),
      path,
    )

    for (const item of res.data) {
      const a = item.attributes
      const rawPoolId = item.relationships?.top_pools?.data?.[0]?.id ?? null
      const topPoolAddress = rawPoolId ? rawPoolId.replace(/^solana_/, '') : null
      const lastTradeRaw = parseDecimal(a.last_trade_timestamp)
      result.set(a.address, {
        address: a.address,
        name: a.name ?? '',
        symbol: a.symbol ?? '',
        imageUrl: a.image_url ?? null,
        coingeckoId: a.coingecko_coin_id ?? null,
        priceUsd: parseDecimal(a.price_usd),
        liquidityUsd: parseDecimal(a.total_reserve_in_usd),
        volume24hUsd: parseDecimal(a.volume_usd?.h24),
        lastTradeAt: lastTradeRaw !== null ? Math.floor(lastTradeRaw) : null,
        launchpadCompleted: a.launchpad_details?.completed ?? null,
        topPoolAddress,
      })
    }
  }

  return result
}

export async function fetchTokenInfoE3(
  mint: string,
  opts?: { deadlineMs?: number; countCall?: () => void },
): Promise<{ info: NonNullable<Holding['info']>; imageSmall: string | null } | null> {
  const path = `/onchain/networks/solana/tokens/${mint}/info`
  try {
    const res = await cachedCg(
      `cg:info:${mint}`,
      86_400,
      7 * 86_400,
      () => cgFetch('tokenInfo', path, E3InfoResponseSchema, opts),
      path,
    )
    const a = res.data.attributes
    const honeypot =
      a.is_honeypot === 'yes' || a.is_honeypot === 'no' ? a.is_honeypot : 'unknown'
    return {
      info: {
        gtScore: a.gt_score ?? null,
        gtVerified: a.gt_verified ?? null,
        mintAuthority:
          a.mint_authority === 'yes' ? true : a.mint_authority === 'no' ? false : null,
        freezeAuthority:
          a.freeze_authority === 'yes' ? true : a.freeze_authority === 'no' ? false : null,
        honeypot,
        nsfw: Boolean(a.is_nsfw),
        holders: a.holders?.count ?? null,
        top10Pct: parseDecimal(a.holders?.distribution_percentage?.top_10),
        categories: a.categories ?? [],
      },
      imageSmall: a.image?.small ?? null,
    }
  } catch {
    return null
  }
}

export async function fetchTokenOhlcvE4(
  mint: string,
  timeframe: 'day' | 'hour',
  limit: number,
  topPoolAddress: string | null,
  opts?: { deadlineMs?: number; countCall?: () => void },
): Promise<{
  bars: Array<{ t: number; c: number; h: number; l: number; v: number }>
  source: 'cg_token' | 'cg_pool'
} | null> {
  const cacheKey = `cg:ohlcv:${mint}:${timeframe}:${limit}`
  const path = `/onchain/networks/solana/tokens/${mint}/ohlcv/${timeframe}?limit=${limit}&currency=usd&include_empty_intervals=true`

  const mapBars = (list: Array<[number, number, number, number, number, number]>) =>
    [...list]
      .sort((a, b) => a[0] - b[0])
      .map(([t, , h, l, c, v]) => ({ t, h, l, c, v }))

  // First try token OHLCV on Analyst/Pro
  if (getEnv().COINGECKO_PLAN !== 'demo') {
    try {
      const res = await cachedCg(
        cacheKey,
        3600,
        86_400,
        () => cgFetch('tokenOhlcv', path, E4OhlcvResponseSchema, opts),
        path,
      )
      return { bars: mapBars(res.data.attributes.ohlcv_list), source: 'cg_token' }
    } catch {
      // Fall through to pool OHLCV
    }
  }

  // Fallback: top pool -> pool OHLCV
  try {
    let pool = topPoolAddress
    if (!pool) {
      const poolsPath = `/onchain/networks/solana/tokens/${mint}/pools?page=1&sort=h24_volume_usd_liquidity_desc`
      const poolsRes = await cachedCg(
        `cg:pools:${mint}`,
        3600,
        86_400,
        () => cgFetch('topPools', poolsPath, E5PoolsResponseSchema, opts),
        poolsPath,
      )
      pool = poolsRes.data[0]?.attributes.address ?? null
    }
    if (!pool) return null

    const poolOhlcvPath = `/onchain/networks/solana/pools/${pool}/ohlcv/${timeframe}?limit=${limit}&currency=usd&token=${mint}&include_empty_intervals=true`
    const poolRes = await cachedCg(
      `cg:ohlcv:pool:${mint}:${timeframe}:${limit}`,
      3600,
      86_400,
      () => cgFetch('poolOhlcv', poolOhlcvPath, E4OhlcvResponseSchema, opts),
      poolOhlcvPath,
    )
    return { bars: mapBars(poolRes.data.attributes.ohlcv_list), source: 'cg_pool' }
  } catch {
    return null
  }
}

export async function fetchWalletTradesE6(
  address: string,
  nowSec: number,
  opts?: { deadlineMs?: number; countCall?: () => void },
): Promise<
  Array<{
    t: number
    from: string
    to: string
    usd: number | null
    dex: string | null
    kind: 'buy' | 'sell'
  }>
> {
  const fromDate = new Date((nowSec - 30 * 86400) * 1000).toISOString().slice(0, 10)
  const toDate = new Date(nowSec * 1000).toISOString().slice(0, 10)
  const rows: Array<{
    t: number
    from: string
    to: string
    usd: number | null
    dex: string | null
    kind: 'buy' | 'sell'
  }> = []

  let cursor: string | null = null
  for (let page = 0; page < 5; page++) {
    const qs: string = `from=${fromDate}&to=${toDate}&per_page=300&include_anomalous=false${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
    const path: string = `/onchain/networks/solana/wallets/${address}/trades?${qs}`
    const cacheKey: string = `cg:trades:${address}:${fromDate}:${toDate}:${cursor ?? '0'}`
    const res: import('zod').infer<typeof E6TradesResponseSchema> = await cachedCg(
      cacheKey,
      600,
      6 * 3600,
      () => cgFetch('trades', path, E6TradesResponseSchema, opts),
      path,
    )

    for (const item of res.data) {
      const a = item.attributes
      if (a.is_anomalous) continue
      const tsMs = Date.parse(a.block_timestamp)
      if (!Number.isFinite(tsMs)) continue
      rows.push({
        t: Math.floor(tsMs / 1000),
        from: a.from_token_address,
        to: a.to_token_address,
        usd: parseDecimal(a.volume_in_usd),
        dex: a.pool_dex ?? null,
        kind: a.kind === 'sell' ? 'sell' : 'buy',
      })
    }

    cursor = res.meta?.next_cursor ?? null
    if (!cursor || res.data.length === 0) break
  }

  return rows
}

export async function fetchWalletPnlE7(
  address: string,
  opts?: { deadlineMs?: number; countCall?: () => void },
): Promise<{ realizedUsd: number | null; unrealizedUsd: number | null } | null> {
  const path = `/onchain/wallets/${address}/pnl?networks=solana&sort=realized_pnl_usd_desc&per_page=100`
  try {
    const res = await cachedCg(
      `cg:pnl:${address}`,
      600,
      6 * 3600,
      () => cgFetch('pnl', path, E7PnlResponseSchema, opts),
      path,
    )
    const a = res.data.attributes
    return {
      realizedUsd: parseDecimal(a.total_realized_pnl_usd),
      unrealizedUsd: parseDecimal(a.total_unrealized_pnl_usd),
    }
  } catch {
    return null
  }
}

export async function fetchSimpleTokenPricesE8(
  addresses: string[],
  opts?: { deadlineMs?: number; countCall?: () => void },
): Promise<{
  prices: Record<string, number | null>
  change24h: Record<string, number | null>
  reserveUsd: Record<string, number | null>
}> {
  const prices: Record<string, number | null> = {}
  const change24h: Record<string, number | null> = {}
  const reserveUsd: Record<string, number | null> = {}
  if (addresses.length === 0) return { prices, change24h, reserveUsd }

  const cap = getEnv().COINGECKO_PLAN === 'demo' ? 30 : 100
  for (let i = 0; i < addresses.length; i += cap) {
    const chunk = addresses.slice(i, i + cap)
    const isSolOnly = chunk.length === 1 && chunk[0] === SOL_MINT
    const path = `/onchain/simple/networks/solana/token_price/${chunk.join(',')}?include_24hr_price_change=true&include_total_reserve_in_usd=true&include_market_cap=true&mcap_fdv_fallback=true`
    const key = isSolOnly
      ? 'cg:price:sol'
      : `cg:price:${createHash('sha256').update(chunk.join(',')).digest('hex').slice(0, 16)}`

    const res = await cachedCg(
      key,
      60,
      3600,
      () => cgFetch('simplePrice', path, E8SimplePriceResponseSchema, opts),
      path,
    )
    const a = res.data.attributes
    for (const addr of chunk) {
      prices[addr] = parseDecimal(a.token_prices[addr])
      change24h[addr] = parseDecimal(a.h24_price_change_percentage[addr])
      reserveUsd[addr] = parseDecimal(a.total_reserve_in_usd[addr])
    }
  }

  return { prices, change24h, reserveUsd }
}

export async function fetchTopHoldersE9(mint: string, limit = 40) {
  const path = `/onchain/networks/solana/tokens/${mint}/top_holders?holders=${limit}`
  return cgFetch('ping', path, E9TopHoldersResponseSchema)
}
