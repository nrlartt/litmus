'use client'

import { WalletAdapterNetwork } from '@solana/wallet-adapter-base'
import { ConnectionProvider, useWallet, WalletProvider } from '@solana/wallet-adapter-react'
import { WalletModalProvider, WalletMultiButton } from '@solana/wallet-adapter-react-ui'
import '@solana/wallet-adapter-react-ui/styles.css'
import { PhantomWalletAdapter, SolflareWalletAdapter } from '@solana/wallet-adapter-wallets'
import { createMemoInstruction } from '@solana/spl-memo'
import { clusterApiUrl, Connection, Transaction } from '@solana/web3.js'
import { useMemo, useState, useSyncExternalStore } from 'react'

const noopSubscribe = () => () => {}

interface VerificationResult {
  verified: boolean
  slot: number | null
  blockTime: number | null
  memo: string | null
  explorerUrl: string
  error?: string
}

function StampInner({
  mint,
  memoPayload,
  cluster,
}: {
  mint: string
  memoPayload: string
  cluster: 'devnet' | 'mainnet-beta'
}) {
  const { publicKey, sendTransaction } = useWallet()
  const [signing, setSigning] = useState(false)
  const [txSig, setTxSig] = useState<string | null>(null)
  const [verifyInput, setVerifyInput] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [verification, setVerification] = useState<VerificationResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const origin = useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => '',
  )

  const rpcEndpoint =
    cluster === 'mainnet-beta'
      ? process.env.NEXT_PUBLIC_SOLANA_RPC_MAINNET || clusterApiUrl(WalletAdapterNetwork.Mainnet)
      : process.env.NEXT_PUBLIC_SOLANA_RPC_DEVNET || clusterApiUrl(WalletAdapterNetwork.Devnet)

  async function handleStamp() {
    if (!publicKey) return
    setSigning(true)
    setError(null)
    try {
      const connection = new Connection(rpcEndpoint, 'confirmed')
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed')
      const tx = new Transaction({
        feePayer: publicKey,
        recentBlockhash: blockhash,
      }).add(createMemoInstruction(memoPayload, [publicKey]))

      const sig = await sendTransaction(tx, connection)
      setTxSig(sig)
      setVerifyInput(sig)
      await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed')
      await handleVerify(sig)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transaction cancelled or failed')
    } finally {
      setSigning(false)
    }
  }

  async function handleVerify(overrideSig?: string) {
    const sig = (overrideSig ?? verifyInput).trim()
    if (!sig) return
    setVerifying(true)
    setError(null)
    try {
      const res = await fetch('/api/attest/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ signature: sig, cluster }),
      })
      const json = (await res.json()) as VerificationResult
      setVerification(json)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed')
    } finally {
      setVerifying(false)
    }
  }

  const actionUrl = `${origin}/api/actions/audit/${mint}`
  const dialBlinkUrl = `https://dial.to/?action=${encodeURIComponent(`solana-action:${actionUrl}`)}`

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-3">
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#5C5952]">
          Deterministic SPL Memo Payload
        </div>
        <code className="font-mono-tabular block break-all text-xs font-semibold text-[#141412]">
          {memoPayload}
        </code>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <WalletMultiButton />
        {publicKey && (
          <button
            type="button"
            disabled={signing}
            onClick={handleStamp}
            className="rounded border border-[#141412] bg-[#141412] px-4 py-2.5 font-semibold text-[#FDFBF7] transition hover:bg-[#2c2c28] disabled:opacity-50"
          >
            {signing ? 'Signing Memo…' : `Stamp Audit on Solana (${cluster})`}
          </button>
        )}
      </div>

      {error && (
        <div className="rounded border border-[#C12E26]/40 bg-[#FCEAE8] p-2.5 text-[#C12E26]">
          {error}
        </div>
      )}

      {txSig && (
        <div className="rounded border border-[#0E7650]/40 bg-[#E4F3EC] p-3 text-[#0E7650]">
          Stamped! Signature: <span className="font-mono-tabular break-all">{txSig}</span>
        </div>
      )}

      {/* Verify any signature or inspect Blink */}
      <div className="border-t border-[#DDD7CA] pt-3 space-y-2.5">
        <div className="font-semibold text-[#141412]">Verify Existing Memo Attestation</div>
        <div className="flex gap-2">
          <input
            type="text"
            value={verifyInput}
            onChange={e => setVerifyInput(e.target.value)}
            placeholder="Paste Solana transaction signature…"
            className="w-full rounded border border-[#DDD7CA] bg-[#FDFBF7] px-3 py-1.5 font-mono-tabular text-xs"
          />
          <button
            type="button"
            onClick={() => handleVerify()}
            disabled={verifying || !verifyInput.trim()}
            className="rounded border border-[#141412] px-3 py-1.5 font-semibold text-[#141412] hover:bg-[#141412] hover:text-[#FDFBF7] disabled:opacity-40"
          >
            {verifying ? 'Checking…' : 'Verify'}
          </button>
        </div>

        {verification && (
          <div
            className={`rounded border p-2.5 font-mono-tabular ${
              verification.verified
                ? 'border-[#0E7650]/40 bg-[#E4F3EC] text-[#0E7650]'
                : 'border-[#C12E26]/40 bg-[#FCEAE8] text-[#C12E26]'
            }`}
          >
            {verification.verified ? (
              <div>
                Verified at Slot #{verification.slot} · Memo: {verification.memo ?? 'Matched'}{' '}
                <a
                  href={verification.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-bold ml-1"
                >
                  Explorer ↗
                </a>
              </div>
            ) : (
              <div>{verification.error || 'Transaction not confirmed'}</div>
            )}
          </div>
        )}
      </div>

      {/* Solana Action / Blink */}
      <div className="border-t border-[#DDD7CA] pt-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-[#141412]">Solana Action / Blink Endpoint</span>
          <a
            href={dialBlinkUrl}
            target="_blank"
            rel="noreferrer"
            className="font-mono-tabular text-[#1E4D8C] underline"
          >
            Preview in Dialect ↗
          </a>
        </div>
        <code className="font-mono-tabular block break-all rounded border border-[#DDD7CA] bg-[#F6F3EC] p-2 text-[11px] text-[#5C5952]">
          {actionUrl}
        </code>
      </div>
    </div>
  )
}

