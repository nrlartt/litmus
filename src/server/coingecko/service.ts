import { isValidSolanaMint, toNum } from '@/src/lib/forensics/format'
import {
  buildWireNarrative,
  computePoolQuickIntegrity,
  computeTokenDossier,
  computeWalletRiskReport,
} from '@/src/lib/forensics/scoring'
import {
  computeFlagBreakdown,
  detectCopycatTickers,
  sanitizeTokenSymbol,
} from '@/src/lib/forensics/wireSignals'
import type {
  CategoryFlow,
  PoolSignal,
  SearchTokenResult,
  TimeframeSnapshot,
  TokenDossier,
  TreasurySummary,
  WalletHoldingInput,
  WalletRiskReport,
  WireEdition,
} from '@/src/lib/forensics/types'
import { z } from 'zod'
import { dedupeInFlight, getFreshCache, getStaleCache, setCache } from '../cache'
import { verifySplMintOnChain } from '../solana/mintRpc'
import { cgFetch, CoinGeckoError } from './client'
import {
  CategoriesResponseSchema,
  HoldersChartResponseSchema,
  PoolsListResponseSchema,
  PublicTreasuryResponseSchema,
  SolCoinResponseSchema,
  TokenInfoResponseSchema,
  TokenMarketResponseSchema,
  TokenOhlcvResponseSchema,
  TokenTradesResponseSchema,
  TopHoldersResponseSchema,
  WalletBalancesResponseSchema,
} from './schemas'
import {
  computeOhlcvChange24h,
  extractPoolTokenPrice,
  getPoolTokenRole,
  isSpoofedReservePool,
  sanitizeAndRankTokenPools,
} from './poolSelection'

export class TokenNotFoundError extends Error {}
export class InvalidMintError extends Error {}

const CORE_OR_STABLE_MINTS = new Set([
  '11111111111111111111111111111111',
  'So11111111111111111111111111111111111111112',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo',
  'USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA',
])

const SKIP_BASE_MINTS = new Set([
  'So11111111111111111111111111111111111111112',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
])

const TRACKED_CATEGORY_IDS = new Set([
  'solana-ecosystem',
  'solana-meme-coins',
  'artificial-intelligence',
  'depin',
  'real-world-assets-rwa',
  'decentralized-finance-defi',
  'liquid-staking-tokens',
])

function extractMint(tokenRelId: string | null | undefined): string {
  if (!tokenRelId) return ''
  return tokenRelId.startsWith('solana_') ? tokenRelId.slice('solana_'.length) : tokenRelId
}

function buildTokenMetaMap(included: z.infer<typeof PoolsListResponseSchema>['included']) {
  const map = new Map<string, { symbol: string; name: string; imageUrl: string | null }>()
  for (const item of included) {
    if (item.type !== 'token') continue
    const mint = item.attributes.address || extractMint(item.id)
    if (!mint) continue
    map.set(mint, {
      symbol: item.attributes.symbol || 'TOKEN',
      name: item.attributes.name || item.attributes.symbol || 'Solana Token',
      imageUrl: item.attributes.image_url ?? null,
    })
  }
  return map
}

function normalizePoolSignals(
  res: z.infer<typeof PoolsListResponseSchema> | null,
  category: 'trending' | 'volume' | 'rwa' | 'new',
): PoolSignal[] {
  if (!res) return []
  const metaMap = buildTokenMetaMap(res.included)
  const out: PoolSignal[] = []

  for (const p of res.data) {
    if (isSpoofedReservePool(p)) continue
    const mint = extractMint(p.relationships?.base_token?.data?.id)
    if (!mint || (category !== 'rwa' && SKIP_BASE_MINTS.has(mint))) continue

    const a = p.attributes
    const meta = metaMap.get(mint)
    const fallbackSym = a.name.split('/')[0]?.trim() || 'TOKEN'
    const tx24 = a.transactions?.h24

    const signal = computePoolQuickIntegrity({
      mint,
      poolAddress: a.address,
      name: a.name,
      symbol: sanitizeTokenSymbol(meta?.symbol, fallbackSym),
      imageUrl: meta?.imageUrl ?? null,
      dexId: p.relationships?.dex?.data?.id ?? 'solana-dex',
      category,
      priceUsd: toNum(a.base_token_price_usd) ?? 0,
      priceChange24h: toNum(a.price_change_percentage?.h24) ?? 0,
      volume24h: toNum(a.volume_usd?.h24) ?? 0,
      reserveUsd: toNum(a.reserve_in_usd) ?? 0,
      fdvUsd: toNum(a.fdv_usd),
      marketCapUsd: toNum(a.market_cap_usd),
      buys24h: tx24?.buys ?? 0,
      sells24h: tx24?.sells ?? 0,
      buyers24h: tx24?.buyers ?? 0,
      sellers24h: tx24?.sellers ?? 0,
      uniqueTraders24h: tx24?.unique_traders ?? 0,
      poolCreatedAt: a.pool_created_at ?? null,
    })
    out.push(signal)
  }

  return out
}

