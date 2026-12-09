export const POLICY = {
  deadLiquidity: 1_000, thinLiquidity: 25_000, deadDrawdown: .95,
  rankedCount: 20, maxTokens: 200, historyDays: 30, signatureLimit: 1000,
  maxTradeRows: 300, cacheMs: 15 * 60_000, perMinute: 6
} as const
export const WSOL = 'So11111111111111111111111111111111111111112'
export const FIXED_IDS = new Set(['solana','wrapped-solana','usd-coin','tether','jupiter-exchange-solana'])
