import { z } from 'zod'
import { getEnv, hasCoinGeckoKey } from '../env'
import { logUpstream } from '../log'
import { cgBucket, cgLimit } from '../rateLimit'

export class CoinGeckoError extends Error {
  constructor(
    public readonly status: number,
    public readonly cgCode: number | null,
    message: string,
  ) {
    super(message)
  }
}

function getClientConfig() {
  const env = getEnv()
  const isPro = env.COINGECKO_PLAN === 'analyst' || env.COINGECKO_PLAN === 'pro'
  const proHeader = 'x-cg-pro-api-key'
  const demoHeader = 'x-cg-demo-api-key'
  const headerName = isPro ? proHeader : demoHeader
  const baseUrl = isPro ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3'
  return { baseUrl, headerName, apiKey: env.COINGECKO_API_KEY }
}

const RETRYABLE_HTTP = new Set([408, 429, 500, 502, 503, 504])

export async function cgFetch<T>(
  path: string,
  schema: z.ZodType<T>,
  opts?: { timeoutMs?: number; allow404?: boolean },
): Promise<T | null> {
  if (!hasCoinGeckoKey()) {
    throw new CoinGeckoError(503, null, 'COINGECKO_API_KEY is not configured')
  }

  const cfg = getClientConfig()
  const url = `${cfg.baseUrl}${path}`

  return cgLimit(async () => {
    let lastErr: unknown
    for (let attempt = 0; attempt < 3; attempt++) {
      await cgBucket.consume(1)
      const start = performance.now()
      try {
        const res = await fetch(url, {
          headers: {
            [cfg.headerName]: cfg.apiKey,
            accept: 'application/json',
          },
          signal: AbortSignal.timeout(opts?.timeoutMs ?? 8000),
          cache: 'no-store',
        })
        const ms = performance.now() - start

        if (res.ok) {
          logUpstream({ endpoint: path.split('?')[0], status: res.status, ms, cacheHit: false, attempt })
          const raw = await res.json()
          return schema.parse(raw)
        }

        if (res.status === 404 && opts?.allow404) {
          logUpstream({ endpoint: path.split('?')[0], status: 404, ms, cacheHit: false, attempt })
          return null
        }

        let cgCode: number | null = null
        let msg = `HTTP ${res.status}`
        try {
          const errJson = (await res.json()) as {
            status?: { error_code?: number; error_message?: string }
          }
          cgCode = errJson?.status?.error_code ?? null
          if (errJson?.status?.error_message) msg = errJson.status.error_message
        } catch {
          // ignore unparseable error body
        }

        logUpstream({
          endpoint: path.split('?')[0],
          status: cgCode ?? res.status,
          ms,
          cacheHit: false,
          attempt,
        })

        if (res.status === 400 || res.status === 401 || res.status === 403 || res.status === 404) {
          throw new CoinGeckoError(res.status, cgCode, msg)
        }

        lastErr = new CoinGeckoError(res.status, cgCode, msg)
        if (!RETRYABLE_HTTP.has(res.status) || attempt === 2) {
          throw lastErr
        }

        const retryAfter = Number(res.headers.get('retry-after'))
        const backoffMs =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(6000, retryAfter * 1000)
            : 350 * 2 ** attempt + Math.floor(Math.random() * 200)
        await new Promise(r => setTimeout(r, backoffMs))
      } catch (err) {
        if (err instanceof CoinGeckoError) throw err
        const ms = performance.now() - start
        logUpstream({ endpoint: path.split('?')[0], status: 'NET_ERR', ms, cacheHit: false, attempt })
        lastErr = err
        if (attempt === 2) throw err
        await new Promise(r => setTimeout(r, 350 * 2 ** attempt))
      }
    }
    throw lastErr
  })
}
