import { fmtPrice, fmtRatio, fmtUsd } from '@/src/lib/forensics/format'
import { getMarketPulse } from '@/src/server/coingecko/service'
import { ImageResponse } from 'next/og'

export async function GET() {
  try {
    const pulse = await getMarketPulse()
    const dateStr = new Date(pulse.asOf).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'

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
            padding: '46px 54px',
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
              LITMUS · DAILY EDITION
            </span>
            <span style={{ fontSize: 16, color: '#5C5952' }}>
              SOL {fmtPrice(pulse.solSpot.priceUsd)} • {dateStr}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <span style={{ fontSize: 42, fontWeight: 700, lineHeight: 1.2 }}>
              {pulse.summary.headline}
            </span>
            <span style={{ fontSize: 22, color: '#5C5952', lineHeight: 1.35 }}>
              {pulse.summary.subhead}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '16px' }}>
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: '#FDFBF7',
                border: '1px solid #DDD7CA',
                padding: '16px 20px',
                borderRadius: '6px',
              }}
            >
              <span style={{ fontSize: 13, color: '#5C5952' }}>AUDITED 24H VOLUME</span>
              <span style={{ fontSize: 32, fontWeight: 700, marginTop: '6px' }}>
                {fmtUsd(pulse.summary.totalAuditedVolume24h)}
              </span>
            </div>
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: '#E4F3EC',
                border: '1px solid #0E7650',
                padding: '16px 20px',
                borderRadius: '6px',
              }}
            >
              <span style={{ fontSize: 13, color: '#0E7650' }}>ORGANIC VOLUME SHARE</span>
              <span style={{ fontSize: 32, fontWeight: 700, color: '#0E7650', marginTop: '6px' }}>
                {pulse.summary.organicVolumeSharePct.toFixed(0)}%
              </span>
            </div>
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: '#FCEAE8',
                border: '1px solid #C12E26',
                padding: '16px 20px',
                borderRadius: '6px',
              }}
            >
              <span style={{ fontSize: 13, color: '#C12E26' }}>MIRAGE RISK POOLS</span>
              <span style={{ fontSize: 32, fontWeight: 700, color: '#C12E26', marginTop: '6px' }}>
                {pulse.summary.mirageAlertCount}
              </span>
            </div>
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: '#FDFBF7',
                border: '1px solid #DDD7CA',
                padding: '16px 20px',
                borderRadius: '6px',
              }}
            >
              <span style={{ fontSize: 13, color: '#5C5952' }}>MEDIAN TRADES / TRADER</span>
              <span style={{ fontSize: 32, fontWeight: 700, marginTop: '6px' }}>
                {fmtRatio(pulse.summary.medianTxsPerTrader)}
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              borderTop: '1px solid #DDD7CA',
              paddingTop: '12px',
              fontSize: 15,
              color: '#5C5952',
            }}
          >
            <span>Solana Flow Forensics • Live Embeddable Data Journalism</span>
            <span>Powered by CoinGecko API &amp; Solana RPC</span>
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
            Solana Flow Forensics &amp; Live Visual Publishing
          </span>
        </div>
      ),
      { width: 1200, height: 630 },
    )
  }
}
