'use client'

import { WalletAdapterNetwork } from '@solana/wallet-adapter-base'
import { ConnectionProvider, useWallet, WalletProvider } from '@solana/wallet-adapter-react'
import { WalletModalProvider, WalletMultiButton } from '@solana/wallet-adapter-react-ui'
import '@solana/wallet-adapter-react-ui/styles.css'
import { PhantomWalletAdapter } from '@solana/wallet-adapter-phantom'
import { SolflareWalletAdapter } from '@solana/wallet-adapter-solflare'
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
  const [copiedMemo, setCopiedMemo] = useState(false)
  const fallbackOrigin = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')
  const origin = useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => fallbackOrigin,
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
      await connection.confirmTransaction(
        { signature: sig, blockhash, lastValidBlockHeight },
        'confirmed',
      )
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
    <div className="grid gap-6 lg:grid-cols-12 text-xs">
      {/* Left: SPL Memo Stamp & Verifier */}
      <div className="space-y-4 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 lg:col-span-7">
        <div className="flex items-center justify-between">
          <span className="font-mono-tabular text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            SPL Memo Attestation Payload
          </span>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(memoPayload)
              setCopiedMemo(true)
              setTimeout(() => setCopiedMemo(false), 1500)
            }}
            className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono-tabular text-[10px] font-semibold text-[var(--text-primary)]"
          >
            {copiedMemo ? 'Copied!' : 'Copy Memo'}
          </button>
        </div>

        <code className="font-mono-tabular block break-all rounded border border-[var(--panel-border)] bg-[var(--panel-inset)] p-3 text-xs font-semibold text-[var(--emerald)]">
          {memoPayload}
        </code>

        <div className="flex flex-wrap items-center gap-3">
          <WalletMultiButton />
          {publicKey && (
            <button
              type="button"
              disabled={signing}
              onClick={handleStamp}
              className="rounded-md bg-[var(--btn-primary-bg)] px-4 py-2.5 font-mono-tabular font-semibold text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)] disabled:opacity-50"
            >
              {signing ? 'Signing Memo...' : `Stamp Audit on Solana (${cluster})`}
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

        <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
          <div className="font-semibold text-[var(--text-primary)]">
            Verify Existing Memo Transaction
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={verifyInput}
              onChange={e => setVerifyInput(e.target.value)}
              placeholder="Paste Solana tx signature..."
              className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono-tabular text-xs text-[var(--text-primary)]"
            />
            <button
              type="button"
              onClick={() => handleVerify()}
              disabled={verifying || !verifyInput.trim()}
              className="rounded-md border border-[var(--text-primary)] px-3 py-1.5 font-mono-tabular font-semibold text-[var(--text-primary)] hover:bg-[var(--btn-primary-bg)] hover:text-[var(--btn-primary-text)] disabled:opacity-40"
            >
              {verifying ? 'Checking...' : 'Verify'}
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
                  Verified Slot #{verification.slot} | Memo: {verification.memo ?? 'Matched'}{' '}
                  <a
                    href={verification.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-1 font-bold underline"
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
      </div>

      {/* Right: Solana Action / Blink Card (Theme-Adaptive) */}
      <div className="obsidian-panel flex flex-col justify-between rounded-md p-4 lg:col-span-5 space-y-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono-tabular text-[10px] font-bold uppercase tracking-widest text-[var(--emerald)]">
              Solana Action v2.2 (Blink)
            </span>
            <a
              href={actionUrl}
              target="_blank"
              rel="noreferrer"
              className="font-mono-tabular text-[11px] text-[var(--cobalt)] underline"
            >
              Inspect JSON ↗
            </a>
          </div>
          <h3 className="font-serif-display text-lg font-bold text-[var(--text-primary)]">
            One-Click Blink Stamping
          </h3>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Share the Action URL below in any Blink-compatible Solana wallet or client to let readers stamp this snapshot directly on-chain.
          </p>
          <code className="font-mono-tabular block break-all rounded border border-[var(--panel-border)] bg-[var(--panel-inset)] p-2.5 text-[11px] text-[var(--text-primary)]">
            {actionUrl}
          </code>
        </div>

        <a
          href={dialBlinkUrl}
          target="_blank"
          rel="noreferrer"
          className="block rounded-md bg-[var(--btn-primary-bg)] px-4 py-2 text-center font-mono-tabular text-xs font-bold text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
        >
          Preview in Dialect ↗
        </a>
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
        <p className="text-xs text-[var(--text-secondary)]">
          Anchor a tamper-evident SHA-256 audit fingerprint on Solana via SPL Memo, or share via Blinks.
        </p>
        <div className="flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 font-mono-tabular text-xs">
          {(['devnet', 'mainnet-beta'] as const).map(c => (
            <button
              key={c}
              type="button"
              onClick={() => setCluster(c)}
              className={`rounded px-2.5 py-1 ${
                cluster === c ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {c === 'devnet' ? 'devnet (free test)' : c}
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
