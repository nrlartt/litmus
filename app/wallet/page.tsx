import { BroadsheetFooter } from '@/src/components/BroadsheetFooter'
import { Masthead } from '@/src/components/Masthead'
import { WalletScannerView } from '@/src/components/WalletScannerView'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Solana Wallet Exposure Check',
  description:
    'Connect a Solana wallet or paste any public address to measure wash-risk exposure and exact position exit slippage.',
}

export default function WalletIndexPage() {
  return (
    <div className="min-h-screen bg-[#F6F3EC]">
      <Masthead activePath="wallet" />
      <WalletScannerView report={null} />
      <BroadsheetFooter />
    </div>
  )
}
