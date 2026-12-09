import { sha256 } from '@noble/hashes/sha2.js'

const te = new TextEncoder()

export function hashToUint32(input: string): number {
  const bytes = sha256(te.encode(input))
  return ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0
}

export function addressSeed(address: string): number {
  return hashToUint32(address)
}

export function tokenSeed(address: string, mint: string): number {
  return hashToUint32(`${address}:${mint}`)
}

/** Deterministic sfc32 PRNG matching §8.5 (burns first 15 outputs). */
export function createPrng(seed: number): () => number {
  let a = seed >>> 0
  let b = (seed ^ 0x9e3779b9) >>> 0
  let c = (seed ^ 0x85ebca6b) >>> 0
  let d = (seed ^ 0xc2b2ae35) >>> 0

  const next = () => {
    a >>>= 0
    b >>>= 0
    c >>>= 0
    d >>>= 0
    let t = (a + b) | 0
    a = b ^ (b >>> 9)
    b = (c + (c << 3)) | 0
    c = (c << 21) | (c >>> 11)
    d = (d + 1) | 0
    t = (t + d) | 0
    c = (c + t) | 0
    return (t >>> 0) / 4294967296
  }

  for (let i = 0; i < 15; i++) next()
  return next
}
