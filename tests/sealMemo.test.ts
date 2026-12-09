import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildSealMemo, buildXShareUrl, getSolscanUrl, parseSealMemo } from '@/src/solana/sealMemo'
import { buildStory } from '@/src/story/buildStory'
import type { WalletData } from '@/src/story/types'

describe('sealMemo & share URL helpers', () => {
  const raw = JSON.parse(
    readFileSync(path.join(process.cwd(), 'fixtures', 'wallet-degen.json'), 'utf8'),
  ) as WalletData
  const story = buildStory(raw, { now: raw.fetchedAt })

  it('produces ASCII <= 200-byte v1 memo that parses cleanly', () => {
    const memo = buildSealMemo(story)
    expect(Buffer.byteLength(memo, 'utf8')).toBeLessThanOrEqual(200)
    expect(/^[\x20-\x7E]+$/.test(memo)).toBe(true)

    const parsed = parseSealMemo(memo)
    expect(parsed).not.toBeNull()
    expect(parsed?.address).toBe(story.address)
    expect(parsed?.hash32).toBe(story.hash.slice(0, 32))
    expect(parsed?.verdictId).toBe(story.verdict.id)
    expect(parsed?.tokenCount).toBe(story.totals.tokenCount)
  })

  it('formats devnet & mainnet Solscan URLs and X intent URL <= 200 char text', () => {
    expect(getSolscanUrl('abc123', 'devnet')).toBe('https://solscan.io/tx/abc123?cluster=devnet')
    expect(getSolscanUrl('abc123', 'mainnet-beta')).toBe('https://solscan.io/tx/abc123')

    const shareUrl = buildXShareUrl({ story, pageUrl: `https://example.com/w/${story.address}` })
    const parsedUrl = new URL(shareUrl)
    expect(parsedUrl.origin + parsedUrl.pathname).toBe('https://x.com/intent/post')
    const textParam = parsedUrl.searchParams.get('text') ?? ''
    expect(textParam.length).toBeLessThanOrEqual(200)
    expect(textParam).toContain('@coingecko_api')
    expect(textParam).toContain('#LongTail')
  })
})
