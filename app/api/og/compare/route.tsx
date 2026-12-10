import { fmtPct, fmtRatio, fmtUsd } from '@/src/lib/forensics/format'
import { getTokenDossier } from '@/src/server/coingecko/service'
import { ImageResponse } from 'next/og'
import type { NextRequest } from 'next/server'

const DEFAULT_A = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const DEFAULT_B = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

export async function GET(req: NextRequest) {
  const aMint = req.nextUrl.searchParams.get('a') || DEFAULT_A
  const bMint = req.nextUrl.searchParams.get('b') || DEFAULT_B

  try {
    const [a, b] = await Promise.all([getTokenDossier(aMint), getTokenDossier(bMint)])
    const aSlip = a.liquidity.slippage.find(s => s.tradeUsd === 50_000)?.aggregatedImpactPct ?? 0
    const bSlip = b.liquidity.slippage.find(s => s.tradeUsd === 50_000)?.aggregatedImpactPct ?? 0

    const rows: Array<{
      label: string
      aText: string
      bText: string
      winner: 'A' | 'B' | 'TIE'
    }> = [
      {
        label: 'INTEGRITY SCORE',
        aText: `${a.integrityScore}/100`,
        bText: `${b.integrityScore}/100`,
        winner: a.integrityScore > b.integrityScore ? 'A' : b.integrityScore > a.integrityScore ? 'B' : 'TIE',
      },
      {
        label: 'TRADES / WALLET (LOWER BETTER)',
        aText: fmtRatio(a.metrics.weightedTxsPerTrader),
        bText: fmtRatio(b.metrics.weightedTxsPerTrader),
        winner:
          a.metrics.weightedTxsPerTrader < b.metrics.weightedTxsPerTrader
            ? 'A'
            : b.metrics.weightedTxsPerTrader < a.metrics.weightedTxsPerTrader
              ? 'B'
              : 'TIE',
      },
      {
        label: '30D HOLDER SHIFT',
        aText: fmtPct(a.divergence.holderChangePct),
        bText: fmtPct(b.divergence.holderChangePct),
        winner:
          (a.divergence.holderChangePct ?? -999) > (b.divergence.holderChangePct ?? -999)
            ? 'A'
            : (b.divergence.holderChangePct ?? -999) > (a.divergence.holderChangePct ?? -999)
              ? 'B'
              : 'TIE',
      },
      {
        label: 'LIQUIDITY DEPTH',
        aText: fmtUsd(a.totalReserveUsd),
        bText: fmtUsd(b.totalReserveUsd),
        winner: a.totalReserveUsd > b.totalReserveUsd ? 'A' : b.totalReserveUsd > a.totalReserveUsd ? 'B' : 'TIE',
      },
      {
        label: '$50K EXIT SLIPPAGE (LOWER BETTER)',
        aText: `${aSlip.toFixed(2)}%`,
        bText: `${bSlip.toFixed(2)}%`,
        winner: aSlip < bSlip ? 'A' : bSlip < aSlip ? 'B' : 'TIE',
      },
    ]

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
            padding: '42px 52px',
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
              LITMUS | HEAD-TO-HEAD FLOW AUDIT
            </span>
            <span style={{ fontSize: 15, color: '#5C5952' }}>
              {a.symbol} vs {b.symbol}
            </span>
          </div>

          {/* Matchup Headers */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '20px' }}>
            <div
              style={{
                flex: 1,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: '#FDFBF7',
                border: '2px solid #141412',
                borderRadius: '8px',
                padding: '14px 20px',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 34, fontWeight: 800, color: '#0E7650' }}>{a.symbol}</span>
                <span style={{ fontSize: 15, color: '#5C5952' }}>{a.regimeLabel}</span>
              </div>
              <span style={{ fontSize: 42, fontWeight: 800, color: '#0E7650' }}>{a.integrityScore}</span>
            </div>

            <span style={{ fontSize: 22, fontWeight: 800, color: '#5C5952' }}>VS</span>

            <div
              style={{
                flex: 1,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: '#FDFBF7',
                border: '2px solid #C12E26',
                borderRadius: '8px',
                padding: '14px 20px',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 34, fontWeight: 800, color: '#C12E26' }}>{b.symbol}</span>
                <span style={{ fontSize: 15, color: '#5C5952' }}>{b.regimeLabel}</span>
              </div>
              <span style={{ fontSize: 42, fontWeight: 800, color: '#C12E26' }}>{b.integrityScore}</span>
            </div>
          </div>

          {/* Comparison Rows */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {rows.map(r => (
              <div
                key={r.label}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: '#FDFBF7',
                  border: '1px solid #DDD7CA',
                  borderRadius: '6px',
                  padding: '11px 18px',
                }}
              >
                <span
                  style={{
                    width: '220px',
                    fontSize: 22,
                    fontWeight: r.winner === 'A' ? 800 : 500,
                    color: r.winner === 'A' ? '#0E7650' : '#141412',
                  }}
                >
                  {r.aText}{r.winner === 'A' ? ' [WIN]' : ''}
                </span>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#5C5952', letterSpacing: '0.06em' }}>
                  {r.label}
                </span>
                <span
                  style={{
                    width: '220px',
                    textAlign: 'right',
                    fontSize: 22,
                    fontWeight: r.winner === 'B' ? 800 : 500,
                    color: r.winner === 'B' ? '#C12E26' : '#141412',
                  }}
                >
                  {r.winner === 'B' ? '[WIN] ' : ''}{r.bText}
                </span>
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              borderTop: '1px solid #DDD7CA',
              paddingTop: '10px',
              fontSize: 14,
              color: '#5C5952',
            }}
          >
            <span>Compare any two Solana tokens live on LITMUS</span>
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
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#F6F3EC',
            color: '#141412',
            fontSize: 36,
            fontWeight: 700,
          }}
        >
          LITMUS | Head-to-Head Solana Token Compare
        </div>
      ),
      { width: 1200, height: 630 },
    )
  }
}
