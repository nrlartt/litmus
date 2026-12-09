'use client'

import { createMemoInstruction } from '@solana/spl-memo'
import { useConnection, useWallet } from '@solana/wallet-adapter-react'
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui'
import { ComputeBudgetProgram, Transaction } from '@solana/web3.js'
import { useEffect, useState } from 'react'
import { useFilmStore } from '../film/store'
import { buildSealMemo, getSolscanUrl, type SolanaCluster } from '../solana/sealMemo'
import { WalletProviders } from '../solana/WalletProviders'
import { formatAddressShort } from '../story/format'
import type { StoryJSON } from '../story/types'

function mapWalletError(err: unknown): string {
  const msg = ((err as Error)?.message || '').toLowerCase()
  if (msg.includes('user rejected') || msg.includes('rejected the request') || msg.includes('cancelled')) {
    return 'No worries, nothing was signed.'
  }
  if (msg.includes('insufficient') || msg.includes('0x1') || msg.includes('no balance')) {
    return 'Not enough SOL for the network fee.'
  }
  if (msg.includes('timeout') || msg.includes('was not confirmed in')) {
    return 'Still confirming… check Solscan in a moment.'
  }
  if (msg.includes('not installed') || msg.includes('walletnotconnected') || msg.includes('wallet not found')) {
    return 'Connect a Solana wallet (Phantom, Solflare, or Backpack) to seal.'
  }
  return (err as Error)?.message || 'Failed to broadcast seal transaction.'
}

