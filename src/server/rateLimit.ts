import pLimit from 'p-limit'
import { getEnv } from './env'

export class TokenBucket {
  private tokens: number
  private lastRefill: number
  private readonly refillPerMs: number

  constructor(
    private readonly capacity: number,
    refillPerSec: number,
  ) {
    this.tokens = capacity
    this.lastRefill = Date.now()
    this.refillPerMs = refillPerSec / 1000
  }

  private refill(): void {
    const now = Date.now()
    const elapsed = Math.max(0, now - this.lastRefill)
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerMs)
    this.lastRefill = now
  }

  async consume(cost = 1): Promise<void> {
    while (true) {
      this.refill()
      if (this.tokens >= cost) {
        this.tokens -= cost
        return
      }
      const needed = cost - this.tokens
      const waitMs = Math.max(15, Math.ceil(needed / this.refillPerMs))
      await new Promise(resolve => setTimeout(resolve, waitMs))
    }
  }
}

class SlidingWindowLimiter {
  private hits = new Map<string, number[]>()

  check(key: string, maxRequests: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now()
    const cutoff = now - windowMs
    const prev = (this.hits.get(key) ?? []).filter(t => t > cutoff)

    if (prev.length >= maxRequests) {
      const oldest = prev[0]
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000))
      this.hits.set(key, prev)
      return { allowed: false, retryAfterSec }
    }

    prev.push(now)
    this.hits.set(key, prev)
    if (this.hits.size > 5000) {
      for (const [k, times] of this.hits) {
        if (times.length === 0 || times[times.length - 1] <= cutoff) {
          this.hits.delete(k)
        }
      }
    }
    return { allowed: true, retryAfterSec: 0 }
  }
}

const env = getEnv()

export const cgBucket = new TokenBucket(Math.min(env.COINGECKO_RPM, 400), env.COINGECKO_RPM / 60)
export const cgLimit = pLimit(env.COINGECKO_CONCURRENCY)

export const rpcBucket = new TokenBucket(10, 10)
export const rpcLimit = pLimit(env.SOLANA_RPC_CONCURRENCY)

const ipLimiter = new SlidingWindowLimiter()
const refreshLimiter = new SlidingWindowLimiter()

export function checkStoryIpLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  return ipLimiter.check(ip, getEnv().PER_IP_STORY_RPM, 60_000)
}

export function checkAddressRefreshLimit(address: string): { allowed: boolean; retryAfterSec: number } {
  return refreshLimiter.check(address, 1, 60_000)
}
