import {
  computeOhlcvChange24h,
  extractPoolTokenPrice,
  getPoolTokenRole,
  isSpoofedReservePool,
  sanitizeAndRankTokenPools,
  type RawPoolItem,
} from '@/src/server/coingecko/poolSelection'
import { describe, expect, it } from 'vitest'

const SOL_MINT = 'So11111111111111111111111111111111111111112'
const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

function makePool(opts: {
  address: string
  name: string
  baseMint: string
  quoteMint: string
  reserveUsd: number
  volume24h: number
  basePriceUsd: number
  quotePriceUsd: number
  change24h?: number
}): RawPoolItem {
  return {
    id: `solana_${opts.address}`,
    type: 'pool',
    attributes: {
      address: opts.address,
      name: opts.name,
      base_token_price_usd: opts.basePriceUsd,
      quote_token_price_usd: opts.quotePriceUsd,
      reserve_in_usd: opts.reserveUsd,
      volume_usd: { h24: opts.volume24h },
      price_change_percentage: { h24: opts.change24h ?? 0 },
    },
    relationships: {
      base_token: { data: { id: `solana_${opts.baseMint}` } },
      quote_token: { data: { id: `solana_${opts.quoteMint}` } },
      dex: { data: { id: 'pumpswap' } },
    },
  }
}

describe('CoinGecko pool selection and price role sanitization', () => {
  it('flags extreme multi-million spoofed reserve pools with tiny turnover', () => {
    const spoofed = makePool({
      address: 'spoof1',
      name: 'MONERO / SOL',
      baseMint: 'FakeMoneroMint',
      quoteMint: SOL_MINT,
      reserveUsd: 1_849_629_378,
      volume24h: 4_011_167,
      basePriceUsd: 284.538,
      quotePriceUsd: 57.95,
    })
    const genuine = makePool({
      address: 'real1',
      name: 'SOL / USDC',
      baseMint: SOL_MINT,
      quoteMint: USDC_MINT,
      reserveUsd: 14_200_000,
      volume24h: 64_770_000,
      basePriceUsd: 58.13,
      quotePriceUsd: 1.0,
      change24h: -5.76,
    })

    expect(isSpoofedReservePool(spoofed)).toBe(true)
    expect(isSpoofedReservePool(genuine)).toBe(false)
  })

  it('selects real SOL/USDC base pools over quote-side spoofed pools', () => {
    const spoofedMoneroSol = makePool({
      address: 'spoofMonero',
      name: 'MONERO / SOL',
      baseMint: 'FakeMonero',
      quoteMint: SOL_MINT,
      reserveUsd: 1_849_000_000,
      volume24h: 4_000_000,
      basePriceUsd: 284.538,
      quotePriceUsd: 57.95,
      change24h: 120,
    })
    const genuineSolUsdc = makePool({
      address: 'solUsdc',
      name: 'SOL / USDC',
      baseMint: SOL_MINT,
      quoteMint: USDC_MINT,
      reserveUsd: 14_200_000,
      volume24h: 64_770_000,
      basePriceUsd: 58.13,
      quotePriceUsd: 1.0,
      change24h: -5.76,
    })
    const genuineSolUsdt = makePool({
      address: 'solUsdt',
      name: 'SOL / USDT',
      baseMint: SOL_MINT,
      quoteMint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
      reserveUsd: 4_800_000,
      volume24h: 11_200_000,
      basePriceUsd: 58.11,
      quotePriceUsd: 0.999,
      change24h: -5.7,
    })
    const genuineSolPyusd = makePool({
      address: 'solPyusd',
      name: 'SOL / PYUSD',
      baseMint: SOL_MINT,
      quoteMint: '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo',
      reserveUsd: 2_400_000,
      volume24h: 3_100_000,
      basePriceUsd: 58.1,
      quotePriceUsd: 1.0,
      change24h: -5.65,
    })

    const ranked = sanitizeAndRankTokenPools(
      [spoofedMoneroSol, genuineSolUsdt, genuineSolUsdc, genuineSolPyusd],
      SOL_MINT,
    )

    expect(ranked.primaryPool?.attributes.address).toBe('solUsdc')
    expect(ranked.primaryBasePool?.attributes.address).toBe('solUsdc')
    expect(ranked.auditPools).toHaveLength(3)
    expect(extractPoolTokenPrice(ranked.primaryPool!, SOL_MINT)).toBeCloseTo(58.13, 2)
  })

  it('extracts quote_token_price_usd cleanly for quote-only assets like USDC without copying base deltas', () => {
    const spoofedStellar = makePool({
      address: 'stellarSpoof',
      name: 'STELLAR / USDC',
      baseMint: 'FakeStellar',
      quoteMint: USDC_MINT,
      reserveUsd: 1_822_349_420,
      volume24h: 1_702_157,
      basePriceUsd: 0.1219,
      quotePriceUsd: 1.0029,
      change24h: 0.11,
    })
    const realSolUsdc = makePool({
      address: 'solUsdc',
      name: 'SOL / USDC',
      baseMint: SOL_MINT,
      quoteMint: USDC_MINT,
      reserveUsd: 14_202_455,
      volume24h: 64_760_895,
      basePriceUsd: 58.13,
      quotePriceUsd: 0.999,
      change24h: -5.76,
    })

    const ranked = sanitizeAndRankTokenPools([spoofedStellar, realSolUsdc], USDC_MINT)

    expect(ranked.primaryBasePool).toBeNull()
    expect(ranked.primaryPool?.attributes.address).toBe('solUsdc')
    expect(ranked.auditPools.map(p => p.attributes.address)).toEqual(['solUsdc'])
    expect(getPoolTokenRole(ranked.primaryPool!, USDC_MINT)).toBe('quote')
    expect(extractPoolTokenPrice(ranked.primaryPool!, USDC_MINT)).toBeCloseTo(0.999, 3)

    const pct24 = computeOhlcvChange24h(
      [
        [1700086400, 1.0, 1.001, 0.999, 1.001, 1000],
        [1700000000, 1.0, 1.001, 0.999, 1.0, 1000],
      ],
      [],
    )
    expect(pct24).toBeCloseTo(0.1, 2)
  })
})