function aggregateTimeframes(
  pools: z.infer<typeof PoolsListResponseSchema>['data'],
  mint: string,
): TimeframeSnapshot[] {
  const keys: Array<{ key: TimeframeSnapshot['window']; label: string }> = [
    { key: 'm5', label: '5m' },
    { key: 'm15', label: '15m' },
    { key: 'h1', label: '1h' },
    { key: 'h6', label: '6h' },
    { key: 'h24', label: '24h' },
  ]
  const topBasePool = [...pools]
    .filter(p => getPoolTokenRole(p, mint) === 'base')
    .sort(
      (a, b) => (toNum(b.attributes.volume_usd?.h24) ?? 0) - (toNum(a.attributes.volume_usd?.h24) ?? 0),
    )[0]

  return keys.map(({ key, label }) => {
    let buys = 0
    let sells = 0
    let buyers = 0
    let sellers = 0
    let uniqueTraders = 0
    let volumeUsd = 0

    for (const p of pools) {
      const tx = p.attributes.transactions?.[key]
      buys += tx?.buys ?? 0
      sells += tx?.sells ?? 0
      buyers += tx?.buyers ?? 0
      sellers += tx?.sellers ?? 0
      uniqueTraders += tx?.unique_traders ?? 0
      volumeUsd += toNum(p.attributes.volume_usd?.[key]) ?? 0
    }

    const totalTxs = buys + sells
    const txsPerTrader = uniqueTraders > 0 ? totalTxs / uniqueTraders : totalTxs > 0 ? 1 : 0
    const priceChangePct = topBasePool
      ? toNum(topBasePool.attributes.price_change_percentage?.[key])
      : null

    return {
      window: key,
      label,
      buys,
      sells,
      buyers,
      sellers,
      uniqueTraders,
      volumeUsd,
      priceChangePct,
      txsPerTrader,
    }
  })
}

