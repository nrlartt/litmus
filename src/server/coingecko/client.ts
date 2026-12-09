import { z } from 'zod'
import { getEnv } from '../env'
import { logUpstream } from '../log'
import { cgBucket, cgLimit } from '../rateLimit'

export type CapabilityState = 'available' | 'restricted' | 'failing'

export type CapabilityKey =
  | 'ping'
  | 'balances'
  | 'tokensMulti'
  | 'tokenInfo'
  | 'tokenOhlcv'
  | 'poolOhlcv'
  | 'topPools'
  | 'trades'
  | 'pnl'
  | 'simplePrice'

export const capabilities: Record<CapabilityKey, CapabilityState> = {
  ping: 'available',
  balances: 'available',
  tokensMulti: 'available',
  tokenInfo: 'available',
  tokenOhlcv: 'available',
  poolOhlcv: 'available',
  topPools: 'available',
  trades: 'available',
  pnl: 'available',
  simplePrice: 'available',
}

export class CoinGeckoError extends Error {
  constructor(
    public readonly status: number,
    public readonly cgCode: number | null,
    message: string,
  ) {
    super(message)
  }
}

function planConfig() {
  const env = getEnv()
  const isPro = env.COINGECKO_PLAN === 'analyst' || env.COINGECKO_PLAN === 'pro'
  const proHeader = 'x-cg-pro-api-key'
  const demoHeader = 'x-cg-demo-api-key'
  return {
    baseUrl: isPro ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3',
    headerName: isPro ? proHeader : demoHeader,
    apiKey: env.COINGECKO_API_KEY,
    plan: env.COINGECKO_PLAN,
  }
}

const RETRYABLE_HTTP = new Set([408, 429, 500, 502, 503, 504])

export async function cgFetch<T>(
  cap: CapabilityKey,
  path: string,
  schema: z.ZodType<T>,
  opts?: { deadlineMs?: number; countCall?: () => void },
): Promise<T> {
  const cfg = planConfig()
  const url = `${cfg.baseUrl}${path}`

  return cgLimit(async () => {
    let lastErr: unknown
    for (let attempt = 0; attempt < 4; attempt++) {
      if (opts?.deadlineMs && Date.now() >= opts.deadlineMs) {
        throw new CoinGeckoError(504, null, `Deadline exceeded before ${path}`)
      }
      await cgBucket.consume(1)
      opts?.countCall?.()

      const remaining = opts?.deadlineMs ? Math.max(500, opts.deadlineMs - Date.now()) : 8000
      const timeoutMs = Math.min(8000, remaining)
      const start = performance.now()

      try {
        const res = await fetch(url, {
          headers: cfg.apiKey ? { [cfg.headerName]: cfg.apiKey } : {},
          signal: AbortSignal.timeout(timeoutMs),
        })
        const ms = performance.now() - start

        if (res.ok) {
          logUpstream({ endpoint: path, status: res.status, ms, cacheHit: false, attempt })
          const raw = await res.json()
          capabilities[cap] = 'available'
          return schema.parse(raw)
        }

        let cgCode: number | null = null
        let msg = `HTTP ${res.status}`
        try {
          const errJson = (await res.json()) as { status?: { error_code?: number; error_message?: string } }
          cgCode = errJson?.status?.error_code ?? null
          if (errJson?.status?.error_message) msg = errJson.status.error_message
        } catch {
          // ignore body parse failures
        }

        logUpstream({ endpoint: path, status: cgCode ?? res.status, ms, cacheHit: false, attempt })

        if (cgCode === 10005 || res.status === 403) {
          capabilities[cap] = 'restricted'
          throw new CoinGeckoError(res.status, cgCode, msg)
        }

        if (res.status === 400 || res.status === 401 || res.status === 404) {
          throw new CoinGeckoError(res.status, cgCode, msg)
        }

        lastErr = new CoinGeckoError(res.status, cgCode, msg)

        if (!RETRYABLE_HTTP.has(res.status) || attempt === 3) {
          capabilities[cap] = 'failing'
          throw lastErr
        }

        const retryAfterRaw = res.headers.get('retry-after')
        let backoffMs = 400 * 2 ** attempt + Math.floor(Math.random() * 250)
        if (retryAfterRaw) {
          const sec = Number(retryAfterRaw)
          if (Number.isFinite(sec) && sec > 0) {
            backoffMs = Math.min(8000, sec * 1000)
          }
        }
        await new Promise(r => setTimeout(r, backoffMs))
      } catch (err) {
        if (err instanceof CoinGeckoError) throw err
        const ms = performance.now() - start
        logUpstream({ endpoint: path, status: 'NET_ERR', ms, cacheHit: false, attempt })
        lastErr = err
        if (attempt === 3) {
          capabilities[cap] = 'failing'
          throw err
        }
        const backoffMs = 400 * 2 ** attempt + Math.floor(Math.random() * 250)
        await new Promise(r => setTimeout(r, backoffMs))
      }
    }
    throw lastErr
  })
}

let lastProbeAt = 0
export async function probeCapabilities(sampleAddress?: string): Promise<Record<CapabilityKey, CapabilityState>> {
  const now = Date.now()
  if (now - lastProbeAt < 10 * 60_000) return { ...capabilities }

  const env = getEnv()
  if (env.effectiveDataMode === 'fixtures' || !env.COINGECKO_API_KEY) {
    lastProbeAt = now
    return { ...capabilities }
  }

  try {
    await cgFetch('ping', '/ping', z.object({ gecko_says: z.string() }))
  } catch {
    capabilities.ping = 'failing'
  }

  if (sampleAddress && (env.COINGECKO_PLAN === 'analyst' || env.COINGECKO_PLAN === 'pro')) {
    try {
      await cgFetch(
        'balances',
        `/onchain/wallets/${sampleAddress}/balances?networks=solana&per_page=1`,
        z.any(),
      )
    } catch {
      // capabilities.balances already updated
    }
  } else if (env.COINGECKO_PLAN === 'demo') {
    capabilities.balances = 'restricted'
    capabilities.tokenOhlcv = 'restricted'
    capabilities.trades = 'restricted'
    capabilities.pnl = 'restricted'
  }

  lastProbeAt = now
  return { ...capabilities }
}
