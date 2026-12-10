import { CoinGeckoError } from '@/src/server/coingecko/client'
import { getMarketWire } from '@/src/server/coingecko/service'
import { NextResponse } from 'next/server'

export async function GET() {
  try {
    const edition = await getMarketWire()
    return NextResponse.json(edition, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    })
  } catch (err) {
    const status = err instanceof CoinGeckoError ? err.status : 503
    const message = err instanceof Error ? err.message : 'Unable to load market wire'
    return NextResponse.json({ error: message }, { status })
  }
}
