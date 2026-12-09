import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ATTRIBUTION_SHORT, COLORS } from '@/src/config/constants'
import { getFreshCache } from '@/src/server/cache'
import { getEnv } from '@/src/server/env'
import { buildStory } from '@/src/story/buildStory'
import { formatAddressShort } from '@/src/story/format'
import type { StoryJSON, WalletData } from '@/src/story/types'

export const runtime = 'nodejs'

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

async function resolveOgStory(address: string): Promise<StoryJSON | null> {
  if (!BASE58_RE.test(address)) return null
  const env = getEnv()

  if (env.effectiveDataMode === 'fixtures') {
    const dir = path.join(process.cwd(), 'fixtures')
    for (const file of ['wallet-degen.json', 'wallet-whale.json', 'wallet-empty.json']) {
      try {
        const parsed = JSON.parse(await readFile(path.join(dir, file), 'utf8')) as WalletData
        if (parsed.address === address) {
          return buildStory(
            { ...parsed, sources: { ...parsed.sources, plan: 'fixtures' } },
            { now: parsed.fetchedAt },
          )
        }
      } catch {
        // continue
      }
    }
    return null
  }

  const cached = await getFreshCache<{ story: StoryJSON; wallet: WalletData }>(`story:v1:${address}`)
  return cached?.data.story ?? null
}

function getCellStyle(cellValue: number, palette: string[]) {
  const glyph = (cellValue >> 4) & 7
  if (glyph === 0) return null
  const color = palette[cellValue & 3] ?? COLORS.ink
  const rot = ((cellValue >> 2) & 3) * 90

  // Map glyph archetypes cleanly into Satori-safe crisp geometric borders/radii
  if (glyph === 3) {
    return {
      width: '20px',
      height: '20px',
      borderRadius: '9999px',
      backgroundColor: color,
    }
  }
  if (glyph === 1) {
    return {
      width: '20px',
      height: '20px',
      borderTopLeftRadius: '20px',
      backgroundColor: color,
      transform: `rotate(${rot}deg)`,
    }
  }
  if (glyph === 2) {
    return {
      width: '20px',
      height: '12px',
      borderTopLeftRadius: '12px',
      borderTopRightRadius: '12px',
      backgroundColor: color,
      transform: `rotate(${rot}deg)`,
    }
  }
  return {
    width: '18px',
    height: '18px',
    borderRadius: glyph === 5 ? '3px' : '0px',
    backgroundColor: color,
    transform: glyph === 5 ? 'rotate(45deg) scale(0.78)' : `rotate(${rot}deg)`,
  }
}

export async function GET(
  req: Request,
  context: { params: Promise<{ address: string }> },
) {
  const { address } = await context.params
  const url = new URL(req.url)
  const seal = url.searchParams.get('seal')
  const story = await resolveOgStory(address)

  const shortAddr = formatAddressShort(address)
  const verdict = story?.verdict.line ?? 'Watch what your wallet actually holds.'
  const longTailCount = story?.longTail.countPct.display ?? 'Long tail'
  const longTailVal = story?.longTail.valuePctDisplay ?? 'share'
  const tokenTotal = story ? `${story.totals.tokenCount} tokens` : 'Solana wallet portrait'
  const totalUsd = story?.totals.totalUsd.display ?? 'On-chain'

  const cells = story?.signaturePattern.cells ?? Array.from({ length: 64 }, (_, i) => (i % 5 === 0 ? 18 : 0))
  const palette = (story?.signaturePattern.palette ?? [
    COLORS.primaryBlue,
    COLORS.yellow,
    COLORS.red,
    COLORS.ink,
  ]).map((c) => (c.toUpperCase() === '#2F6BFF' ? COLORS.primaryBlue : c))

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: COLORS.stageBlack,
          color: COLORS.paper,
          padding: '54px 64px',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        {/* Top Row: Eyebrow + Seal badge */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              fontSize: '20px',
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: '#A8E6CF',
              fontWeight: 600,
            }}
          >
            <span>THE LAST BORING WALLET REPORT</span>
            <span style={{ color: 'rgba(255,255,255,0.45)' }}>·</span>
            <span style={{ color: '#FFFFFF' }}>{shortAddr}</span>
          </div>

          {seal ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '8px 18px',
                borderRadius: '9999px',
                backgroundColor: '#1F7A45',
                color: '#FFFFFF',
                fontSize: '18px',
                fontWeight: 700,
              }}
            >
              SEALED ON SOLANA
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '8px 18px',
                borderRadius: '9999px',
                border: '1px solid rgba(255,255,255,0.22)',
                color: 'rgba(255,255,255,0.8)',
                fontSize: '18px',
              }}
            >
              {tokenTotal}
            </div>
          )}
        </div>

        {/* Center Hero Card: Verdict + 8x8 Bauhaus Signature Stamp */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '48px',
            marginTop: '12px',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              gap: '22px',
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: '56px',
                lineHeight: 1.08,
                fontWeight: 800,
                letterSpacing: '-0.025em',
                color: '#FFFFFF',
              }}
            >
              {`"${verdict}"`}
            </div>

            <div
              style={{
                display: 'flex',
                gap: '18px',
                fontSize: '24px',
                color: '#BFD6FF',
              }}
            >
              <span>{`${longTailCount} long-tail tokens`}</span>
              <span style={{ color: 'rgba(255,255,255,0.35)' }}>·</span>
              <span style={{ color: COLORS.yellow }}>{`${longTailVal} of money`}</span>
              <span style={{ color: 'rgba(255,255,255,0.35)' }}>·</span>
              <span style={{ color: '#FFFFFF' }}>{totalUsd}</span>
            </div>
          </div>

          {/* 8x8 Bauhaus Stamp Card (explicit 8 rows x 8 cols so Satori never overflows) */}
          <div
            style={{
              width: '238px',
              height: '238px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              backgroundColor: COLORS.paper,
              borderRadius: '18px',
              padding: '16px',
              border: '3px solid #2B66FA',
              boxSizing: 'border-box',
            }}
          >
            {Array.from({ length: 8 }, (_, rowIdx) => (
              <div
                key={rowIdx}
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                }}
              >
                {Array.from({ length: 8 }, (_, colIdx) => {
                  const cell = cells[rowIdx * 8 + colIdx] ?? 0
                  const glyphStyle = getCellStyle(cell, palette)
                  return (
                    <div
                      key={colIdx}
                      style={{
                        width: '25px',
                        height: '25px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {glyphStyle ? <div style={glyphStyle} /> : null}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Footer Attribution */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid rgba(255,255,255,0.14)',
            paddingTop: '18px',
            fontSize: '18px',
            color: 'rgba(255,255,255,0.68)',
          }}
        >
          <span>{ATTRIBUTION_SHORT}</span>
          <span style={{ color: COLORS.mint, fontWeight: 600 }}>#LongTail · Wallet Portrait</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        'Cache-Control': 'public, max-age=300',
      },
    },
  )
}