export function SolanaStampPanel({ mint, memoPayload }: { mint: string; memoPayload: string }) {
  const [cluster, setCluster] = useState<'devnet' | 'mainnet-beta'>('devnet')

  const endpoint = useMemo(
    () =>
      cluster === 'mainnet-beta'
        ? process.env.NEXT_PUBLIC_SOLANA_RPC_MAINNET || clusterApiUrl(WalletAdapterNetwork.Mainnet)
        : process.env.NEXT_PUBLIC_SOLANA_RPC_DEVNET || clusterApiUrl(WalletAdapterNetwork.Devnet),
    [cluster],
  )

  const wallets = useMemo(() => [new PhantomWalletAdapter(), new SolflareWalletAdapter()], [])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#5C5952]">
          Anchor a tamper-evident snapshot of this audit to Solana using SPL Memo, or share via Solana Blinks.
        </p>
        <div className="flex rounded border border-[#DDD7CA] bg-[#F6F3EC] p-0.5 font-mono-tabular text-xs">
          {(['devnet', 'mainnet-beta'] as const).map(c => (
            <button
              key={c}
              type="button"
              onClick={() => setCluster(c)}
              className={`rounded px-2.5 py-1 ${
                cluster === c ? 'bg-[#141412] text-[#FDFBF7]' : 'text-[#5C5952]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <ConnectionProvider endpoint={endpoint}>
        <WalletProvider wallets={wallets} autoConnect={false}>
          <WalletModalProvider>
            <StampInner mint={mint} memoPayload={memoPayload} cluster={cluster} />
          </WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </div>
  )
}
