import { fmtPct, fmtPrice, fmtRatio, fmtUsd, shortAddr } from '@/src/lib/forensics/format'
import { REGIME_META } from '@/src/lib/forensics/scoring'
import { getTokenDossier } from '@/src/server/coingecko/service'
import { ImageResponse } from 'next/og'
import type { NextRequest } from 'next/server'

const TONE_PAPER: Record<'emerald' | 'cobalt' | 'ochre' | 'vermilion', { fg: string; bg: string }> = {
  emerald: { fg: '#0E7650', bg: '#E4F3EC' },
  cobalt: { fg: '#1E4D8C', bg: '#E8EFF8' },
  ochre: { fg: '#B5680A', bg: '#FAF0DF' },
  vermilion: { fg: '#C12E26', bg: '#FCEAE8' },
}

const TONE_DARK: Record<'emerald' | 'cobalt' | 'ochre' | 'vermilion', { fg: string; bg: string }> = {
  emerald: { fg: '#34D399', bg: '#0E2E23' },
  cobalt: { fg: '#60A5FA', bg: '#13243B' },
  ochre: { fg: '#FBBF24', bg: '#31230D' },
  vermilion: { fg: '#F87171', bg: '#351414' },
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ mint: string }> },
) {
  const { mint } = await context.params
  const dark = req.nextUrl.searchParams.get('theme') === 'dark'

  const bg = dark ? '#111210' : '#F6F3EC'
  const cardBg = dark ? '#1A1B18' : '#FDFBF7'
  const ink = dark ? '#F5F3EE' : '#141412'
  const muted = dark ? '#9C988E' : '#5C5952'
  const border = dark ? '#2E2F2A' : '#DDD7CA'

  try {
    const d = await getTokenDossier(mint)
    const palette = dark ? TONE_DARK : TONE_PAPER
    const tone = palette[REGIME_META[d.regime].tone]
    const impact50k = d.liquidity.slippage.find(s => s.tradeUsd === 50_000)?.aggregatedImpactPct ?? 0
    const dateStr = new Date(d.asOf).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'

    // Build inline SVG sparkline path (width 240, height 60)
    const pts = d.divergence.points.filter(p => Number.isFinite(p.priceUsd) && p.priceUsd > 0)
    const prices = pts.map(p => p.priceUsd)
    const minP = prices.length ? Math.min(...prices) : 0
    const maxP = prices.length ? Math.max(...prices) : 1
    const span = maxP - minP || maxP || 1
    const sparkW = 240
    const sparkH = 56
    const sparkPath =
      pts.length >= 2
        ? pts
            .map((p, i) => {
              const x = (i / (pts.length - 1)) * sparkW
              const y = sparkH - ((p.priceUsd - minP) / span) * (sparkH - 8) - 4
              return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
            })
            .join(' ')
        : ''

    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            backgroundColor: bg,
            color: ink,
            padding: '44px 52px',
            fontFamily: 'sans-serif',
          }}
        >
          {/* Top Rule */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: `2px solid ${ink}`,
              paddingBottom: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: '0.14em' }}>LITMUS</span>
              <span style={{ fontSize: 15, color: muted }}>SOLANA FLOW AUDIT</span>
            </div>
            <span style={{ fontSize: 15, color: muted }}>{dateStr}</span>
          </div>

          {/* Center Headline & Score */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', maxWidth: '720px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '10px' }}>
                <span style={{ fontSize: 48, fontWeight: 700, letterSpacing: '-0.02em' }}>{d.symbol}</span>
                <span style={{ fontSize: 24, color: muted }}>{d.name}</span>
                <span
                  style={{
                    fontSize: 16,
                    fontWeight: 700,
                    color: tone.fg,
                    backgroundColor: tone.bg,
                    padding: '6px 14px',
                    borderRadius: '4px',
                    border: `1px solid ${tone.fg}`,
                  }}
                >
                  {d.regimeLabel}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '18px', marginBottom: '14px' }}>
                <span style={{ fontSize: 32, fontWeight: 700 }}>{fmtPrice(d.priceUsd)}</span>
                <span
                  style={{
                    fontSize: 22,
                    fontWeight: 600,
                    color: d.priceChange24h >= 0 ? palette.emerald.fg : palette.vermilion.fg,
                  }}
                >
                  {fmtPct(d.priceChange24h)} (24h)
                </span>
                <span style={{ fontSize: 16, color: muted }}>Mint: {shortAddr(d.mint, 6, 6)}</span>
              </div>
              <div style={{ display: 'flex', fontSize: 21, lineHeight: 1.4, color: dark ? '#DFDDD6' : '#272623' }}>
                {d.headline}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '12px' }}>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '240px',
                  height: '152px',
                  backgroundColor: cardBg,
                  border: `2px solid ${ink}`,
                  borderRadius: '8px',
                  padding: '12px',
                }}
              >
                <span style={{ fontSize: 13, letterSpacing: '0.1em', color: muted, marginBottom: '4px' }}>
                  INTEGRITY SCORE
                </span>
                <span style={{ fontSize: 66, fontWeight: 800, color: tone.fg, lineHeight: 1 }}>
                  {d.integrityScore}
                </span>
                <span style={{ fontSize: 14, color: muted, marginTop: '6px' }}>OUT OF 100</span>
              </div>

              {sparkPath && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    backgroundColor: cardBg,
                    border: `1px solid ${border}`,
                    borderRadius: '6px',
                    padding: '6px 10px',
                  }}
                >
                  <svg width={sparkW} height={sparkH} viewBox={`0 0 ${sparkW} ${sparkH}`}>
                    <path d={sparkPath} fill="none" stroke={tone.fg} strokeWidth="3" />
                  </svg>
                </div>
              )}
            </div>
          </div>

          {/* 4 Metric Tiles */}
          <div style={{ display: 'flex', gap: '16px', marginTop: '10px' }}>
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: cardBg,
                border: `1px solid ${border}`,
                padding: '14px 18px',
                borderRadius: '6px',
              }}
            >
              <span style={{ fontSize: 13, color: muted }}>TRADES / WALLET</span>
              <span style={{ fontSize: 28, fontWeight: 700, marginTop: '4px' }}>
                {fmtRatio(d.metrics.weightedTxsPerTrader)}
              </span>
            </div>

            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: cardBg,
                border: `1px solid ${border}`,
                padding: '14px 18px',
                borderRadius: '6px',
              }}
            >
              <span style={{ fontSize: 13, color: muted }}>HOLDER SHIFT</span>
              <span style={{ fontSize: 28, fontWeight: 700, marginTop: '4px' }}>
                {d.divergence.holderChangePct !== null ? fmtPct(d.divergence.holderChangePct) : d.divergence.label}
              </span>
            </div>

            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: cardBg,
                border: `1px solid ${border}`,
                padding: '14px 18px',
                borderRadius: '6px',
              }}
            >
              <span style={{ fontSize: 13, color: muted }}>RECENT NET FLOW</span>
              <span
                style={{
                  fontSize: 28,
                  fontWeight: 700,
                  marginTop: '4px',
                  color: d.orderflow.netFlowUsd >= 0 ? palette.emerald.fg : palette.vermilion.fg,
                }}
              >
                {fmtUsd(d.orderflow.netFlowUsd)}
              </span>
            </div>

            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: cardBg,
                border: `1px solid ${border}`,
                padding: '14px 18px',
                borderRadius: '6px',
              }}
            >
              <span style={{ fontSize: 13, color: muted }}>$50K EXIT IMPACT</span>
              <span style={{ fontSize: 28, fontWeight: 700, marginTop: '4px' }}>
                {impact50k.toFixed(2)}%
              </span>
            </div>
          </div>

          {/* Footer Attribution */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderTop: `1px solid ${border}`,
              paddingTop: '12px',
              fontSize: 14,
              color: muted,
            }}
          >
            <span>
              Snapshot #{d.snapshotHash} | {d.onChain.verified ? `Solana Slot #${d.onChain.slot}` : 'Solana Mainnet'}
            </span>
            <span>Data provided by CoinGecko API &amp; Solana RPC</span>
          </div>
        </div>
      ),
      {
        width: 1200,
        height: 630,
        headers: {
          'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600',
        },
      },
    )
  } catch {
    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: bg,
            color: ink,
          }}
        >
          <span style={{ fontSize: 42, fontWeight: 700 }}>LITMUS | Solana Flow Audit</span>
          <span style={{ fontSize: 22, color: muted, marginTop: '12px' }}>
            Real-time wash-flow separation and liquidity stress testing
          </span>
        </div>
      ),
      { width: 1200, height: 630 },
    )
  }
}
