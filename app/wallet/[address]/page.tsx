import { BroadsheetFooter } from '@/src/components/BroadsheetFooter'
import { Masthead } from '@/src/components/Masthead'
import { WalletScannerView } from '@/src/components/WalletScannerView'
import { shortAddr } from '@/src/lib/forensics/format'
import type { WalletRiskReport } from '@/src/lib/forensics/types'
import { getWalletRiskReport } from '@/src/server/coingecko/service'
import type { Metadata } from 'next'

export const dynamic = 'force-dynamic'

export async function generateMetadata(props: {
  params: Promise<{ address: string }>
}): Promise<Metadata> {
  const { address } = await props.params
  return {
    title: `Wallet Check ${shortAddr(address)}`,
    description: 'Solana portfolio quality, wash-risk exposure, and exit slippage audit.',
    openGraph: {
      images: [`/api/og/wallet/${address}`],
    },
    twitter: {
      card: 'summary_large_image',
      images: [`/api/og/wallet/${address}`],
    },
  }
}

export default async function WalletAddressPage(props: {
  params: Promise<{ address: string }>
}) {
  const { address } = await props.params
  let report: WalletRiskReport | null = null
  let errorMsg: string | null = null

  try {
    report = await getWalletRiskReport(address)
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : 'Unable to scan Solana wallet.'
  }

  return (
    <div className="min-h-screen bg-[#F6F3EC]">
      <Masthead asOf={report?.asOf} activePath="wallet" />
      {errorMsg && (
        <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-8">
          <div className="rounded border border-[#C12E26]/40 bg-[#FCEAE8] p-4 text-sm text-[#C12E26]">
            {errorMsg}
          </div>
        </div>
      )}
      <WalletScannerView report={report} />
      <BroadsheetFooter />
    </div>
  )
}
