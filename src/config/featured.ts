export interface FeaturedWalletEntry {
  address: string
  label: string
  note: string
}

// Populated & verified by `pnpm featured:pick` against live CoinGecko + Solana RPC data
export const FEATURED_WALLETS: FeaturedWalletEntry[] = [
  {
    "address": "A8A9GoxfmcjY2QAQ8tYS98SqDBF6hUFDmxAKBsLw29sL",
    "label": "Featured #1",
    "note": "$15,023 · 78 tokens · 41% long tail"
  },
  {
    "address": "FUBVxWEmxHbm3H9TbLgEQQ6d8bvsdw4sgkNJysFeSLRG",
    "label": "Featured #2",
    "note": "$19,213 · 59 tokens · 42% long tail"
  },
  {
    "address": "HiMomvku1FajUW4mc33wudNg6vjaSVEwZhcv7DXGJmjH",
    "label": "Featured #3",
    "note": "$68,213 · 37 tokens · 49% long tail"
  }
]
