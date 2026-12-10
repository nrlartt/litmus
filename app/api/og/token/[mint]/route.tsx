import { fmtPct, fmtPrice, fmtRatio, fmtUsd, shortAddr } from '@/src/lib/forensics/format'
import { REGIME_META } from '@/src/lib/forensics/scoring'
import { getTokenDossier } from '@/src/server/coingecko/service'
import { ImageResponse } from 'next/og'
import type { NextRequest } from 'next/server'

const TONE_COLORS: Record<'emerald' | 'cobalt' | 'ochre' | 'vermilion', { fg: string; bg: string }> = {
  emerald: { fg: '#0E7650', bg: '#E4F3EC' },
  cobalt: { fg: '#1E4D8C', bg: '#E8EFF8' },
  ochre: { fg: '#B5680A', bg: '#FAF0DF' },
  vermilion: { fg: '#C12E26', bg: '#FCEAE8' },
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ mint: string }> },
) {
  const { mint } = await context.params

  try {
    const d = await getTokenDossier(mint)
    const tone = TONE_COLORS[REGIME_META[d.regime].tone]
    const impact50k = d.liquidity.slippage.find(s => s.tradeUsd === 50_000)?.aggregatedImpactPct ?? 0
    const dateStr = new Date(d.asOf).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'

    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            backgroundColor: '#F6F3EC',
            color: '#141412',
            padding: '44px 52px',
            fontFamily: 'sans-serif',
          }}
        >
          {/* Top Broadsheet Rule */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '2px solid #141412',
              paddingBottom: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: '0.14em' }}>LITMUS</span>
              <span style={{ fontSize: 15, color: '#5C5952' }}>SOLANA FLOW FORENSICS</span>
            </div>
            <span style={{ fontSize: 15, color: '#5C5952' }}>{dateStr}</span>
          </div>

          {/* Center Headline & Score */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', maxWidth: '720px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '10px' }}>
                <span style={{ fontSize: 48, fontWeight: 700, letterSpacing: '-0.02em' }}>{d.symbol}</span>
                <span style={{ fontSize: 24, color: '#5C5952' }}>{d.name}</span>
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
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '18px', marginBottom: '16px' }}>
                <span style={{ fontSize: 32, fontWeight: 700 }}>{fmtPrice(d.priceUsd)}</span>
                <span
                  style={{
                    fontSize: 22,
                    fontWeight: 600,
                    color: d.priceChange24h >= 0 ? '#0E7650' : '#C12E26',
                  }}
                >
                  {fmtPct(d.priceChange24h)} (24h)
                </span>
                <span style={{ fontSize: 16, color: '#5C5952' }}>Mint: {shortAddr(d.mint, 6, 6)}</span>
              </div>
              <div style={{ display: 'flex', fontSize: 21, lineHeight: 1.4, color: '#272623' }}>
                {d.headline}
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                width: '230px',
                height: '180px',
                backgroundColor: '#FDFBF7',
                border: '2px solid #141412',
                borderRadius: '8px',
                padding: '16px',
              }}
            >
              <span style={{ fontSize: 14, letterSpacing: '0.1em', color: '#5C5952', marginBottom: '4px' }}>
                INTEGRITY SCORE
              </span>
              <span style={{ fontSize: 72, fontWeight: 800, color: tone.fg, lineHeight: 1 }}>
                {d.integrityScore}
              </span>
              <span style={{ fontSize: 15, color: '#5C5952', marginTop: '6px' }}>OUT OF 100</span>
            </div>
          </div>

          {/* 4 Metric Tiles */}
          <div style={{ display: 'flex', gap: '16px', marginTop: '14px' }}>
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: '#FDFBF7',
                border: '1px solid #DDD7CA',
                padding: '14px 18px',
                borderRadius: '6px',
              }}
            >
              <span style={{ fontSize: 13, color: '#5C5952' }}>TRADES / TRADER</span>
              <span style={{ fontSize: 28, fontWeight: 700, marginTop: '4px' }}>
                {fmtRatio(d.metrics.weightedTxsPerTrader)}
              </span>
            </div>

            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: '#FDFBF7',
                border: '1px solid #DDD7CA',
                padding: '14px 18px',
                borderRadius: '6px',
              }}
            >
              <span style={{ fontSize: 13, color: '#5C5952' }}>HOLDER SHIFT</span>
              <span style={{ fontSize: 28, fontWeight: 700, marginTop: '4px' }}>
                {d.divergence.holderChangePct !== null ? fmtPct(d.divergence.holderChangePct) : d.divergence.label}
              </span>
            </div>

            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: '#FDFBF7',
                border: '1px solid #DDD7CA',
                padding: '14px 18px',
                borderRadius: '6px',
              }}
            >
              <span style={{ fontSize: 13, color: '#5C5952' }}>RECENT NET FLOW</span>
              <span
                style={{
                  fontSize: 28,
                  fontWeight: 700,
                  marginTop: '4px',
                  color: d.orderflow.netFlowUsd >= 0 ? '#0E7650' : '#C12E26',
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
                backgroundColor: '#FDFBF7',
                border: '1px solid #DDD7CA',
                padding: '14px 18px',
                borderRadius: '6px',
              }}
            >
              <span style={{ fontSize: 13, color: '#5C5952' }}>$50K EXIT IMPACT</span>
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
              borderTop: '1px solid #DDD7CA',
              paddingTop: '12px',
              fontSize: 14,
              color: '#5C5952',
            }}
          >
            <span>Snapshot #{d.snapshotHash} • {d.onChain.verified ? `Solana Slot #${d.onChain.slot}` : 'Solana Mainnet'}</span>
            <span>Data: CoinGecko Onchain API &amp; Solana RPC</span>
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
            backgroundColor: '#F6F3EC',
            color: '#141412',
          }}
        >
          <span style={{ fontSize: 42, fontWeight: 700 }}>LITMUS • Solana Flow Forensics</span>
          <span style={{ fontSize: 22, color: '#5C5952', marginTop: '12px' }}>
            Separating organic Solana conviction from wash-flow mirage
          </span>
        </div>
      ),
      { width: 1200, height: 630 },
    )
  }
}
