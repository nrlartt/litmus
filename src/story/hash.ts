import { sha256 } from '@noble/hashes/sha2.js'
import type { StoryJSON } from './types'

const te = new TextEncoder()

function roundSig(n: number): number {
  if (n === 0 || !Number.isFinite(n)) return 0
  return Number(n.toPrecision(6))
}

function canonicalizeValue(val: unknown, key?: string): unknown {
  if (key === 'hash' || key === 'generatedAt') return undefined
  if (val === null) return null
  if (typeof val === 'number') return roundSig(val)
  if (typeof val === 'string' || typeof val === 'boolean') return val
  if (Array.isArray(val)) return val.map(v => canonicalizeValue(v))
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>
    // Detect Num struct { raw, display } or strip display strings per §8.7
    const keys = Object.keys(obj).sort()
    const out: Record<string, unknown> = {}
    for (const k of keys) {
      if (k === 'display') continue
      if (key === 'meta' && k === 'stale') continue
      const c = canonicalizeValue(obj[k], k)
      if (c !== undefined) out[k] = c
    }
    return out
  }
  return undefined
}

export function canonicalStoryString(story: Omit<StoryJSON, 'hash'> | StoryJSON): string {
  return JSON.stringify(canonicalizeValue(story))
}

export function computeStoryHash(story: Omit<StoryJSON, 'hash'> | StoryJSON): string {
  const canonical = canonicalStoryString(story)
  const digest = sha256(te.encode(canonical))
  return Array.from(digest)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
}
