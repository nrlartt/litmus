import { getCacheStats } from '@/src/server/cache'
import { getEnv, hasCoinGeckoKey } from '@/src/server/env'
import { NextResponse } from 'next/server'

export async function GET() {
  const env = getEnv()
  return NextResponse.json(
    {
      status: 'ok',
      service: 'litmus-solana',
      apiConfigured: hasCoinGeckoKey(),
      plan: env.COINGECKO_PLAN,
      rpcNetwork: 'mainnet-beta',
      stampCluster: env.NEXT_PUBLIC_DEFAULT_CLUSTER,
      cluster: env.NEXT_PUBLIC_DEFAULT_CLUSTER,
      cache: getCacheStats(),
      timestamp: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
