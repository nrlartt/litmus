import type { StoryJSON } from '@/src/story/types'

export type SolanaCluster = 'devnet' | 'mainnet-beta'

export const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'

export interface ParsedSealMemo {
  version: string
  address: string
  hash32: string
  date: string
  verdictId: string
  tokenCount: number
  longTailPct: number
}

/**
 * Formats an ASCII SPL Memo payload guaranteed <= 200 bytes (§16.2).
 * Example: wallet-portrait:v1|w=7xKX...(44)|h=3f9a...(32)|d=2026-12-14|v=R06|n=143|lt=62
 */
export function buildSealMemo(story: StoryJSON): string {
  const dateStr = new Date(story.generatedAt * 1000).toISOString().slice(0, 10)
  const hash32 = story.hash.slice(0, 32)
  const ltRounded = Math.round(story.longTail.countPct.raw ?? 0)
  return `wallet-portrait:v1|w=${story.address}|h=${hash32}|d=${dateStr}|v=${story.verdict.id}|n=${story.totals.tokenCount}|lt=${ltRounded}`
}

/**
 * Parses a Wallet Portrait v1 SPL Memo payload back into structured fields.
 */
export function parseSealMemo(memo: string): ParsedSealMemo | null {
  if (!memo.startsWith('wallet-portrait:v1|')) return null
  const fields: Record<string, string> = {}
  for (const part of memo.split('|').slice(1)) {
    const eq = part.indexOf('=')
    if (eq <= 0) continue
    fields[part.slice(0, eq)] = part.slice(eq + 1)
  }
  if (!fields.w || !fields.h || !fields.d || !fields.v) return null
  return {
    version: 'v1',
    address: fields.w,
    hash32: fields.h,
    date: fields.d,
    verdictId: fields.v,
    tokenCount: Number(fields.n ?? 0),
    longTailPct: Number(fields.lt ?? 0),
  }
}

export function getSolscanUrl(sig: string, cluster: SolanaCluster): string {
  const base = `https://solscan.io/tx/${encodeURIComponent(sig)}`
  return cluster === 'devnet' ? `${base}?cluster=devnet` : base
}

export function buildXShareUrl(params: {
  story: StoryJSON
  pageUrl: string
}): string {
  const { story, pageUrl } = params
  const prefix = `My Solana wallet as a film: ${story.verdict.line} ${story.longTail.countPct.display} of my tokens live below the surface. Made with Wallet Portrait, data by @coingecko_api #LongTail`
  const clipped = prefix.length <= 200 ? prefix : `${prefix.slice(0, 197)}...`
  return `https://x.com/intent/post?text=${encodeURIComponent(clipped)}&url=${encodeURIComponent(pageUrl)}`
}