export async function getMarketWire(options?: { forceRefresh?: boolean }): Promise<WireEdition> {
  const cacheKey = 'litmus:wire:v5'
  const fresh = await getFreshCache<WireEdition>(cacheKey)
  if (fresh) {
    const ageMs = Date.now() - Date.parse(fresh.data.asOf)
    if (!options?.forceRefresh || (Number.isFinite(ageMs) && ageMs < 15_000)) {
      return fresh.data
    }
  }

  try {
    return await dedupeInFlight(cacheKey, async () => {
      const [
        volumeRes1,
        volumeRes2,
        txRes1,
        txRes2,
        reserveRes1,
        trendingRes1,
        trendingRes2,
        newPoolsRes1,
        newPoolsRes2,
        rwaRes1,
        rwaRes2,
        treasuryRes,
        categoriesRes,
        solRes,
      ] = await Promise.all([
        cgFetch(
          '/onchain/pools/megafilter?networks=solana&include=base_token,quote_token,dex&sort=h24_volume_usd_desc&page=1',
          PoolsListResponseSchema,
          { timeoutMs: 9000 },
        ),
        cgFetch(
          '/onchain/pools/megafilter?networks=solana&include=base_token,quote_token,dex&sort=h24_volume_usd_desc&page=2',
          PoolsListResponseSchema,
          { timeoutMs: 9000 },
        ).catch(() => null),
        cgFetch(
          '/onchain/pools/megafilter?networks=solana&include=base_token,quote_token,dex&sort=h24_tx_count_desc&page=1',
          PoolsListResponseSchema,
          { timeoutMs: 9000 },
        ).catch(() => null),
        cgFetch(
          '/onchain/pools/megafilter?networks=solana&include=base_token,quote_token,dex&sort=h24_tx_count_desc&page=2',
          PoolsListResponseSchema,
          { timeoutMs: 9000 },
        ).catch(() => null),
        cgFetch(
          '/onchain/pools/megafilter?networks=solana&include=base_token,quote_token,dex&sort=reserve_in_usd_desc&min_h24_volume_usd=250000&page=1',
          PoolsListResponseSchema,
          { timeoutMs: 9000 },
        ).catch(() => null),
        cgFetch(
          '/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex&duration=24h&page=1',
          PoolsListResponseSchema,
          { timeoutMs: 9000 },
        ).catch(() => null),
        cgFetch(
          '/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex&duration=24h&page=2',
          PoolsListResponseSchema,
          { timeoutMs: 9000 },
        ).catch(() => null),
        cgFetch(
          '/onchain/networks/solana/new_pools?include=base_token,quote_token,dex&page=1',
          PoolsListResponseSchema,
          { timeoutMs: 9000 },
        ).catch(() => null),
        cgFetch(
          '/onchain/networks/solana/new_pools?include=base_token,quote_token,dex&page=2',
          PoolsListResponseSchema,
          { timeoutMs: 9000 },
        ).catch(() => null),
        cgFetch(
          '/onchain/pools/megafilter?networks=solana&quote_token_preset=rwa_stock&include=base_token,quote_token,dex&page=1',
          PoolsListResponseSchema,
          { timeoutMs: 9000 },
        ).catch(() => null),
        cgFetch(
          '/onchain/pools/megafilter?networks=solana&quote_token_preset=rwa_stock&include=base_token,quote_token,dex&page=2',
          PoolsListResponseSchema,
          { timeoutMs: 9000 },
        ).catch(() => null),
        cgFetch('/companies/public_treasury/solana', PublicTreasuryResponseSchema, {
          timeoutMs: 8000,
        }).catch(() => null),
        cgFetch('/coins/categories?order=market_cap_desc', CategoriesResponseSchema, {
          timeoutMs: 8000,
        }).catch(() => null),
        cgFetch(
          '/coins/solana?localization=false&tickers=false&community_data=false&developer_data=false',
          SolCoinResponseSchema,
          { timeoutMs: 8000 },
        ).catch(() => null),
      ])

      const allSpotSignals = [
        ...normalizePoolSignals(volumeRes1, 'volume'),
        ...normalizePoolSignals(volumeRes2, 'volume'),
        ...normalizePoolSignals(txRes1, 'volume'),
        ...normalizePoolSignals(txRes2, 'volume'),
        ...normalizePoolSignals(reserveRes1, 'volume'),
        ...normalizePoolSignals(trendingRes1, 'trending'),
        ...normalizePoolSignals(trendingRes2, 'trending'),
      ]
      const rawNewSignals = [
        ...normalizePoolSignals(newPoolsRes1, 'new'),
        ...normalizePoolSignals(newPoolsRes2, 'new'),
      ]
      const rwaRaw = [
        ...normalizePoolSignals(rwaRes1, 'rwa'),
        ...normalizePoolSignals(rwaRes2, 'rwa'),
      ]

      const byMint = new Map<string, PoolSignal>()
      for (const item of allSpotSignals) {
        const existing = byMint.get(item.mint)
        if (
          !existing ||
          item.volume24h > existing.volume24h ||
          (item.volume24h === existing.volume24h && item.reserveUsd > existing.reserveUsd)
        ) {
          byMint.set(item.mint, item)
        }
      }

      const pools = Array.from(byMint.values())
        .filter(p => p.volume24h > 500 || p.reserveUsd > 1000)
        .sort((a, b) => b.volume24h - a.volume24h)
        .slice(0, 120)

      const newByMint = new Map<string, PoolSignal>()
      for (const item of rawNewSignals) {
        const existing = newByMint.get(item.mint)
        if (
          !existing ||
          item.volume24h > existing.volume24h ||
          (item.volume24h === existing.volume24h && item.reserveUsd > existing.reserveUsd)
        ) {
          newByMint.set(item.mint, item)
        }
      }

      const newPools = Array.from(newByMint.values())
        .filter(p => p.volume24h > 100 || p.reserveUsd > 500)
        .sort((a, b) => b.volume24h - a.volume24h)
        .slice(0, 40)

      const rwaByMint = new Map<string, PoolSignal>()
      const rwaByPool = new Map<string, PoolSignal>()
      for (const r of rwaRaw) {
        if (!rwaByPool.has(r.poolAddress)) rwaByPool.set(r.poolAddress, r)
      }
      for (const r of rwaByPool.values()) {
        const existing = rwaByMint.get(r.mint)
        if (!existing || r.volume24h > existing.volume24h) {
          rwaByMint.set(r.mint, r)
        }
      }
      const rwaPools = Array.from(rwaByMint.values())
        .sort((a, b) => b.volume24h - a.volume24h)
        .slice(0, 30)

      const combinedSignals = [...pools, ...newPools]
      const copycatTickers = detectCopycatTickers(combinedSignals)
      const flagBreakdown = computeFlagBreakdown(combinedSignals, copycatTickers)

      const treasury: TreasurySummary | null = treasuryRes
        ? {
            totalHoldingsSol: treasuryRes.total_holdings,
            totalValueUsd: treasuryRes.total_value_usd,
            supplyDominancePct: treasuryRes.market_cap_dominance,
            companies: treasuryRes.companies.slice(0, 6).map(c => ({
              name: c.name,
              symbol: c.symbol,
              country: c.country,
              holdings: c.total_holdings,
              currentValueUsd: c.total_current_value_usd,
              supplySharePct: c.percentage_of_total_supply,
            })),
          }
        : null

      const categories: CategoryFlow[] = (categoriesRes ?? [])
        .filter(c => TRACKED_CATEGORY_IDS.has(c.id))
        .map(c => ({
          id: c.id,
          name: c.name,
          marketCapUsd: c.market_cap ?? 0,
          volume24hUsd: c.volume_24h ?? 0,
          change24hPct: c.market_cap_change_24h ?? 0,
        }))
        .filter(c => c.volume24hUsd > 0 || c.change24hPct !== 0)
        .sort((a, b) => b.change24hPct - a.change24hPct)

      const solSpot = {
        priceUsd: solRes?.market_data?.current_price?.usd ?? 0,
        change24h: solRes?.market_data?.price_change_percentage_24h ?? 0,
        marketCapUsd: solRes?.market_data?.market_cap?.usd ?? 0,
      }

      const edition: WireEdition = {
        asOf: new Date().toISOString(),
        solSpot,
        summary: buildWireNarrative(pools, rwaPools, treasury),
        pools,
        newPools,
        rwaPools,
        copycatTickers,
        flagBreakdown,
        treasury,
        categories,
      }

      await setCache(cacheKey, edition, 120, 600)
      return edition
    })
  } catch (err) {
    const stale = await getStaleCache<WireEdition>(cacheKey)
    if (stale) return stale.data
    throw err
  }
}

