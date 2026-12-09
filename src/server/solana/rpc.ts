import { getEnv } from '../env'
import { logUpstream } from '../log'
import { rpcBucket, rpcLimit } from '../rateLimit'

export class SolanaRpcError extends Error {
  constructor(message: string) {
    super(message)
  }
}

export async function solanaRpc<T>(
  method: string,
  params: unknown[],
  opts?: { deadlineMs?: number; countCall?: () => void },
): Promise<T> {
  const url = getEnv().SOLANA_RPC_URL
  return rpcLimit(async () => {
    let lastErr: unknown
    for (let attempt = 0; attempt < 4; attempt++) {
      if (opts?.deadlineMs && Date.now() >= opts.deadlineMs) {
        throw new SolanaRpcError(`Deadline exceeded before RPC ${method}`)
      }
      await rpcBucket.consume(1)
      opts?.countCall?.()

      const remaining = opts?.deadlineMs ? Math.max(500, opts.deadlineMs - Date.now()) : 8000
      const timeoutMs = Math.min(8000, remaining)
      const start = performance.now()

      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
          signal: AbortSignal.timeout(timeoutMs),
        })
        const ms = performance.now() - start

        if (!res.ok) {
          logUpstream({ endpoint: `rpc:${method}`, status: res.status, ms, cacheHit: false, attempt })
          if ((res.status === 429 || res.status >= 500) && attempt < 3) {
            const backoff = 400 * 2 ** attempt + Math.floor(Math.random() * 250)
            await new Promise(r => setTimeout(r, backoff))
            continue
          }
          throw new SolanaRpcError(`RPC ${method} HTTP ${res.status}`)
        }

        const payload = (await res.json()) as { result?: T; error?: { code: number; message: string } }
        if (payload.error) {
          logUpstream({
            endpoint: `rpc:${method}`,
            status: payload.error.code,
            ms,
            cacheHit: false,
            attempt,
          })
          throw new SolanaRpcError(`RPC ${method} error: ${payload.error.message}`)
        }

        logUpstream({ endpoint: `rpc:${method}`, status: 200, ms, cacheHit: false, attempt })
        return payload.result as T
      } catch (err) {
        if (err instanceof SolanaRpcError) {
          lastErr = err
          if (attempt === 3) throw err
        } else {
          lastErr = err
          const ms = performance.now() - start
          logUpstream({ endpoint: `rpc:${method}`, status: 'NET_ERR', ms, cacheHit: false, attempt })
          if (attempt === 3) throw err
          const backoff = 400 * 2 ** attempt + Math.floor(Math.random() * 250)
          await new Promise(r => setTimeout(r, backoff))
        }
      }
    }
    throw lastErr
  })
}
