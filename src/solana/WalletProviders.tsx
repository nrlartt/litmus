'use client'

import '@solana/wallet-adapter-react-ui/styles.css'

import { clusterApiUrl } from '@solana/web3.js'
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react'
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui'
import { useMemo, type ReactNode } from 'react'
import type { SolanaCluster } from './sealMemo'

export function WalletProviders({
  cluster,
  children,
}: {
  cluster: SolanaCluster
  children: ReactNode
}) {
  const endpoint = useMemo(() => {
    if (cluster === 'mainnet-beta' && process.env.NEXT_PUBLIC_SOLANA_RPC_URL) {
      return process.env.NEXT_PUBLIC_SOLANA_RPC_URL
    }
    return clusterApiUrl(cluster)
  }, [cluster])

  // Empty array lets Wallet Standard auto-detect Phantom, Solflare, Backpack (§16.1)
  const wallets = useMemo(() => [], [])

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect={false}>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  )
}