export async function getTokenDossier(mint: string): Promise<TokenDossier> {
  const cleanMint = mint.trim()
  if (!isValidSolanaMint(cleanMint)) {
    throw new InvalidMintError('Invalid Solana SPL mint address')
  }

  const cacheKey = `litmus:token:v4:${cleanMint}`
  const fresh = await getFreshCache<TokenDossier>(cacheKey)
  if (fresh) return fresh.data

  try {
    return await dedupeInFlight(cacheKey, async () => {
      const [
        tokenMarketRes,
        infoRes,
        holdersChartRes,
        dailyOhlcvRes,
        tradesRes,
        topHoldersRes,
        poolsRes,
        onChain,
      ] = await Promise.all([
        cgFetch(`/onchain/networks/solana/tokens/${cleanMint}`, TokenMarketResponseSchema, {
          allow404: true,
        }).catch(() => null),
        cgFetch(`/onchain/networks/solana/tokens/${cleanMint}/info`, TokenInfoResponseSchema, {
          allow404: true,
        }),
        cgFetch(
          `/onchain/networks/solana/tokens/${cleanMint}/holders_chart?days=30`,
          HoldersChartResponseSchema,
          { allow404: true },
        ).catch(() => null),
        cgFetch(
          `/onchain/networks/solana/tokens/${cleanMint}/ohlcv/day?limit=30`,
          TokenOhlcvResponseSchema,
          { allow404: true },
        ).catch(() => null),
        cgFetch(`/onchain/networks/solana/tokens/${cleanMint}/trades`, TokenTradesResponseSchema, {
          allow404: true,
        }).catch(() => null),
        cgFetch(
          `/onchain/networks/solana/tokens/${cleanMint}/top_holders?holders=20`,
          TopHoldersResponseSchema,
          { allow404: true },
        ).catch(() => null),
        cgFetch(`/onchain/networks/solana/tokens/${cleanMint}/pools?page=1`, PoolsListResponseSchema, {
          allow404: true,
        }),
        verifySplMintOnChain(cleanMint),
      ])

      const poolsRaw = poolsRes?.data ?? []
      if (!infoRes && !tokenMarketRes && poolsRaw.length === 0) {
        throw new TokenNotFoundError(`No Solana market data found for ${cleanMint}`)
      }

      const dailyList = dailyOhlcvRes?.data?.attributes?.ohlcv_list ?? []
      let hourlyList: Array<[number, number, number, number, number, number]> = []
      if (dailyList.length < 4) {
        const hourlyRes = await cgFetch(
          `/onchain/networks/solana/tokens/${cleanMint}/ohlcv/hour?limit=48`,
          TokenOhlcvResponseSchema,
          { allow404: true },
        ).catch(() => null)
        hourlyList = hourlyRes?.data?.attributes?.ohlcv_list ?? []
      }

      const tokenMarketAttr = tokenMarketRes?.data?.attributes
      const infoAttr = infoRes?.data?.attributes
      const { auditPools, primaryPool, primaryBasePool } = sanitizeAndRankTokenPools(
        poolsRaw,
        cleanMint,
      )

      const poolPrice = primaryPool ? extractPoolTokenPrice(primaryPool, cleanMint) : null
      const priceUsd =
        toNum(tokenMarketAttr?.price_usd) ??
        poolPrice ??
        (dailyList.length > 0 ? dailyList[0][4] : 0)

      const priceChange24h =
        (primaryBasePool ? toNum(primaryBasePool.attributes.price_change_percentage?.h24) : null) ??
        computeOhlcvChange24h(dailyList, hourlyList)

      const marketCapUsd =
        toNum(tokenMarketAttr?.market_cap_usd) ??
        (primaryBasePool ? toNum(primaryBasePool.attributes.market_cap_usd) : null)

      const fdvUsd =
        toNum(tokenMarketAttr?.fdv_usd) ??
        (primaryBasePool ? toNum(primaryBasePool.attributes.fdv_usd) : null)

      const dist = infoAttr?.holders?.distribution_percentage
      const basePoolSym = primaryBasePool?.attributes.name.split('/')[0]?.trim()
      const rawName =
        infoAttr?.name || tokenMarketAttr?.name || basePoolSym || cleanMint.slice(0, 6)
      const rawSymbol =
        infoAttr?.symbol ||
        tokenMarketAttr?.symbol ||
        basePoolSym ||
        rawName.slice(0, 6).toUpperCase()

      const dossier = computeTokenDossier({
        asOf: new Date().toISOString(),
        mint: cleanMint,
        symbol: rawSymbol,
        name: rawName,
        imageUrl: infoAttr?.image_url ?? tokenMarketAttr?.image_url ?? null,
        coingeckoCoinId: infoAttr?.coingecko_coin_id ?? tokenMarketAttr?.coingecko_coin_id ?? null,
        priceUsd,
        priceChange24h,
        marketCapUsd,
        fdvUsd,
        holderCount: infoAttr?.holders?.count ?? null,
        distribution: {
          top10Pct: toNum(dist?.top_10),
          pct11to20: toNum(dist?.['11_20']),
          pct21to40: toNum(dist?.['21_40']),
          restPct: toNum(dist?.rest),
        },
        devHoldingPct: toNum(infoAttr?.developer_holding_percentage),
        gtScore: toNum(infoAttr?.gt_score),
        gtDetails: infoAttr?.gt_score_details ?? null,
        links: {
          website: infoAttr?.websites?.[0] ?? null,
          twitter: infoAttr?.twitter_handle ?? null,
        },
        dailyOhlcv: dailyList.map(c => ({ ts: c[0] * 1000, close: c[4], volumeUsd: c[5] })),
        hourlyOhlcv: hourlyList.map(c => ({ ts: c[0] * 1000, close: c[4], volumeUsd: c[5] })),
        holdersSeries: (holdersChartRes?.data?.attributes?.token_holders_list ?? []).map(([d, count]) => ({
          ts: Date.parse(d),
          holders: count,
        })),
        trades: (tradesRes?.data ?? []).map(t => ({
          txHash: t.attributes.tx_hash,
          timestamp: t.attributes.block_timestamp,
          kind: t.attributes.kind,
          volumeUsd: toNum(t.attributes.volume_in_usd) ?? 0,
          dex: t.attributes.pool_dex ?? 'solana-dex',
          wallet: t.attributes.tx_from_address ?? '',
          isAnomalous: Boolean(t.attributes.is_anomalous),
        })),
        topHolders: (topHoldersRes?.data?.attributes?.holders ?? []).map(h => ({
          rank: h.rank,
          address: h.address,
          label: h.label ?? null,
          percentage: toNum(h.percentage) ?? 0,
          valueUsd: toNum(h.value),
        })),
        pools: auditPools.map(p => {
          const a = p.attributes
          const tx = a.transactions?.h24
          const isBase = getPoolTokenRole(p, cleanMint) === 'base'
          return {
            address: a.address,
            name: a.name,
            dexId: p.relationships?.dex?.data?.id ?? 'solana-dex',
            reserveUsd: toNum(a.reserve_in_usd) ?? 0,
            volume24h: toNum(a.volume_usd?.h24) ?? 0,
            buys24h: tx?.buys ?? 0,
            sells24h: tx?.sells ?? 0,
            uniqueTraders24h: tx?.unique_traders ?? 0,
            priceUsd: extractPoolTokenPrice(p, cleanMint) ?? priceUsd,
            priceChange24h: isBase ? (toNum(a.price_change_percentage?.h24) ?? 0) : priceChange24h,
            fdvUsd: isBase ? toNum(a.fdv_usd) : fdvUsd,
            marketCapUsd: isBase ? toNum(a.market_cap_usd) : marketCapUsd,
          }
        }),
        windows: aggregateTimeframes(auditPools, cleanMint),
        onChain,
      })

      await setCache(cacheKey, dossier, 90, 600)
      return dossier
    })
  } catch (err) {
    if (err instanceof TokenNotFoundError || err instanceof InvalidMintError) {
      throw err
    }
    if (err instanceof CoinGeckoError && err.status === 404) {
      throw new TokenNotFoundError(`No Solana market data found for ${cleanMint}`)
    }
    const stale = await getStaleCache<TokenDossier>(cacheKey)
    if (stale) return stale.data
    throw err
  }
}

