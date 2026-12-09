import { Connection, clusterApiUrl } from '@solana/web3.js'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getEnv } from '@/src/server/env'
import { getSolscanUrl, MEMO_PROGRAM_ID, parseSealMemo, type SolanaCluster } from '@/src/solana/sealMemo'

const VerifyQuerySchema = z.object({
  sig: z.string().min(16).max(128),
  cluster: z.enum(['devnet', 'mainnet-beta']).default('devnet'),
  hash: z.string().min(8).max(128).optional(),
  address: z.string().min(32).max(44).optional(),
})

export async function GET(req: Request) {
  const url = new URL(req.url)
  const parsed = VerifyQuerySchema.safeParse({
    sig: url.searchParams.get('sig') ?? '',
    cluster: url.searchParams.get('cluster') ?? 'devnet',
    hash: url.searchParams.get('hash') ?? undefined,
    address: url.searchParams.get('address') ?? undefined,
  })

  if (!parsed.success) {
    return NextResponse.json(
      { verified: false, matches: false, error: 'Invalid seal verification query.' },
      { status: 400 },
    )
  }

  const { sig, cluster, hash, address } = parsed.data
  const env = getEnv()

  // Local fixture test shortcut when running in fixtures mode
  if (env.effectiveDataMode === 'fixtures' && sig.startsWith('fixture_')) {
    return NextResponse.json({
      verified: true,
      matches: true,
      signer: address ?? null,
      blockTime: Math.floor(Date.now() / 1000),
      solscanUrl: getSolscanUrl(sig, cluster as SolanaCluster),
      memo: null,
      reason: 'Fixture verification mode',
    })
  }

  try {
    const endpoint =
      cluster === 'mainnet-beta' && env.SOLANA_RPC_URL
        ? env.SOLANA_RPC_URL
        : clusterApiUrl(cluster as SolanaCluster)

    const connection = new Connection(endpoint, 'confirmed')
    const tx = await connection.getTransaction(sig, {
      maxSupportedTransactionVersion: 0,
      commitment: 'confirmed',
    })

    if (!tx || tx.meta?.err) {
      return NextResponse.json({
        verified: false,
        matches: false,
        solscanUrl: getSolscanUrl(sig, cluster as SolanaCluster),
        reason: 'Transaction not found or failed on-chain.',
      })
    }

    const logMessages = tx.meta?.logMessages ?? []
    let rawMemo: string | null = null

    for (const log of logMessages) {
      const m = log.match(/Memo \(len \d+\): "([^"]+)"/)
      if (m?.[1]?.startsWith('wallet-portrait:v1|')) {
        rawMemo = m[1]
        break
      }
    }

    // Fallback scan over decoded compiled instructions / accountKeys if logs omitted memo string
    if (!rawMemo) {
      const keys = tx.transaction.message.getAccountKeys().staticAccountKeys.map((k) => k.toBase58())
      const ixs = tx.transaction.message.compiledInstructions
      for (const ix of ixs) {
        if (keys[ix.programIdIndex] === MEMO_PROGRAM_ID) {
          const decoded = Buffer.from(ix.data).toString('utf8')
          if (decoded.startsWith('wallet-portrait:v1|')) {
            rawMemo = decoded
            break
          }
        }
      }
    }

    const signerKey =
      tx.transaction.message.getAccountKeys().staticAccountKeys[0]?.toBase58() ?? null

    if (!rawMemo) {
      return NextResponse.json({
        verified: true,
        matches: false,
        signer: signerKey,
        blockTime: tx.blockTime ?? null,
        solscanUrl: getSolscanUrl(sig, cluster as SolanaCluster),
        reason: 'Transaction confirmed, but Wallet Portrait memo was not found.',
      })
    }

    const memoData = parseSealMemo(rawMemo)
    const hashPrefix = hash ? hash.slice(0, 32) : null
    const matches =
      Boolean(memoData) &&
      (!hashPrefix || memoData?.hash32 === hashPrefix) &&
      (!address || memoData?.address === address)

    return NextResponse.json({
      verified: true,
      matches,
      signer: signerKey,
      blockTime: tx.blockTime ?? null,
      solscanUrl: getSolscanUrl(sig, cluster as SolanaCluster),
      memo: memoData,
      reason: matches ? 'Verified on-chain match' : 'Sealed · data has changed since',
    })
  } catch (err) {
    return NextResponse.json(
      {
        verified: false,
        matches: false,
        solscanUrl: getSolscanUrl(sig, cluster as SolanaCluster),
        reason: (err as Error)?.message || 'Verification RPC call failed.',
      },
      { status: 502 },
    )
  }
}
