import { CoinGeckoError } from '@/src/server/coingecko/client'
import { getWalletRiskReport, InvalidMintError } from '@/src/server/coingecko/service'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ address: string }> },
) {
  const { address } = await context.params
  try {
    const report = await getWalletRiskReport(address)
    return NextResponse.json(report, {
      headers: {
        'Cache-Control': 'public, s-maxage=45, stale-while-revalidate=240',
      },
    })
  } catch (err) {
    if (err instanceof InvalidMintError) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    const status = err instanceof CoinGeckoError ? err.status : 503
    const message = err instanceof Error ? err.message : 'Unable to scan Solana wallet'
    return NextResponse.json({ error: message }, { status })
  }
}