export async function getWalletRiskReport(address: string): Promise<WalletRiskReport> {
  const cleanAddr = address.trim()
  if (!isValidSolanaMint(cleanAddr)) {
    throw new InvalidMintError('Invalid Solana wallet address')
  }

  const cacheKey = `litmus:wallet:v2:${cleanAddr}`
  const fresh = await getFreshCache<WalletRiskReport>(cacheKey)
  if (fresh) return fresh.data

  try {
    return await dedupeInFlight(cacheKey, async () => {
      const balRes = await cgFetch(
        `/onchain/wallets/${cleanAddr}/balances?networks=solana&per_page=20`,
        WalletBalancesResponseSchema,
        { timeoutMs: 9000, allow404: true },
      )

      const attr = balRes?.data?.attributes
      const balances = (attr?.balances ?? []).filter(b => {
        const val = toNum(b.value_usd) ?? 0
        const amt = toNum(b.balance) ?? 0
        return val > 0.01 || amt > 0
      })

      // Audit top 6 non-core SPL holdings via live pools endpoint in parallel
      const candidates = balances
        .filter(b => !CORE_OR_STABLE_MINTS.has(b.address) && (toNum(b.value_usd) ?? 0) >= 1)
        .sort((a, b) => (toNum(b.value_usd) ?? 0) - (toNum(a.value_usd) ?? 0))
        .slice(0, 6)

      const poolByMint = new Map<string, PoolSignal>()
      await Promise.all(
        candidates.map(async c => {
          const pRes = await cgFetch(
            `/onchain/networks/solana/tokens/${c.address}/pools?page=1`,
            PoolsListResponseSchema,
            { allow404: true, timeoutMs: 6000 },
          ).catch(() => null)
          const { auditPools, primaryPool: topPool } = sanitizeAndRankTokenPools(
            pRes?.data ?? [],
            c.address,
          )
          if (!topPool) return
          const a = topPool.attributes
          const tx24 = a.transactions?.h24
          const isBase = getPoolTokenRole(topPool, c.address) === 'base'
          const totalReserve = auditPools.reduce(
            (s, item) => s + (toNum(item.attributes.reserve_in_usd) ?? 0),
            0,
          )
          const totalVol = auditPools.reduce(
            (s, item) => s + (toNum(item.attributes.volume_usd?.h24) ?? 0),
            0,
          )
          const signal = computePoolQuickIntegrity({
            mint: c.address,
            poolAddress: a.address,
            name: a.name,
            symbol: c.symbol || (isBase ? a.name.split('/')[0]?.trim() : null) || 'TOKEN',
            imageUrl: null,
            dexId: topPool.relationships?.dex?.data?.id ?? 'solana-dex',
            category: 'volume',
            priceUsd: extractPoolTokenPrice(topPool, c.address) ?? (toNum(c.price_usd) ?? 0),
            priceChange24h:
              (isBase ? toNum(a.price_change_percentage?.h24) : null) ??
              (toNum(c.h24_price_change_percentage) ?? 0),
            volume24h: totalVol,
            reserveUsd: totalReserve,
            fdvUsd: isBase ? toNum(a.fdv_usd) : null,
            marketCapUsd: isBase ? toNum(a.market_cap_usd) : null,
            buys24h: tx24?.buys ?? 0,
            sells24h: tx24?.sells ?? 0,
            buyers24h: tx24?.buyers ?? 0,
            sellers24h: tx24?.sellers ?? 0,
            uniqueTraders24h: tx24?.unique_traders ?? 0,
            poolCreatedAt: a.pool_created_at ?? null,
          })
          poolByMint.set(c.address, signal)
        }),
      )

      const items: WalletHoldingInput[] = balances.map(b => {
        const isNativeOrStable = CORE_OR_STABLE_MINTS.has(b.address) || b.token_type === 'native'
        return {
          mint: b.address,
          symbol: b.symbol || b.name || 'TOKEN',
          name: b.name || b.symbol || 'Solana Asset',
          balance: toNum(b.balance) ?? 0,
          priceUsd: toNum(b.price_usd) ?? 0,
          valueUsd: toNum(b.value_usd) ?? 0,
          priceChange24h: toNum(b.h24_price_change_percentage),
          totalReserveUsd: toNum(b.total_reserve_in_usd),
          isNativeOrStable,
          poolSignal: poolByMint.get(b.address) ?? null,
        }
      })

      const report = computeWalletRiskReport({
        address: cleanAddr,
        asOf: new Date().toISOString(),
        reportedTotalUsd: toNum(attr?.total_value_usd) ?? 0,
        holdingsCount: attr?.total_holdings ?? items.length,
        items,
      })

      await setCache(cacheKey, report, 90, 600)
      return report
    })
  } catch (err) {
    if (err instanceof InvalidMintError) throw err
    const stale = await getStaleCache<WalletRiskReport>(cacheKey)
    if (stale) return stale.data
    throw err
  }
}

