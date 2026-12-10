import { fmtUsd, shortAddr } from '@/src/lib/forensics/format'
import { getWalletRiskReport } from '@/src/server/coingecko/service'
import { ImageResponse } from 'next/og'
import type { NextRequest } from 'next/server'

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ address: string }> },
) {
  const { address } = await context.params

  try {
    const r = await getWalletRiskReport(address)
    const scoreTone =
      r.portfolioScore >= 70 ? '#0E7650' : r.portfolioScore >= 48 ? '#B5680A' : '#C12E26'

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
              paddingBottom: '12px',
            }}
          >
            <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '0.14em' }}>
              LITMUS | WALLET EXPOSURE AUDIT
            </span>
            <span style={{ fontSize: 15, color: '#5C5952' }}>{shortAddr(r.address, 6, 6)}</span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '24px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', maxWidth: '720px', gap: '10px' }}>
              <span style={{ fontSize: 44, fontWeight: 800 }}>{fmtUsd(r.totalValueUsd)}</span>
              <span style={{ fontSize: 22, lineHeight: 1.35, color: '#272623' }}>{r.headline}</span>
              <div style={{ display: 'flex', gap: '16px', marginTop: '6px', fontSize: 16 }}>
                <span style={{ color: '#0E7650', fontWeight: 700 }}>
                  Core + Organic: {fmtUsd(r.coreValueUsd + r.organicValueUsd)}
                </span>
                <span style={{ color: '#C12E26', fontWeight: 700 }}>
                  Mirage / Thin Exposure: {r.mirageExposurePct.toFixed(1)}%
                </span>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                width: '230px',
                height: '160px',
                backgroundColor: '#FDFBF7',
                border: '2px solid #141412',
                borderRadius: '8px',
              }}
            >
              <span style={{ fontSize: 13, color: '#5C5952' }}>WALLET QUALITY</span>
              <span style={{ fontSize: 66, fontWeight: 800, color: scoreTone, lineHeight: 1 }}>
                {r.portfolioScore}
              </span>
              <span style={{ fontSize: 13, color: '#5C5952', marginTop: '4px' }}>OUT OF 100</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '14px' }}>
            {r.holdings.slice(0, 3).map(h => (
              <div
                key={h.mint}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  backgroundColor: '#FDFBF7',
                  border: '1px solid #DDD7CA',
                  padding: '14px 16px',
                  borderRadius: '6px',
                }}
              >
                <span style={{ fontSize: 18, fontWeight: 700 }}>{h.symbol}</span>
                <span style={{ fontSize: 24, fontWeight: 800, marginTop: '4px' }}>{fmtUsd(h.valueUsd)}</span>
                <span style={{ fontSize: 13, color: '#5C5952', marginTop: '4px' }}>
                  Exit slip: {h.exitSlippagePct.toFixed(2)}% | {h.classification.toUpperCase()}
                </span>
              </div>
            ))}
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
            <span>Weighted Exit Slippage: {r.avgExitImpactPct.toFixed(2)}%</span>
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
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#F6F3EC',
            color: '#141412',
            fontSize: 36,
            fontWeight: 700,
          }}
        >
          LITMUS | Solana Wallet Wash-Risk Audit
        </div>
      ),
      { width: 1200, height: 630 },
    )
  }
}
