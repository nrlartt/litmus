import { z } from 'zod'

export function parseDecimal(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

const NullableDecimal = z.union([z.string(), z.number(), z.null()]).optional()

// E1: Wallet token balances
export const E1BalanceItemSchema = z.object({
  network: z.string(),
  address: z.string(),
  token_type: z.enum(['native', 'spl', 'erc20']).or(z.string()),
  name: z.string().nullable().optional().default(''),
  symbol: z.string().nullable().optional().default(''),
  decimals: z.number().int().nonnegative().nullable().optional().default(0),
  coingecko_coin_id: z.string().nullable().optional().default(null),
  balance_raw: z.string().nullable().optional().default('0'),
  balance: NullableDecimal,
  price_usd: NullableDecimal,
  value_usd: NullableDecimal,
  h24_price_change_percentage: NullableDecimal,
  total_reserve_in_usd: NullableDecimal,
})

export const E1BalancesResponseSchema = z.object({
  data: z.object({
    attributes: z.object({
      wallet_address: z.string(),
      total_value_usd: NullableDecimal,
      total_holdings: z.number().int().nonnegative(),
      balances: z.array(E1BalanceItemSchema),
    }),
  }),
})

// E2: Tokens data multi
export const E2TokenItemSchema = z.object({
  id: z.string(),
  attributes: z.object({
    address: z.string(),
    name: z.string().nullable().optional().default(''),
    symbol: z.string().nullable().optional().default(''),
    decimals: z.number().int().nullable().optional(),
    image_url: z.string().nullable().optional().default(null),
    coingecko_coin_id: z.string().nullable().optional().default(null),
    price_usd: NullableDecimal,
    fdv_usd: NullableDecimal,
    market_cap_usd: NullableDecimal,
    total_reserve_in_usd: NullableDecimal,
    volume_usd: z.object({ h24: NullableDecimal }).optional(),
    last_trade_timestamp: z.union([z.string(), z.number(), z.null()]).optional(),
    launchpad_details: z
      .object({
        completed: z.boolean().optional(),
      })
      .nullable()
      .optional(),
  }),
  relationships: z
    .object({
      top_pools: z
        .object({
          data: z.array(z.object({ id: z.string() })).optional().default([]),
        })
        .optional(),
    })
    .optional(),
})

export const E2MultiResponseSchema = z.object({
  data: z.array(E2TokenItemSchema),
})

// E3: Token info
export const E3InfoResponseSchema = z.object({
  data: z.object({
    attributes: z.object({
      gt_score: z.number().nullable().optional().default(null),
      gt_verified: z.boolean().nullable().optional().default(null),
      mint_authority: z.string().nullable().optional().default(null),
      freeze_authority: z.string().nullable().optional().default(null),
      is_honeypot: z.enum(['yes', 'no', 'unknown']).or(z.string()).nullable().optional(),
      is_nsfw: z.boolean().nullable().optional().default(false),
      image: z.object({ small: z.string().nullable().optional() }).optional(),
      holders: z
        .object({
          count: z.number().nullable().optional().default(null),
          distribution_percentage: z
            .object({
              top_10: NullableDecimal,
            })
            .optional(),
        })
        .nullable()
        .optional(),
      categories: z.array(z.string()).nullable().optional().default([]),
    }),
  }),
})

// E4: OHLCV
export const E4OhlcvResponseSchema = z.object({
  data: z.object({
    attributes: z.object({
      ohlcv_list: z.array(z.tuple([z.number(), z.number(), z.number(), z.number(), z.number(), z.number()])),
    }),
  }),
})

// E5: Top pools
export const E5PoolsResponseSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      attributes: z.object({
        address: z.string(),
      }),
    }),
  ),
})

// E6: Wallet trades
export const E6TradesResponseSchema = z.object({
  data: z.array(
    z.object({
      attributes: z.object({
        block_timestamp: z.string(),
        tx_hash: z.string(),
        kind: z.enum(['buy', 'sell']).or(z.string()),
        from_token_address: z.string(),
        to_token_address: z.string(),
        volume_in_usd: NullableDecimal,
        pool_dex: z.string().nullable().optional().default(null),
        is_anomalous: z.boolean().optional().default(false),
      }),
    }),
  ),
  meta: z
    .object({
      next_cursor: z.string().nullable().optional().default(null),
    })
    .optional(),
})

// E7: Wallet PnL
export const E7PnlResponseSchema = z.object({
  data: z.object({
    attributes: z.object({
      total_realized_pnl_usd: NullableDecimal,
      total_unrealized_pnl_usd: NullableDecimal,
      total_tokens: z.number().optional(),
    }),
  }),
})

// E8: Simple token price
export const E8SimplePriceResponseSchema = z.object({
  data: z.object({
    attributes: z.object({
      token_prices: z.record(z.string(), NullableDecimal).optional().default({}),
      h24_price_change_percentage: z.record(z.string(), NullableDecimal).optional().default({}),
      total_reserve_in_usd: z.record(z.string(), NullableDecimal).optional().default({}),
      market_cap_usd: z.record(z.string(), NullableDecimal).optional().default({}),
    }),
  }),
})

// E9 (script only): Top holders
export const E9TopHoldersResponseSchema = z.object({
  data: z.object({
    attributes: z.object({
      holders: z.array(
        z.object({
          address: z.string(),
          label: z.string().nullable().optional().default(null),
        }),
      ),
    }),
  }),
})
