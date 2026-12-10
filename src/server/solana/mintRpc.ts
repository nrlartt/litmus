import type { SolanaMintVerification } from '@/src/lib/forensics/types'
import { getEnv } from '../env'

interface RpcAccountResult {
  result?: {
    context?: { slot?: number }
    value?: {
      owner?: string
      data?: {
        program?: string
        parsed?: {
          type?: string
          info?: {
            decimals?: number
            supply?: string
            mintAuthority?: string | null
            freezeAuthority?: string | null
          }
        }
      }
    } | null
  }
}

function getMainnetRpcCandidates(): string[] {
  const { SOLANA_RPC_URL } = getEnv()
  const heliusKey = process.env.HELIUS_API_KEY?.trim()
  const list: string[] = []
  if (heliusKey && SOLANA_RPC_URL === 'https://api.mainnet-beta.solana.com') {
    list.push(`https://mainnet.helius-rpc.com/?api-key=${heliusKey}`)
  }
  list.push(SOLANA_RPC_URL)
  return list
}

export async function verifySplMintOnChain(mint: string): Promise<SolanaMintVerification> {
  const candidates = getMainnetRpcCandidates()
  let lastError = 'RPC unavailable'

  for (const rpcUrl of candidates) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(rpcUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getAccountInfo',
            params: [mint, { encoding: 'jsonParsed' }],
          }),
          signal: AbortSignal.timeout(5000),
          cache: 'no-store',
        })

        if (!res.ok) {
          lastError = `RPC HTTP ${res.status}`
          continue
        }

        const json = (await res.json()) as RpcAccountResult
        const slot = json.result?.context?.slot ?? null
        const val = json.result?.value
        if (!val) {
          return {
            verified: false,
            slot,
            program: 'Unknown',
            decimals: null,
            supplyUi: null,
            mintAuthority: null,
            freezeAuthority: null,
            error: 'Mint account not found on Solana RPC',
          }
        }

        const owner = val.owner ?? ''
        const program: SolanaMintVerification['program'] =
          owner === 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
            ? 'Token-2022'
            : owner === 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
              ? 'SPL Token'
              : 'Unknown'

        const info = val.data?.parsed?.info
        const decimals = typeof info?.decimals === 'number' ? info.decimals : null
        const rawSupply = info?.supply ? Number(info.supply) : null
        const supplyUi =
          rawSupply !== null && Number.isFinite(rawSupply) && decimals !== null
            ? rawSupply / 10 ** decimals
            : null

        return {
          verified: true,
          slot,
          program,
          decimals,
          supplyUi,
          mintAuthority: info?.mintAuthority ?? null,
          freezeAuthority: info?.freezeAuthority ?? null,
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'RPC unavailable'
      }
    }
  }

  return {
    verified: false,
    slot: null,
    program: 'Unknown',
    decimals: null,
    supplyUi: null,
    mintAuthority: null,
    freezeAuthority: null,
    error: lastError,
  }
}

export async function verifyMemoTransaction(
  signature: string,
  cluster: 'devnet' | 'mainnet-beta',
): Promise<{
  verified: boolean
  slot: number | null
  blockTime: number | null
  memo: string | null
  explorerUrl: string
  error?: string
}> {
  const env = getEnv()
  const rpcUrl =
    cluster === 'mainnet-beta' ? env.SOLANA_RPC_URL : env.NEXT_PUBLIC_SOLANA_RPC_DEVNET
  const explorerUrl =
    cluster === 'mainnet-beta'
      ? `https://explorer.solana.com/tx/${signature}`
      : `https://explorer.solana.com/tx/${signature}?cluster=devnet`

  try {
    const res = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getTransaction',
        params: [signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }],
      }),
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    })

    if (!res.ok) {
      return { verified: false, slot: null, blockTime: null, memo: null, explorerUrl, error: `RPC ${res.status}` }
    }

    const json = (await res.json()) as {
      result?: {
        slot?: number
        blockTime?: number | null
        meta?: { err?: unknown; logMessages?: string[] }
        transaction?: {
          message?: {
            instructions?: Array<{ program?: string; parsed?: unknown }>
          }
        }
      } | null
    }

    const tx = json.result
    if (!tx) {
      return { verified: false, slot: null, blockTime: null, memo: null, explorerUrl, error: 'Transaction not found' }
    }

    const ixList = tx.transaction?.message?.instructions ?? []
    const memoIx = ixList.find(ix => ix.program === 'spl-memo' && typeof ix.parsed === 'string')
    const memoFromLogs = tx.meta?.logMessages?.find(l => l.includes('LITMUS|v1|')) ?? null
    const memo = (typeof memoIx?.parsed === 'string' ? memoIx.parsed : null) ?? memoFromLogs

    return {
      verified: tx.meta?.err == null,
      slot: tx.slot ?? null,
      blockTime: tx.blockTime ?? null,
      memo,
      explorerUrl,
    }
  } catch (err) {
    return {
      verified: false,
      slot: null,
      blockTime: null,
      memo: null,
      explorerUrl,
      error: err instanceof Error ? err.message : 'Verification failed',
    }
  }
}
