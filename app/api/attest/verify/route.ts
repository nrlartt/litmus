import { verifyMemoTransaction } from '@/src/server/solana/mintRpc'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const BodySchema = z.object({
  signature: z.string().min(32).max(120),
  cluster: z.enum(['devnet', 'mainnet-beta']).default('devnet'),
})

export async function POST(req: NextRequest) {
  try {
    const json = await req.json()
    const parsed = BodySchema.safeParse(json)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid transaction signature' }, { status: 400 })
    }
    const result = await verifyMemoTransaction(parsed.data.signature, parsed.data.cluster)
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return NextResponse.json(
      { verified: false, error: err instanceof Error ? err.message : 'Verification error' },
      { status: 500 },
    )
  }
}
