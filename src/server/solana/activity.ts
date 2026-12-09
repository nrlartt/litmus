import { getFreshCache, getStaleCache, setCache } from '../cache'
import { getEnv } from '../env'
import { logUpstream } from '../log'
import { solanaRpc } from './rpc'
import type { Activity } from '@/src/story/types'

interface RawSig {
  signature: string
  slot: number
  err: unknown
  memo: string | null
  blockTime: number | null
}

interface ParsedTxMeta {
  blockTime?: number | null
  meta?: {
    err: unknown
    preTokenBalances?: Array<{ owner?: string; mint: string; uiTokenAmount: { uiAmount: number | null } }>
    postTokenBalances?: Array<{ owner?: string; mint: string; uiTokenAmount: { uiAmount: number | null } }>
  } | null
}

export async function fetchSolanaSignatures(
  address: string,
  opts?: { deadlineMs?: number; countCall?: () => void },
): Promise<{
  rawSigs: RawSig[]
  firstActivityAt: number | null
  firstActivityIsLowerBound: boolean
  lastActivityAt: number | null
}> {
  const key = `rpc:sigs:${address}`
  const hit = await getFreshCache<RawSig[]>(key)
  let rawSigs: RawSig[]

  if (hit) {
    logUpstream({ endpoint: `rpc:getSignaturesForAddress`, status: 200, ms: 0, cacheHit: true, attempt: 0 })
    rawSigs = hit.data
  } else {
    const maxPages = getEnv().SOLANA_MAX_SIGNATURE_PAGES
    const collected: RawSig[] = []
    let before: string | undefined

    try {
      for (let page = 0; page < maxPages; page++) {
        const cfg: { limit: number; commitment: 'finalized'; before?: string } = {
          limit: 1000,
          commitment: 'finalized',
        }
        if (before) cfg.before = before

        const rows = await solanaRpc<RawSig[]>(
          'getSignaturesForAddress',
          [address, cfg],
          opts,
        )
        if (!rows || rows.length === 0) break
        collected.push(...rows)
        if (rows.length < 1000) break
        before = rows[rows.length - 1].signature
      }
      await setCache(key, collected, 600, 6 * 3600)
      rawSigs = collected
    } catch (err) {
      const stale = await getStaleCache<RawSig[]>(key)
      if (stale) rawSigs = stale.data
      else throw err
    }
  }

  const maxScan = getEnv().SOLANA_MAX_SIGNATURE_PAGES * 1000
  const withTimes = rawSigs.filter(s => s.blockTime !== null && s.blockTime !== undefined)
  const lastActivityAt = withTimes.length > 0 ? withTimes[0].blockTime! : null
  const firstActivityAt =
    withTimes.length > 0 ? withTimes[withTimes.length - 1].blockTime! : null

  return {
    rawSigs,
    firstActivityAt,
    firstActivityIsLowerBound: rawSigs.length >= maxScan,
    lastActivityAt,
  }
}

export async function parseSwapsFromRpcFallback(
  address: string,
  rawSigs: RawSig[],
  opts?: { deadlineMs?: number; countCall?: () => void },
): Promise<Activity['trades30d']> {
  const okSigs = rawSigs.filter(s => !s.err).slice(0, 100)
  const trades: NonNullable<Activity['trades30d']> = []

  const results = await Promise.allSettled(
    okSigs.map(sig =>
      solanaRpc<ParsedTxMeta | null>(
        'getTransaction',
        [sig.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }],
        opts,
      ),
    ),
  )

  for (let i = 0; i < results.length; i++) {
    const r = results[i]
    if (r.status !== 'fulfilled' || !r.value?.meta) continue
    const tx = r.value
    const t = tx.blockTime ?? okSigs[i].blockTime
    if (!t) continue

    const pre = new Map<string, number>()
    const post = new Map<string, number>()
    for (const b of tx.meta?.preTokenBalances ?? []) {
      if (b.owner === address) pre.set(b.mint, b.uiTokenAmount.uiAmount ?? 0)
    }
    for (const b of tx.meta?.postTokenBalances ?? []) {
      if (b.owner === address) post.set(b.mint, b.uiTokenAmount.uiAmount ?? 0)
    }

    const decreased: string[] = []
    const increased: string[] = []
    const allMints = new Set([...pre.keys(), ...post.keys()])
    for (const mint of allMints) {
      const delta = (post.get(mint) ?? 0) - (pre.get(mint) ?? 0)
      if (delta < -1e-12) decreased.push(mint)
      else if (delta > 1e-12) increased.push(mint)
    }

    if (decreased.length > 0 && increased.length > 0) {
      trades.push({
        t,
        from: decreased[0],
        to: increased[0],
        usd: null,
        dex: null,
        kind: 'buy',
      })
    }
  }

  return trades
}
