import { createMemoInstruction } from '@solana/spl-memo'
import { Connection, PublicKey, Transaction } from '@solana/web3.js'
import { NextRequest, NextResponse } from 'next/server'
import { getTokenDossier, InvalidMintError, TokenNotFoundError } from '@/src/server/coingecko/service'
import { getEnv } from '@/src/server/env'

const ACTION_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids',
  'X-Action-Version': '2.2',
  'X-Blockchain-Ids': 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
  'Cache-Control': 'no-store',
}

function resolvePublicOrigin(req: NextRequest): string {
  const configured = getEnv().NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, '')
  if (configured && !configured.includes('localhost') && !configured.includes('127.0.0.1')) {
    return configured
  }
  const forwardedHost = req.headers.get('x-forwarded-host') || req.headers.get('host')
  if (forwardedHost && !forwardedHost.includes('localhost') && !forwardedHost.includes('127.0.0.1')) {
    const proto = req.headers.get('x-forwarded-proto') || 'https'
    return `${proto}://${forwardedHost}`
  }
  return req.nextUrl.origin
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: ACTION_HEADERS })
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ mint: string }> },
) {
  const { mint } = await context.params
  const origin = resolvePublicOrigin(req)

  try {
    const dossier = await getTokenDossier(mint)
    return NextResponse.json(
      {
        type: 'action',
        icon: `${origin}/api/og/token/${dossier.mint}`,
        title: `Litmus Flow Stamp: ${dossier.symbol} (${dossier.integrityScore}/100)`,
        description: `${dossier.regimeLabel}: ${dossier.thesis}`,
        label: 'Stamp Audit On-Chain',
        links: {
          actions: [
            {
              type: 'transaction',
              label: `Stamp ${dossier.symbol} Audit (${dossier.integrityScore}/100)`,
              href: `${origin}/api/actions/audit/${dossier.mint}`,
            },
          ],
        },
      },
      { headers: ACTION_HEADERS },
    )
  } catch (err) {
    const status = err instanceof InvalidMintError ? 400 : err instanceof TokenNotFoundError ? 404 : 503
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to prepare action' },
      { status, headers: ACTION_HEADERS },
    )
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ mint: string }> },
) {
  const { mint } = await context.params
  try {
    const body = (await req.json()) as { account?: string }
    if (!body?.account) {
      return NextResponse.json({ message: 'Missing Solana account' }, { status: 400, headers: ACTION_HEADERS })
    }

    const payer = new PublicKey(body.account)
    const dossier = await getTokenDossier(mint)
    const env = getEnv()
    const connection = new Connection(env.SOLANA_RPC_URL, 'confirmed')
    const { blockhash } = await connection.getLatestBlockhash('confirmed')

    const tx = new Transaction({
      feePayer: payer,
      recentBlockhash: blockhash,
    }).add(createMemoInstruction(dossier.memoPayload, [payer]))

    const serialized = tx.serialize({
      requireAllSignatures: false,
      verifySignatures: false,
    })

    return NextResponse.json(
      {
        type: 'transaction',
        transaction: Buffer.from(serialized).toString('base64'),
        message: `Immutable Litmus forensic stamp for ${dossier.symbol}: ${dossier.memoPayload}`,
      },
      { headers: ACTION_HEADERS },
    )
  } catch (err) {
    return NextResponse.json(
      { message: err instanceof Error ? err.message : 'Failed to build transaction' },
      { status: 400, headers: ACTION_HEADERS },
    )
  }
}