function SealModalInner({
  story,
  cluster,
  onClusterChange,
  onClose,
}: {
  story: StoryJSON
  cluster: SolanaCluster
  onClusterChange: (c: SolanaCluster) => void
  onClose: () => void
}) {
  const { connection } = useConnection()
  const { publicKey, sendTransaction } = useWallet()
  const setSealedSig = useFilmStore((s) => s.setSealedSig)

  const [balanceSol, setBalanceSol] = useState<number | null>(null)
  const [status, setStatus] = useState<'idle' | 'signing' | 'confirming' | 'verifying' | 'sealed'>('idle')
  const [sig, setSig] = useState<string | null>(null)
  const [signerAddr, setSignerAddr] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const memo = buildSealMemo(story)

  useEffect(() => {
    let alive = true
    if (!publicKey) {
      return
    }
    connection
      .getBalance(publicKey, 'confirmed')
      .then((lamports) => {
        if (alive) setBalanceSol(lamports / 1e9)
      })
      .catch(() => {
        if (alive) setBalanceSol(null)
      })
    return () => {
      alive = false
    }
  }, [publicKey, connection])

  const sendWithRetry = async (attempt = 0): Promise<string> => {
    if (!publicKey) throw new Error('Wallet not found')

    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed')
    const tx = new Transaction({
      feePayer: publicKey,
      blockhash,
      lastValidBlockHeight,
    })

    tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: 50_000 }))
    if (cluster === 'mainnet-beta') {
      tx.add(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 5_000 }))
    }
    tx.add(createMemoInstruction(memo, [publicKey]))

    try {
      setStatus('signing')
      const txSig = await sendTransaction(tx, connection)
      setStatus('confirming')
      await connection.confirmTransaction(
        { signature: txSig, blockhash, lastValidBlockHeight },
        'confirmed',
      )
      return txSig
    } catch (err) {
      const m = ((err as Error)?.message || '').toLowerCase()
      if (attempt === 0 && (m.includes('blockhash') || m.includes('expired'))) {
        return sendWithRetry(1)
      }
      throw err
    }
  }

  const handleSeal = async () => {
    if (!publicKey) {
      setErrorMsg('Connect a Solana wallet first.')
      return
    }
    setErrorMsg(null)
    try {
      const txSig = await sendWithRetry(0)
      setStatus('verifying')
      setSig(txSig)
      setSignerAddr(publicKey.toBase58())

      const verifyRes = await fetch(
        `/api/seal/verify?sig=${encodeURIComponent(txSig)}&cluster=${encodeURIComponent(cluster)}&hash=${encodeURIComponent(story.hash)}&address=${encodeURIComponent(story.address)}`,
      )
      const verifyData = (await verifyRes.json()) as {
        verified?: boolean
        matches?: boolean
      }

      if (typeof window !== 'undefined') {
        window.localStorage.setItem(
          `wp:seal:${story.address}`,
          JSON.stringify({
            sig: txSig,
            cluster,
            sealedAt: Math.floor(Date.now() / 1000),
            signer: publicKey.toBase58(),
            verified: Boolean(verifyData.verified && verifyData.matches),
          }),
        )
      }

      setSealedSig(txSig)
      setStatus('sealed')
    } catch (err) {
      setStatus('idle')
      const m = ((err as Error)?.message || '').toLowerCase()
      if (m.includes('blockhash') || m.includes('expired')) {
        setErrorMsg('The network was busy. Try again.')
      } else {
        setErrorMsg(mapWalletError(err))
      }
    }
  }

  const isSelfSealed = signerAddr !== null && signerAddr === story.address

  return (
    <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#121216] p-5 text-white shadow-2xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="seal-modal-title" className="text-lg font-semibold">
            Seal on Solana
          </h2>
          <p className="mt-0.5 text-xs text-white/65">
            Sign an SPL Memo pinning this portrait&apos;s cryptographic hash on-chain.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close seal modal"
          className="rounded-lg border border-white/15 px-2.5 py-1 text-xs text-white/75 hover:bg-white/10"
        >
          Close
        </button>
      </div>

      {/* Cluster Switch */}
      <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/40 p-2">
        <div className="flex gap-1.5">
          {(['devnet', 'mainnet-beta'] as SolanaCluster[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onClusterChange(c)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                cluster === c ? 'bg-[#2B66FA] text-white' : 'text-white/70 hover:text-white'
              }`}
            >
              {c === 'devnet' ? 'Devnet (free)' : 'Mainnet'}
            </button>
          ))}
        </div>
        <span className="font-mono text-[11px] text-white/60">
          {cluster === 'mainnet-beta' ? '~0.000005 SOL fee' : 'Testnet · Zero cost'}
        </span>
      </div>

      {/* Wallet Connect + Balance */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
        <WalletMultiButton />
        {publicKey && balanceSol !== null && (
          <span className="font-mono text-xs text-white/80">
            Balance: {balanceSol.toFixed(4)} SOL
          </span>
        )}
      </div>

      {cluster === 'devnet' && publicKey && balanceSol !== null && balanceSol < 0.0001 && (
        <p className="mt-2.5 rounded-lg bg-amber-500/20 px-3 py-2 text-xs text-amber-200">
          You need a little devnet SOL.{' '}
          <a
            href="https://faucet.solana.com"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Get some at faucet.solana.com
          </a>
        </p>
      )}

      {/* Memo Preview */}
      <div className="mt-3 rounded-xl border border-white/10 bg-black/50 p-3">
        <div className="text-[11px] font-medium uppercase tracking-wider text-white/50">
          SPL Memo payload ({memo.length} bytes)
        </div>
        <code className="mt-1 block break-all font-mono text-[11px] text-[#A8E6CF]">
          {memo}
        </code>
      </div>

      {errorMsg && (
        <p className="mt-3 rounded-lg bg-[#C2333A]/25 px-3 py-2 text-xs text-[#FFD4D6]">
          {errorMsg}
        </p>
      )}

      {status === 'sealed' && sig && (
        <div className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3 text-xs text-emerald-100">
          <div className="flex items-center justify-between gap-2 font-semibold">
            <span>
              {isSelfSealed
                ? 'Self-sealed ✓'
                : `Sealed by ${signerAddr ? formatAddressShort(signerAddr) : 'wallet'} ✓`}
            </span>
            <a
              href={getSolscanUrl(sig, cluster)}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              View on Solscan
            </a>
          </div>
          <div className="mt-1 break-all font-mono text-[11px] opacity-80">{sig}</div>
        </div>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          disabled={!publicKey || (status !== 'idle' && status !== 'sealed')}
          onClick={handleSeal}
          className="rounded-xl bg-[#2B66FA] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-45"
        >
          {status === 'signing'
            ? 'Approve in wallet…'
            : status === 'confirming'
              ? 'Confirming on Solana…'
              : status === 'verifying'
                ? 'Verifying memo…'
                : status === 'sealed'
                  ? 'Seal again'
                  : 'Sign & Seal Memo'}
        </button>
      </div>
    </div>
  )
}

export function SealModal({
  open,
  onClose,
  story,
}: {
  open: boolean
  onClose: () => void
  story: StoryJSON
}) {
  const defaultCluster: SolanaCluster =
    process.env.NEXT_PUBLIC_DEFAULT_CLUSTER === 'mainnet-beta' ? 'mainnet-beta' : 'devnet'
  const [cluster, setCluster] = useState<SolanaCluster>(defaultCluster)

  if (!open) return null

  return (
    <div
      data-testid="seal-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="seal-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <WalletProviders cluster={cluster}>
        <SealModalInner
          story={story}
          cluster={cluster}
          onClusterChange={setCluster}
          onClose={onClose}
        />
      </WalletProviders>
    </div>
  )
}
