import { BroadsheetFooter } from '@/src/components/BroadsheetFooter'
import { CompareArena } from '@/src/components/CompareArena'
import { Masthead } from '@/src/components/Masthead'
import type { TokenDossier } from '@/src/lib/forensics/types'
import { getMarketWire, getTokenDossier } from '@/src/server/coingecko/service'
import type { Metadata } from 'next'

export const dynamic = 'force-dynamic'

const DEFAULT_A = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const DEFAULT_B = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

export async function generateMetadata(props: {
  searchParams: Promise<{ a?: string; b?: string }>
}): Promise<Metadata> {
  const { a = DEFAULT_A, b = DEFAULT_B } = await props.searchParams
  return {
    title: 'Head-to-Head Solana Token Compare',
    description: 'Compare any two Solana SPL tokens side by side on breadth, depth, and exit slippage.',
    openGraph: {
      images: [`/api/og/compare?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`],
    },
    twitter: {
      card: 'summary_large_image',
      images: [`/api/og/compare?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`],
    },
  }
}

export default async function ComparePage(props: {
  searchParams: Promise<{ a?: string; b?: string }>
}) {
  const { a = DEFAULT_A, b = DEFAULT_B } = await props.searchParams

  let tokenA: TokenDossier | null = null
  let tokenB: TokenDossier | null = null
  let suggestedMirage: { mint: string; symbol: string } | null = null
  let errorMsg: string | null = null

  try {
    const [da, db, wire] = await Promise.all([
      getTokenDossier(a),
      getTokenDossier(b),
      getMarketWire().catch(() => null),
    ])
    tokenA = da
    tokenB = db
    const mirageCandidate = wire?.pools.find(
      p => (p.regime === 'MIRAGE_WASH_RISK' || p.regime === 'THIN_BOOK_PUMP') && p.mint !== DEFAULT_A,
    )
    if (mirageCandidate) {
      suggestedMirage = { mint: mirageCandidate.mint, symbol: mirageCandidate.symbol }
    }
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : 'Unable to compare tokens.'
  }

  if (!tokenA || !tokenB) {
    return (
      <div className="min-h-screen">
        <Masthead activePath="compare" />
        <main className="w-full px-4 py-16 sm:px-6 lg:px-8 xl:px-10">
          <div className="editorial-card double-rule-top max-w-2xl rounded-md p-6 space-y-2">
            <h1 className="font-serif-display text-3xl font-bold text-[var(--text-primary)]">
              Comparison Unavailable
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">{errorMsg}</p>
          </div>
        </main>
        <BroadsheetFooter />
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      <Masthead asOf={tokenA.asOf} activePath="compare" />
      <CompareArena tokenA={tokenA} tokenB={tokenB} suggestedMirage={suggestedMirage} />
      <BroadsheetFooter />
    </div>
  )
}
