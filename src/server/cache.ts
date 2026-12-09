import { Redis } from '@upstash/redis'
import { LRUCache } from 'lru-cache'
import { getEnv } from './env'

interface CacheEnvelope<T> {
  data: T
  storedAt: number
  expiresAt: number
  staleUntil: number
  bytes: number
}

const lru = new LRUCache<string, CacheEnvelope<unknown>>({
  max: 2000,
  maxSize: 64 * 1024 * 1024,
  sizeCalculation: entry => Math.max(64, entry.bytes),
})

const inFlight = new Map<string, Promise<unknown>>()

let cacheHits = 0
let cacheMisses = 0
let redisClient: Redis | null | undefined

function getRedis(): Redis | null {
  if (redisClient !== undefined) return redisClient
  const env = getEnv()
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    redisClient = new Redis({
      url: env.UPSTASH_REDIS_REST_URL,
      token: env.UPSTASH_REDIS_REST_TOKEN,
    })
  } else {
    redisClient = null
  }
  return redisClient
}

export async function getFreshCache<T>(key: string): Promise<{ data: T; storedAt: number } | null> {
  const now = Date.now()
  const hit = lru.get(key) as CacheEnvelope<T> | undefined
  if (hit && now <= hit.expiresAt) {
    cacheHits++
    return { data: hit.data, storedAt: hit.storedAt }
  }

  const redis = getRedis()
  if (redis) {
    try {
      const remote = await redis.get<CacheEnvelope<T>>(key)
      if (remote && now <= remote.expiresAt) {
        lru.set(key, remote as CacheEnvelope<unknown>)
        cacheHits++
        return { data: remote.data, storedAt: remote.storedAt }
      }
      if (remote && now <= remote.staleUntil) {
        lru.set(key, remote as CacheEnvelope<unknown>)
      }
    } catch {
      // Redis fallback error is non-fatal
    }
  }

  cacheMisses++
  return null
}

export async function getStaleCache<T>(key: string): Promise<{ data: T; storedAt: number } | null> {
  const now = Date.now()
  const hit = lru.get(key) as CacheEnvelope<T> | undefined
  if (hit && now <= hit.staleUntil) {
    return { data: hit.data, storedAt: hit.storedAt }
  }

  const redis = getRedis()
  if (redis) {
    try {
      const remote = await redis.get<CacheEnvelope<T>>(key)
      if (remote && now <= remote.staleUntil) {
        lru.set(key, remote as CacheEnvelope<unknown>)
        return { data: remote.data, storedAt: remote.storedAt }
      }
    } catch {
      // Ignore redis read error
    }
  }

  return null
}

export async function setCache<T>(
  key: string,
  data: T,
  ttlSec: number,
  staleWindowSec: number,
): Promise<void> {
  const now = Date.now()
  let bytes = 256
  try {
    bytes = JSON.stringify(data).length
  } catch {
    bytes = 1024
  }

  const envelope: CacheEnvelope<T> = {
    data,
    storedAt: now,
    expiresAt: now + ttlSec * 1000,
    staleUntil: now + staleWindowSec * 1000,
    bytes,
  }

  lru.set(key, envelope as CacheEnvelope<unknown>)

  const redis = getRedis()
  if (redis) {
    try {
      await redis.set(key, envelope, { ex: staleWindowSec })
    } catch {
      // Non-fatal
    }
  }
}

export async function dedupeInFlight<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlight.get(key) as Promise<T> | undefined
  if (existing) return existing

  const p = fn().finally(() => {
    inFlight.delete(key)
  })
  inFlight.set(key, p)
  return p
}

export function getCacheStats(): { size: number; hits: number; misses: number } {
  return {
    size: lru.size,
    hits: cacheHits,
    misses: cacheMisses,
  }
}
