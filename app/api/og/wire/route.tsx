import { fmtPrice, fmtRatio, fmtUsd } from '@/src/lib/forensics/format'
import { getMarketWire } from '@/src/server/coingecko/service'
import { ImageResponse } from 'next/og'

export async function GET() {
  try {
    const wire = await getMarketWire()
    const dateStr = new Date(wire.asOf).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
    const total = Math.max(1, wire.summary.totalAuditedVolume24h)
    const orgPct = Math.max(2, Math.round((wire.summary.organicVolumeUsd / total) * 100))
    const crdPct = Math.max(2, Math.round((wire.summary.crowdedVolumeUsd / total) * 100))
    const mirPct = Math.max(2, 100 - orgPct - crdPct)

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
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '2px solid #141412',
              paddingBottom: '14px',
            }}
          >
            <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: '0.14em' }}>
              LITMUS | SOLANA MARKET WIRE
            </span>
            <span style={{ fontSize: 16, color: '#5C5952' }}>
              SOL {fmtPrice(wire.solSpot.priceUsd)} | {dateStr}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <span style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.18 }}>
              {wire.summary.headline}
            </span>
            <span style={{ fontSize: 20, color: '#5C5952', lineHeight: 1.35 }}>
              {wire.summary.subhead}
            </span>
          </div>

          {/* Stacked Volume Quality Strip */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div
              style={{
                display: 'flex',
                width: '100%',
                height: '22px',
                borderRadius: '4px',
                overflow: 'hidden',
                border: '1px solid #DDD7CA',
              }}
            >
              <div style={{ display: 'flex', width: `${orgPct}%`, height: '100%', backgroundColor: '#0E7650' }} />
              <div style={{ display: 'flex', width: `${crdPct}%`, height: '100%', backgroundColor: '#B5680A' }} />
              <div style={{ display: 'flex', width: `${mirPct}%`, height: '100%', backgroundColor: '#C12E26' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: '#5C5952' }}>
              <span style={{ color: '#0E7650', fontWeight: 700 }}>
                Organic: {fmtUsd(wire.summary.organicVolumeUsd)}
              </span>
              <span style={{ color: '#B5680A', fontWeight: 700 }}>
                Crowded: {fmtUsd(wire.summary.crowdedVolumeUsd)}
              </span>
              <span style={{ color: '#C12E26', fontWeight: 700 }}>
                Mirage / Thin: {fmtUsd(wire.summary.mirageVolumeUsd)}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '16px' }}>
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
              <span style={{ fontSize: 12, color: '#5C5952' }}>AUDITED 24H VOLUME</span>
              <span style={{ fontSize: 30, fontWeight: 700, marginTop: '4px' }}>
                {fmtUsd(wire.summary.totalAuditedVolume24h)}
              </span>
            </div>
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: '#E4F3EC',
                border: '1px solid #0E7650',
                padding: '14px 18px',
                borderRadius: '6px',
              }}
            >
              <span style={{ fontSize: 12, color: '#0E7650' }}>ORGANIC SHARE</span>
              <span style={{ fontSize: 30, fontWeight: 700, color: '#0E7650', marginTop: '4px' }}>
                {wire.summary.organicVolumeSharePct.toFixed(0)}%
              </span>
            </div>
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: '#FCEAE8',
                border: '1px solid #C12E26',
                padding: '14px 18px',
                borderRadius: '6px',
              }}
            >
              <span style={{ fontSize: 12, color: '#C12E26' }}>HIGH-CHURN POOLS</span>
              <span style={{ fontSize: 30, fontWeight: 700, color: '#C12E26', marginTop: '4px' }}>
                {wire.summary.mirageAlertCount}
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
              <span style={{ fontSize: 12, color: '#5C5952' }}>MEDIAN TRADES / WALLET</span>
              <span style={{ fontSize: 30, fontWeight: 700, marginTop: '4px' }}>
                {fmtRatio(wire.summary.medianTxsPerTrader)}
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              borderTop: '1px solid #DDD7CA',
              paddingTop: '12px',
              fontSize: 14,
              color: '#5C5952',
            }}
          >
            <span>LITMUS Live Solana Market Integrity Desk</span>
            <span>Data provided by CoinGecko API | Solana RPC</span>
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
          <span style={{ fontSize: 48, fontWeight: 800 }}>LITMUS</span>
          <span style={{ fontSize: 24, color: '#5C5952', marginTop: '10px' }}>
            Solana Market Integrity Wire &amp; Visual Desk
          </span>
        </div>
      ),
      { width: 1200, height: 630 },
    )
  }
}