export async function searchSolanaTokens(query: string): Promise<SearchTokenResult[]> {
  const q = query.trim()
  if (!q) return []

  if (isValidSolanaMint(q)) {
    const [tokenMarketRes, poolsRes] = await Promise.all([
      cgFetch(`/onchain/networks/solana/tokens/${q}`, TokenMarketResponseSchema, {
        allow404: true,
        timeoutMs: 6000,
      }).catch(() => null),
      cgFetch(
        `/onchain/networks/solana/tokens/${q}/pools?include=base_token,dex&page=1`,
        PoolsListResponseSchema,
        { allow404: true, timeoutMs: 6000 },
      ).catch(() => null),
    ])
    const tokenAttr = tokenMarketRes?.data?.attributes
    const { primaryPool: first, primaryBasePool } = sanitizeAndRankTokenPools(
      poolsRes?.data ?? [],
      q,
    )
    if (first || tokenAttr) {
      const fallbackBaseSym = primaryBasePool?.attributes.name.split('/')[0]?.trim()
      const sym = tokenAttr?.symbol || fallbackBaseSym || q.slice(0, 6)
      const name = tokenAttr?.name || sym
      const price =
        toNum(tokenAttr?.price_usd) ?? (first ? extractPoolTokenPrice(first, q) : null) ?? 0
      return [
        {
          mint: q,
          poolAddress: first?.attributes.address ?? q,
          symbol: sym,
          name,
          imageUrl: tokenAttr?.image_url ?? null,
          priceUsd: price,
          volume24h:
            (first ? toNum(first.attributes.volume_usd?.h24) : null) ??
            toNum(tokenAttr?.volume_usd?.h24) ??
            0,
          reserveUsd:
            (first ? toNum(first.attributes.reserve_in_usd) : null) ??
            toNum(tokenAttr?.total_reserve_in_usd) ??
            0,
          dexId: first?.relationships?.dex?.data?.id ?? 'solana-dex',
        },
      ]
    }
  }

  const cacheKey = `litmus:search:${q.toLowerCase()}`
  const fresh = await getFreshCache<SearchTokenResult[]>(cacheKey)
  if (fresh) return fresh.data

  const res = await cgFetch(
    `/onchain/search/pools?query=${encodeURIComponent(q)}&network=solana&include=base_token,dex&page=1`,
    PoolsListResponseSchema,
    { allow404: true, timeoutMs: 6000 },
  )

  if (!res) return []
  const metaMap = buildTokenMetaMap(res.included)
  const seen = new Map<string, SearchTokenResult>()

  for (const p of res.data) {
    if (isSpoofedReservePool(p)) continue
    const mint = extractMint(p.relationships?.base_token?.data?.id)
    if (!mint) continue
    const reserveUsd = toNum(p.attributes.reserve_in_usd) ?? 0
    const volume24h = toNum(p.attributes.volume_usd?.h24) ?? 0
    const existing = seen.get(mint)
    if (!existing || reserveUsd > existing.reserveUsd) {
      const meta = metaMap.get(mint)
      const fallbackSym = p.attributes.name.split('/')[0]?.trim() || mint.slice(0, 5)
      seen.set(mint, {
        mint,
        poolAddress: p.attributes.address,
        symbol: meta?.symbol ?? fallbackSym,
        name: meta?.name ?? fallbackSym,
        imageUrl: meta?.imageUrl ?? null,
        priceUsd: toNum(p.attributes.base_token_price_usd) ?? 0,
        volume24h,
        reserveUsd,
        dexId: p.relationships?.dex?.data?.id ?? 'solana-dex',
      })
    }
  }

  const results = Array.from(seen.values())
    .sort((a, b) => b.volume24h - a.volume24h)
    .slice(0, 10)

  await setCache(cacheKey, results, 60, 300)
  return results
}
