import { SOL_MINT } from '@/src/config/mints'
import { filterHoldings } from '@/src/story/spam'
import type { Activity, Holding, StreamEvent, WalletData } from '@/src/story/types'
import {
  fetchSimpleTokenPricesE8,
  fetchTokenInfoE3,
  fetchTokenOhlcvE4,
  fetchTokensMultiE2,
  fetchWalletBalancesE1,
  fetchWalletPnlE7,
  fetchWalletTradesE6,
} from './coingecko/endpoints'
import { capabilities } from './coingecko/client'
import { getEnv } from './env'
import { fetchSolanaSignatures, parseSwapsFromRpcFallback } from './solana/activity'
import { fetchBalancesFromRpcFallback } from './solana/balancesFallback'

export interface AggregateStats {
  cgCalls: number
  rpcCalls: number
  elapsedMs: number
}

export async function aggregateWallet(
  address: string,
  opts?: {
    onEvent?: (ev: StreamEvent) => void
    extraWarnings?: string[]
  },
): Promise<{ data: WalletData; stats: AggregateStats }> {
  const startedAt = Date.now()
  const nowSec = Math.floor(startedAt / 1000)
  const hardDeadline = startedAt + 25_000
  const softDeadline = startedAt + 20_000
  const emit = opts?.onEvent ?? (() => {})

  let cgCalls = 0
  let rpcCalls = 0
  const countCg = () => {
    cgCalls++
  }
  const countRpc = () => {
    rpcCalls++
  }

  const env = getEnv()
  const warnings = [...(opts?.extraWarnings ?? [])]

  emit({ type: 'progress', stage: 'reading', pct: 5, label: 'Reading wallet holdings & activity' })

  const useDemoPath = env.COINGECKO_PLAN === 'demo' || capabilities.balances === 'restricted'

  const balancesPromise = (async (): Promise<{
    holdings: Holding[]
    apiTotalUsd: number | null
    truncated: boolean
    nftCount: number
    balanceSource: 'cg_wallet' | 'rpc'
  }> => {
    if (!useDemoPath) {
      try {
        const res = await fetchWalletBalancesE1(address, {
          deadlineMs: softDeadline,
          countCall: countCg,
        })
        return {
          holdings: res.holdings,
          apiTotalUsd: res.apiTotalUsd,
          truncated: res.truncated,
          nftCount: 0,
          balanceSource: 'cg_wallet',
        }
      } catch (err) {
        if (capabilities.balances !== 'restricted') {
          throw err
        }
      }
    }
    const rpcRes = await fetchBalancesFromRpcFallback(address, {
      deadlineMs: softDeadline,
      countCall: countRpc,
    })
    return {
      holdings: rpcRes.holdings,
      apiTotalUsd: null,
      truncated: false,
      nftCount: rpcRes.nftCount,
      balanceSource: 'rpc',
    }
  })()

  const sigsPromise = fetchSolanaSignatures(address, {
    deadlineMs: softDeadline,
    countCall: countRpc,
  }).catch(() => null)

  const solPricePromise = fetchSimpleTokenPricesE8([SOL_MINT], {
    deadlineMs: softDeadline,
    countCall: countCg,
  }).catch(() => null)

  const [balRes, sigRes, solPriceRes] = await Promise.all([balancesPromise, sigsPromise, solPricePromise])
  const { holdings, apiTotalUsd, truncated, nftCount, balanceSource } = balRes

  const solPriceUsd = solPriceRes?.prices[SOL_MINT] ?? null

  emit({
    type: 'partial',
    key: 'balances',
    summary: { tokens: holdings.length },
  })
  if (sigRes) {
    emit({
      type: 'partial',
      key: 'activity',
      summary: { signatures: sigRes.rawSigs.length },
    })
  }
  emit({ type: 'progress', stage: 'pricing', pct: 40, label: 'Pricing tokens & long tail' })

  // If balances came from RPC fallback, price via E8 simple price first
  if (balanceSource === 'rpc' && holdings.length > 0 && Date.now() < softDeadline) {
    try {
      const e8 = await fetchSimpleTokenPricesE8(
        holdings.map(h => h.mint),
        { deadlineMs: softDeadline, countCall: countCg },
      )
      for (const h of holdings) {
        h.priceUsd = e8.prices[h.mint] ?? h.priceUsd
        h.change24hPct = e8.change24h[h.mint] ?? h.change24hPct
        h.liquidityUsd = e8.reserveUsd[h.mint] ?? h.liquidityUsd
        h.valueUsd = h.priceUsd !== null ? h.amount * h.priceUsd : null
      }
    } catch {
      warnings.push('Token pricing partially unavailable')
    }
  }

  // Sort by value desc and enrich with E2 tokens/multi (batches up to 200 tokens)
  holdings.sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1))
  const e2Targets = holdings.slice(0, 200).map(h => h.mint)
  const topPoolByMint = new Map<string, string>()

  if (e2Targets.length > 0 && Date.now() < softDeadline) {
    try {
      const top20 = e2Targets.slice(0, 20)
      const restTargets = e2Targets.slice(20)
      const [e2Top, e2Rest] = await Promise.all([
        fetchTokensMultiE2(top20, true, { deadlineMs: softDeadline, countCall: countCg }),
        restTargets.length > 0
          ? fetchTokensMultiE2(restTargets, false, { deadlineMs: softDeadline, countCall: countCg })
          : Promise.resolve(new Map()),
      ])

      const mergedE2 = new Map([...e2Top, ...e2Rest])
      for (const h of holdings) {
        const meta = mergedE2.get(h.mint)
        if (!meta) continue
        if (!h.symbol || h.symbol === h.mint.slice(0, 4)) h.symbol = meta.symbol || h.symbol
        if (!h.name || h.name === h.mint.slice(0, 6)) h.name = meta.name || h.name
        h.imageUrl = meta.imageUrl ?? h.imageUrl
        h.coingeckoId = h.coingeckoId ?? meta.coingeckoId
        h.priceUsd = h.priceUsd ?? meta.priceUsd
        if (h.valueUsd === null && h.priceUsd !== null) h.valueUsd = h.amount * h.priceUsd
        h.liquidityUsd = h.liquidityUsd ?? meta.liquidityUsd
        h.volume24hUsd = meta.volume24hUsd
        h.lastTradeAt = meta.lastTradeAt
        h.launchpadCompleted = meta.launchpadCompleted
        if (meta.topPoolAddress) topPoolByMint.set(h.mint, meta.topPoolAddress)
      }
    } catch {
      warnings.push('Token market metadata partially unavailable')
    }
  }

  // Identify non-spam candidates for E3 token info (≤60) & E4 OHLCV (≤8)
  const prelimKept = filterHoldings(holdings).kept.sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1))
  const keptValueSum = prelimKept.reduce((s, h) => s + (h.valueUsd ?? 0), 0)
  if (apiTotalUsd !== null && keptValueSum > 0 && Math.abs(apiTotalUsd - keptValueSum) / Math.max(apiTotalUsd, 1) > 0.05) {
    warnings.push(`API total ($${Math.round(apiTotalUsd).toLocaleString('en-US')}) included filtered spam/dust`)
  }

  const top20Info = prelimKept.slice(0, 20)
  const longTailCandidates = prelimKept
    .slice(20)
    .filter(h => h.liquidityUsd === null || h.liquidityUsd < 250_000)
    .slice(0, 40)
  const e3Targets = Array.from(new Set([...top20Info, ...longTailCandidates].map(h => h.mint))).slice(0, 60)

  const ohlcvDayTargets = prelimKept.filter(h => (h.valueUsd ?? 0) > 0).slice(0, 8)
  const anchorMint = ohlcvDayTargets[0]?.mint ?? null

  emit({ type: 'progress', stage: 'pricing', pct: 60, label: 'Fetching token safety & 30d history' })

  let ohlcvSource: 'cg_token' | 'cg_pool' | 'none' = 'none'
  const holdingsByMint = new Map(holdings.map(h => [h.mint, h]))

  const infoPromise = (async () => {
    if (Date.now() >= softDeadline) return
    await Promise.allSettled(
      e3Targets.map(async mint => {
        if (Date.now() >= softDeadline) return
        const res = await fetchTokenInfoE3(mint, { deadlineMs: softDeadline, countCall: countCg })
        const h = holdingsByMint.get(mint)
        if (res && h) {
          h.info = res.info
          h.imageUrl = h.imageUrl ?? res.imageSmall
        }
      }),
    )
  })()

  const ohlcvPromise = (async () => {
    if (Date.now() >= softDeadline) return
    await Promise.allSettled(
      ohlcvDayTargets.map(async target => {
        if (Date.now() >= softDeadline) return
        const h = holdingsByMint.get(target.mint)
        if (!h) return
        const res = await fetchTokenOhlcvE4(
          h.mint,
          'day',
          31,
          topPoolByMint.get(h.mint) ?? null,
          { deadlineMs: softDeadline, countCall: countCg },
        )
        if (res && res.bars.length > 0) {
          h.daily = res.bars
          ohlcvSource = res.source
        }
      }),
    )

    if (anchorMint && Date.now() < softDeadline) {
      const ah = holdingsByMint.get(anchorMint)
      const hrRes = await fetchTokenOhlcvE4(
        anchorMint,
        'hour',
        24,
        topPoolByMint.get(anchorMint) ?? null,
        { deadlineMs: softDeadline, countCall: countCg },
      )
      if (ah && hrRes && hrRes.bars.length > 0) {
        ah.hourly = hrRes.bars.map(b => ({ t: b.t, c: b.c }))
      }
    }
  })()

  let trades30d: Activity['trades30d'] = null
  let swapSource: Activity['swapSource'] = 'unavailable'
  const tradesPromise = (async () => {
    if (Date.now() >= softDeadline) return
    if (!useDemoPath && capabilities.trades !== 'restricted') {
      try {
        trades30d = await fetchWalletTradesE6(address, nowSec, {
          deadlineMs: softDeadline,
          countCall: countCg,
        })
        swapSource = 'coingecko_trades'
        return
      } catch {
        // fallback to RPC parse if trades restricted
      }
    }
    if (sigRes && sigRes.rawSigs.length > 0 && Date.now() < softDeadline) {
      try {
        trades30d = await parseSwapsFromRpcFallback(address, sigRes.rawSigs, {
          deadlineMs: softDeadline,
          countCall: countRpc,
        })
        swapSource = 'rpc_parse'
      } catch {
        swapSource = 'unavailable'
      }
    }
  })()

  const pnlPromise =
    !useDemoPath && capabilities.pnl !== 'restricted'
      ? fetchWalletPnlE7(address, { deadlineMs: Math.min(softDeadline, hardDeadline), countCall: countCg })
      : Promise.resolve(null)

  const [, , , pnl] = await Promise.all([infoPromise, ohlcvPromise, tradesPromise, pnlPromise])

  emit({ type: 'progress', stage: 'directing', pct: 85, label: 'Directing story' })

  const activity: Activity = {
    signatures: (sigRes?.rawSigs ?? []).map(s => ({ t: s.blockTime ?? null, ok: !s.err })),
    firstActivityAt: sigRes?.firstActivityAt ?? null,
    firstActivityIsLowerBound: sigRes?.firstActivityIsLowerBound ?? false,
    lastActivityAt: sigRes?.lastActivityAt ?? null,
    trades30d,
    swapSource,
  }

  const data: WalletData = {
    address,
    fetchedAt: nowSec,
    network: 'solana',
    solPriceUsd,
    holdings,
    nftCount,
    truncated,
    activity,
    pnl,
    sources: {
      balances: balanceSource,
      ohlcv: ohlcvSource,
      swaps: swapSource,
      plan: env.COINGECKO_PLAN === 'demo' ? 'demo' : 'analyst',
    },
    warnings,
  }

  return {
    data,
    stats: {
      cgCalls,
      rpcCalls,
      elapsedMs: Date.now() - startedAt,
    },
  }
}
