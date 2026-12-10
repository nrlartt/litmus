import { CoinGeckoError } from '@/src/server/coingecko/client'
import { getTokenDossier, InvalidMintError, TokenNotFoundError } from '@/src/server/coingecko/service'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ mint: string }> },
) {
  const { mint } = await context.params
  try {
    const dossier = await getTokenDossier(mint)
    return NextResponse.json(dossier, {
      headers: {
        'Cache-Control': 'public, s-maxage=45, stale-while-revalidate=240',
      },
    })
  } catch (err) {
    if (err instanceof InvalidMintError) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    if (err instanceof TokenNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 })
    }
    const status = err instanceof CoinGeckoError ? err.status : 503
    const message = err instanceof Error ? err.message : 'Unable to audit token'
    return NextResponse.json({ error: message }, { status })
  }
}
