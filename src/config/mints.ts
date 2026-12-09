export const SOL_MINT = 'So11111111111111111111111111111111111111112'
export const NATIVE_SOL_SYSTEM_ADDRESS = '11111111111111111111111111111111'

export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const USDT_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'
export const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
export const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

export const CANONICAL_MINTS: Record<string, string> = {
  SOL: SOL_MINT,
  WSOL: SOL_MINT,
  USDC: USDC_MINT,
  USDT: USDT_MINT,
  JUP: JUP_MINT,
  BONK: BONK_MINT,
}

export const KNOWN_STABLE_MINTS = new Set<string>([USDC_MINT, USDT_MINT])
export const KNOWN_STABLE_SYMBOLS = new Set<string>(['USDC', 'USDT', 'PYUSD', 'USDS', 'USDE'])

export function isStablecoin(opts: {
  mint: string
  symbol: string
  coingeckoId: string | null
  priceUsd: number | null
}): boolean {
  if (KNOWN_STABLE_MINTS.has(opts.mint)) return true
  const symUpper = opts.symbol.trim().toUpperCase()
  const priceOk = opts.priceUsd !== null && opts.priceUsd >= 0.97 && opts.priceUsd <= 1.03
  if (KNOWN_STABLE_SYMBOLS.has(symUpper) && (opts.priceUsd === null || priceOk)) {
    return true
  }
  if (opts.coingeckoId && /usd/i.test(opts.coingeckoId) && priceOk) {
    return true
  }
  return false
}
