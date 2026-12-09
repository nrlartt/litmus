import { PublicKey } from '@solana/web3.js'
import { writeFileSync } from 'node:fs'
import path from 'node:path'

try {
  process.loadEnvFile('.env')
} catch {
  // .env optional
}

// 10 diverse mid-to-high-cap Solana ecosystem tokens ($1M-$50M liquidity pools)
const MID_CAP_TOKENS = [
  'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', // JUP
  'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', // BONK
  'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', // WIF
  'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3', // PYTH
  'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL', // JTO
  'rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof', // RENDER
  'orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE', // ORCA
  '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R', // RAY
  'hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux', // HNT
  'KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS', // KMNO
]

const EXCHANGE_RE = /binance|coinbase|kraken|okx|bybit|kucoin|gate|mexc|htx|bitget|jupiter|raydium|orca|pool|vault|treasury|program|authority/i

async function main() {
  const { z } = await import('zod')
  const { cgFetch } = await import('../src/server/coingecko/client')
  const { E5PoolsResponseSchema } = await import('../src/server/coingecko/schemas')
  const { fetchTopHoldersE9, fetchWalletBalancesE1 } = await import(
    '../src/server/coingecko/endpoints'
  )
  const { aggregateWallet } = await import('../src/server/aggregate')
  const { buildStory } = await import('../src/story/buildStory')

  const PoolTradesSchema = z.object({
    data: z.array(
      z.object({
        attributes: z.object({
          tx_from_address: z.string(),
          volume_in_usd: z.string().optional(),
        }),
      }),
    ),
  })

  const candSet = new Set<string>()
  const whaleSet = new Set<string>()

  // 1) Collect recent DEX traders across top mid-cap pools (gives active retail/degen/tiny wallets)
  for (const mint of MID_CAP_TOKENS) {
    try {
      const pools = await cgFetch(
        'topPools',
        `/onchain/networks/solana/tokens/${mint}/pools?page=1&sort=h24_volume_usd_liquidity_desc`,
        E5PoolsResponseSchema,
      )
      const topPool = pools.data[0]?.attributes.address
      if (topPool) {
        const trades = await cgFetch(
          'trades',
          `/onchain/networks/solana/pools/${topPool}/trades?trade_volume_in_usd_greater_than=50`,
          PoolTradesSchema,
        )
        for (const tr of trades.data) {
          const addr = tr.attributes.tx_from_address
          try {
            const pk = new PublicKey(addr)
            if (!PublicKey.isOnCurve(pk.toBytes())) continue
          } catch {
            continue
          }
          candSet.add(addr)
        }
      }
    } catch (e) {
      console.warn(`Skipping pool trades for ${mint}:`, (e as Error).message)
    }
  }

  // 2) Also grab tail of top_holders on a couple mints for whale fallback
  for (const mint of MID_CAP_TOKENS.slice(0, 2)) {
    try {
      const res = await fetchTopHoldersE9(mint, 40)
      for (const h of res.data.attributes.holders) {
        if (h.label && EXCHANGE_RE.test(h.label)) continue
        if (h.label !== null) continue
        try {
          const pk = new PublicKey(h.address)
          if (!PublicKey.isOnCurve(pk.toBytes())) continue
        } catch {
          continue
        }
        whaleSet.add(h.address)
      }
    } catch {
      // ignore
    }
  }

  console.log(
    `Collected ${candSet.size} recent DEX trader candidates (+${whaleSet.size} holders). Pre-screening balances...`,
  )

  const poolToEvaluate: string[] = []
  let emptyCandidate: string | null = null
  const cands = Array.from(candSet).slice(0, 60)

  for (const addr of cands) {
    try {
      const bal = await fetchWalletBalancesE1(addr)
      const roughUsd = bal.apiTotalUsd ?? bal.holdings.reduce((s, h) => s + (h.valueUsd ?? 0), 0)
      const count = bal.holdings.length
      if (!emptyCandidate && count >= 1 && count <= 3 && roughUsd > 0 && roughUsd < 500) {
        emptyCandidate = addr
        console.log(`  [EMPTY CAND] ${addr}: $${roughUsd.toFixed(2)} (${count} holdings)`)
      }
      if (count >= 12 && count <= 180 && roughUsd >= 5_000 && roughUsd <= 2_500_000) {
        poolToEvaluate.push(addr)
      }
    } catch {
      // skip
    }
  }

  console.log(`Matched ${poolToEvaluate.length} retail candidates in $5k-$2.5M / 12-180 holdings. Running full aggregate...`)

  const ranked: Array<{
    address: string
    score: number
    totalUsd: number
    tokens: number
    ltCountPct: number
    spamHidden: number
    tx30d: number
    tierCount: number
    verdict: string
    meetsCriteria: boolean
  }> = []

  for (const addr of poolToEvaluate.slice(0, 24)) {
    try {
      const { data } = await aggregateWallet(addr)
      const story = buildStory(data, { now: data.fetchedAt })
      const totalUsd = story.totals.totalUsd.raw ?? 0
      const tokens = story.totals.tokenCount
      const ltPct = story.longTail.countPct.raw ?? 0
      const tx30d = story.activity.tx30d.raw ?? 0
      const spam = story.totals.spamHidden

      const tierPresent = (['surface', 'shallows', 'deep', 'abyss'] as const).filter(
        t => story.tierCounts[t] > 0,
      ).length

      const meetsCriteria =
        tokens >= 15 &&
        tokens <= 120 &&
        totalUsd >= 5_000 &&
        totalUsd <= 2_000_000 &&
        ltPct >= 30 &&
        ltPct <= 80 &&
        tx30d >= 10 &&
        spam >= 1

      // Score favors meeting all criteria + all 4 tiers + balanced long tail
      const score =
        (meetsCriteria ? 1000 : 0) +
        tierPresent * 100 +
        (ltPct >= 30 && ltPct <= 80 ? 80 : 0) +
        (spam >= 1 ? 50 : 0) +
        (tx30d >= 10 ? 40 : 0) +
        Math.min(tokens, 80)

      console.log(
        `  ${addr}: $${Math.round(totalUsd)} | tok=${tokens} | lt=${ltPct.toFixed(1)}% | spam=${spam} | tx30=${tx30d} | tiers=${tierPresent} | ok=${meetsCriteria}`,
      )

      ranked.push({
        address: addr,
        score,
        totalUsd,
        tokens,
        ltCountPct: ltPct,
        spamHidden: spam,
        tx30d,
        tierCount: tierPresent,
        verdict: story.verdict.line,
        meetsCriteria,
      })
    } catch (e) {
      console.warn(`  ${addr} failed:`, (e as Error).message)
    }
  }

  ranked.sort((a, b) => b.score - a.score)
  const top3 = ranked.slice(0, 3)
  console.log('\nTOP 3 FEATURED CANDIDATES:')
  console.log(JSON.stringify(top3, null, 2))
  if (emptyCandidate) {
    console.log('\nREAL TINY/EMPTY CANDIDATE:', emptyCandidate)
  }

  if (top3.length > 0) {
    const out = `export interface FeaturedWalletEntry {
  address: string
  label: string
  note: string
}

// Populated & verified by \`pnpm featured:pick\` against live CoinGecko + Solana RPC data
export const FEATURED_WALLETS: FeaturedWalletEntry[] = ${JSON.stringify(
      top3.map((w, idx) => ({
        address: w.address,
        label: `Featured #${idx + 1}`,
        note: `$${Math.round(w.totalUsd).toLocaleString('en-US')} · ${w.tokens} tokens · ${w.ltCountPct.toFixed(0)}% long tail`,
      })),
      null,
      2,
    )}
`
    writeFileSync(path.join(process.cwd(), 'src', 'config', 'featured.ts'), out, 'utf8')
    console.log('Updated src/config/featured.ts')
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
