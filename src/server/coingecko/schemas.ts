import { z } from 'zod'

const NumLike = z.union([z.number(), z.string()]).nullable().optional()

const TxWindowSchema = z
  .object({
    buys: z.coerce.number().optional().default(0),
    sells: z.coerce.number().optional().default(0),
    buyers: z.coerce.number().optional().default(0),
    sellers: z.coerce.number().optional().default(0),
    unique_traders: z.coerce.number().optional().default(0),
  })
  .passthrough()

export const PoolItemSchema = z
  .object({
    id: z.string(),
    type: z.string().optional(),
    attributes: z
      .object({
        address: z.string(),
        name: z.string(),
        pool_created_at: z.string().nullable().optional(),
        base_token_price_usd: NumLike,
        quote_token_price_usd: NumLike,
        fdv_usd: NumLike,
        market_cap_usd: NumLike,
        reserve_in_usd: NumLike,
        price_change_percentage: z
          .object({
            m5: NumLike,
            m15: NumLike,
            m30: NumLike,
            h1: NumLike,
            h6: NumLike,
            h24: NumLike,
          })
          .passthrough()
          .optional(),
        volume_usd: z
          .object({
            m5: NumLike,
            m15: NumLike,
            m30: NumLike,
            h1: NumLike,
            h6: NumLike,
            h24: NumLike,
          })
          .passthrough()
          .optional(),
        transactions: z
          .object({
            m5: TxWindowSchema.optional(),
            m15: TxWindowSchema.optional(),
            m30: TxWindowSchema.optional(),
            h1: TxWindowSchema.optional(),
            h6: TxWindowSchema.optional(),
            h24: TxWindowSchema.optional(),
          })
          .passthrough()
          .optional(),
      })
      .passthrough(),
    relationships: z
      .object({
        base_token: z.object({ data: z.object({ id: z.string() }).nullable().optional() }).optional(),
        quote_token: z.object({ data: z.object({ id: z.string() }).nullable().optional() }).optional(),
        dex: z.object({ data: z.object({ id: z.string() }).nullable().optional() }).optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough()

export const IncludedEntitySchema = z
  .object({
    id: z.string(),
    type: z.string(),
    attributes: z
      .object({
        address: z.string().optional(),
        name: z.string().optional(),
        symbol: z.string().optional(),
        image_url: z.string().nullable().optional(),
      })
      .passthrough(),
  })
  .passthrough()

export const PoolsListResponseSchema = z
  .object({
    data: z.array(PoolItemSchema).default([]),
    included: z.array(IncludedEntitySchema).optional().default([]),
  })
  .passthrough()

export const TokenInfoResponseSchema = z
  .object({
    data: z
      .object({
        id: z.string().optional(),
        attributes: z
          .object({
            address: z.string(),
            name: z.string().nullable().optional(),
            symbol: z.string().nullable().optional(),
            image_url: z.string().nullable().optional(),
            coingecko_coin_id: z.string().nullable().optional(),
            websites: z.array(z.string()).nullable().optional(),
            twitter_handle: z.string().nullable().optional(),
            gt_score: NumLike,
            gt_score_details: z.record(z.string(), z.coerce.number()).nullable().optional(),
            developer_holding_percentage: NumLike,
            holders: z
              .object({
                count: z.coerce.number().nullable().optional(),
                distribution_percentage: z
                  .object({
                    top_10: NumLike,
                    '11_20': NumLike,
                    '21_40': NumLike,
                    rest: NumLike,
                  })
                  .passthrough()
                  .nullable()
                  .optional(),
              })
              .passthrough()
              .nullable()
              .optional(),
          })
          .passthrough(),
      })
      .passthrough(),
  })
  .passthrough()

export const TokenMarketResponseSchema = z
  .object({
    data: z
      .object({
        id: z.string().optional(),
        attributes: z
          .object({
            address: z.string(),
            name: z.string().nullable().optional(),
            symbol: z.string().nullable().optional(),
            image_url: z.string().nullable().optional(),
            coingecko_coin_id: z.string().nullable().optional(),
            price_usd: NumLike,
            fdv_usd: NumLike,
            market_cap_usd: NumLike,
            total_reserve_in_usd: NumLike,
            volume_usd: z
              .object({
                h24: NumLike,
              })
              .passthrough()
              .optional(),
          })
          .passthrough(),
      })
      .passthrough(),
  })
  .passthrough()

export const HoldersChartResponseSchema = z
  .object({
    data: z
      .object({
        attributes: z
          .object({
            token_holders_list: z
              .array(z.tuple([z.string(), z.coerce.number()]))
              .optional()
              .default([]),
          })
          .passthrough(),
      })
      .passthrough(),
  })
  .passthrough()

export const TopHoldersResponseSchema = z
  .object({
    data: z
      .object({
        attributes: z
          .object({
            holders: z
              .array(
                z
                  .object({
                    rank: z.coerce.number(),
                    address: z.string(),
                    label: z.string().nullable().optional(),
                    percentage: NumLike,
                    value: NumLike,
                  })
                  .passthrough(),
              )
              .optional()
              .default([]),
          })
          .passthrough(),
      })
      .passthrough(),
  })
  .passthrough()

export const TokenTradesResponseSchema = z
  .object({
    data: z
      .array(
        z
          .object({
            attributes: z
              .object({
                pool_dex: z.string().nullable().optional(),
                block_timestamp: z.string(),
                tx_hash: z.string(),
                tx_from_address: z.string().nullable().optional(),
                kind: z.enum(['buy', 'sell']),
                volume_in_usd: NumLike,
                is_anomalous: z.boolean().optional().default(false),
              })
              .passthrough(),
          })
          .passthrough(),
      )
      .optional()
      .default([]),
  })
  .passthrough()

export const TokenOhlcvResponseSchema = z
  .object({
    data: z
      .object({
        attributes: z
          .object({
            ohlcv_list: z
              .array(
                z.tuple([
                  z.coerce.number(),
                  z.coerce.number(),
                  z.coerce.number(),
                  z.coerce.number(),
                  z.coerce.number(),
                  z.coerce.number(),
                ]),
              )
              .optional()
              .default([]),
          })
          .passthrough(),
      })
      .passthrough(),
  })
  .passthrough()

export const PublicTreasuryResponseSchema = z
  .object({
    total_holdings: z.coerce.number().optional().default(0),
    total_value_usd: z.coerce.number().optional().default(0),
    market_cap_dominance: z.coerce.number().optional().default(0),
    companies: z
      .array(
        z
          .object({
            name: z.string(),
            symbol: z.string(),
            country: z.string().optional().default(''),
            total_holdings: z.coerce.number().optional().default(0),
            total_current_value_usd: z.coerce.number().optional().default(0),
            percentage_of_total_supply: z.coerce.number().optional().default(0),
          })
          .passthrough(),
      )
      .optional()
      .default([]),
  })
  .passthrough()

export const CategoriesResponseSchema = z.array(
  z
    .object({
      id: z.string(),
      name: z.string(),
      market_cap: z.coerce.number().nullable().optional(),
      market_cap_change_24h: z.coerce.number().nullable().optional(),
      volume_24h: z.coerce.number().nullable().optional(),
    })
    .passthrough(),
)

export const SolCoinResponseSchema = z
  .object({
    id: z.string(),
    market_data: z
      .object({
        current_price: z.object({ usd: z.coerce.number().optional() }).passthrough().optional(),
        market_cap: z.object({ usd: z.coerce.number().optional() }).passthrough().optional(),
        price_change_percentage_24h: z.coerce.number().nullable().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough()

export const WalletBalancesResponseSchema = z
  .object({
    data: z
      .object({
        attributes: z
          .object({
            wallet_address: z.string().optional(),
            total_value_usd: NumLike,
            total_holdings: z.coerce.number().optional().default(0),
            balances: z
              .array(
                z
                  .object({
                    network: z.string().optional(),
                    address: z.string(),
                    token_type: z.string().optional(),
                    name: z.string().nullable().optional(),
                    symbol: z.string().nullable().optional(),
                    decimals: z.coerce.number().optional(),
                    balance: NumLike,
                    price_usd: NumLike,
                    value_usd: NumLike,
                    h24_price_change_percentage: NumLike,
                    total_reserve_in_usd: NumLike,
                  })
                  .passthrough(),
              )
              .optional()
              .default([]),
          })
          .passthrough(),
      })
      .passthrough(),
  })
  .passthrough()
