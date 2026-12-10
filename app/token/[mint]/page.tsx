import { BroadsheetFooter } from '@/src/components/BroadsheetFooter'
import { Masthead } from '@/src/components/Masthead'
import { TokenDossierView } from '@/src/components/TokenDossierView'
import type { TokenDossier } from '@/src/lib/forensics/types'
import { getTokenDossier, InvalidMintError, TokenNotFoundError } from '@/src/server/coingecko/service'
import type { Metadata } from 'next'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export async function generateMetadata(props: {
  params: Promise<{ mint: string }>
}): Promise<Metadata> {
  const { mint } = await props.params
  try {
    const d = await getTokenDossier(mint)
    return {
      title: `${d.symbol} (${d.integrityScore}/100) | ${d.regimeLabel}`,
      description: d.thesis,
      openGraph: {
        title: `${d.symbol} Flow Audit: ${d.integrityScore}/100 (${d.regimeLabel})`,
        description: d.headline,
        images: [`/api/og/token/${d.mint}`],
      },
      twitter: {
        card: 'summary_large_image',
        title: `${d.symbol} Flow Audit: ${d.integrityScore}/100`,
        description: d.headline,
        images: [`/api/og/token/${d.mint}`],
      },
    }
  } catch {
    return {
      title: `Token Audit | ${mint.slice(0, 8)}`,
    }
  }
}

export default async function TokenPage(props: {
  params: Promise<{ mint: string }>
}) {
  const { mint } = await props.params
  let dossier: TokenDossier | null = null
  let errorTitle = 'Unable to Load Token Audit'
  let errorMessage = 'No active Solana pool or metadata matched this address.'

  try {
    dossier = await getTokenDossier(mint)
  } catch (err) {
    if (err instanceof InvalidMintError) {
      errorTitle = 'Invalid Solana Mint Address'
    } else if (err instanceof TokenNotFoundError) {
      errorTitle = 'Solana Token Not Found'
    }
    if (err instanceof Error) errorMessage = err.message
  }

  if (!dossier) {
    return (
      <div className="min-h-screen">
        <Masthead activePath="token" />
        <main className="w-full px-4 py-16 sm:px-6 lg:px-8 xl:px-10">
          <div className="editorial-card double-rule-top max-w-2xl rounded-md p-6 space-y-3">
            <h1 className="font-serif-display text-3xl font-bold text-[var(--text-primary)]">{errorTitle}</h1>
            <p className="font-mono-tabular break-all text-xs text-[var(--text-secondary)]">{mint}</p>
            <p className="text-sm text-[var(--text-secondary)]">{errorMessage}</p>
            <div className="pt-2">
              <Link
                href="/"
                className="inline-block rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-1.5 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)]"
              >
                &lt;- Return to Today&apos;s Desk
              </Link>
            </div>
          </div>
        </main>
        <BroadsheetFooter />
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      <Masthead asOf={dossier.asOf} activePath="token" />
      <TokenDossierView dossier={dossier} />
      <BroadsheetFooter />
    </div>
  )
}
