import { NextResponse } from 'next/server'
import { APP_VERSION } from '@/src/config/constants'
import { FEATURED_WALLETS } from '@/src/config/featured'
import { getCacheStats } from '@/src/server/cache'
import { probeCapabilities } from '@/src/server/coingecko/client'
import { getEnv } from '@/src/server/env'

export const dynamic = 'force-dynamic'

export async function GET() {
  const env = getEnv()
  const sampleAddr = FEATURED_WALLETS[0]?.address
  const caps = await probeCapabilities(sampleAddr)

  return NextResponse.json({
    ok: caps.ping !== 'failing',
    plan: env.COINGECKO_PLAN,
    dataMode: env.effectiveDataMode,
    capabilities: caps,
    cache: getCacheStats(),
    version: APP_VERSION,
  })
}
