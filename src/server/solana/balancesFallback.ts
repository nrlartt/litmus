import { SOL_MINT } from '@/src/config/mints'
import { solanaRpc } from './rpc'
import type { Holding } from '@/src/story/types'

const SPL_TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'

interface RpcTokenAccount {
  account: {
    data: {
      parsed: {
        info: {
          mint: string
          tokenAmount: {
            uiAmountString?: string
            amount?: string
            decimals: number
          }
        }
      }
    }
  }
}

export async function fetchBalancesFromRpcFallback(
  address: string,
  opts?: { deadlineMs?: number; countCall?: () => void },
): Promise<{ holdings: Holding[]; nftCount: number }> {
  const [solLamportsRes, splRes, t22Res] = await Promise.all([
    solanaRpc<{ value: number }>('getBalance', [address], opts),
    solanaRpc<{ value: RpcTokenAccount[] }>(
      'getTokenAccountsByOwner',
      [address, { programId: SPL_TOKEN_PROGRAM }, { encoding: 'jsonParsed' }],
      opts,
    ),
    solanaRpc<{ value: RpcTokenAccount[] }>(
      'getTokenAccountsByOwner',
      [address, { programId: TOKEN_2022_PROGRAM }, { encoding: 'jsonParsed' }],
      opts,
    ),
  ])

  const byMint = new Map<string, Holding>()
  const solAmt = (solLamportsRes?.value ?? 0) / 1e9
  if (solAmt > 0) {
    byMint.set(SOL_MINT, {
      mint: SOL_MINT,
      isNative: true,
      symbol: 'SOL',
      name: 'Solana',
      decimals: 9,
      amount: solAmt,
      priceUsd: null,
      valueUsd: null,
      change24hPct: null,
      liquidityUsd: null,
      coingeckoId: 'solana',
      imageUrl: null,
      volume24hUsd: null,
      lastTradeAt: null,
      launchpadCompleted: null,
    })
  }

  let nftCount = 0
  const allAccounts = [...(splRes?.value ?? []), ...(t22Res?.value ?? [])]
  for (const acct of allAccounts) {
    const info = acct.account?.data?.parsed?.info
    if (!info) continue
    const decimals = info.tokenAmount.decimals
    const uiAmt = info.tokenAmount.uiAmountString
      ? Number(info.tokenAmount.uiAmountString)
      : Number(info.tokenAmount.amount ?? '0') / 10 ** decimals
    if (!Number.isFinite(uiAmt) || uiAmt <= 0) continue

    if (decimals === 0 && uiAmt === 1) {
      nftCount++
      continue
    }

    const prev = byMint.get(info.mint)
    if (prev) {
      prev.amount += uiAmt
    } else {
      byMint.set(info.mint, {
        mint: info.mint,
        isNative: false,
        symbol: info.mint.slice(0, 4),
        name: info.mint.slice(0, 6),
        decimals,
        amount: uiAmt,
        priceUsd: null,
        valueUsd: null,
        change24hPct: null,
        liquidityUsd: null,
        coingeckoId: null,
        imageUrl: null,
        volume24hUsd: null,
        lastTradeAt: null,
        launchpadCompleted: null,
      })
    }
  }

  return { holdings: Array.from(byMint.values()), nftCount }
}
