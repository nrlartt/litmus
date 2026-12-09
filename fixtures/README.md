# Wallet Fixtures

Captured verbatim from live CoinGecko Analyst API + public Solana RPC (`src/server/aggregate.ts`) via `pnpm fixtures:record`. Zero synthetic or edited entries live inside these fixture files — edge cases and adversarial spam scenarios live in `tests/*.test.ts`.

| Fixture | Address | Total USD | Visible Tokens | Long-Tail Count | Long-Tail Value | Spam Hidden | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `wallet-whale.json` | `3gd3dqgtJ4jWfBfLYTX67DALFetjc5iS72sCgRhCkW2u` | ~$1.12B | 173 | 79% | 20% | 252 | `Big tower. Bigger shadow, calm sea, deep floor.` (`R03`, `R14`) |
| `wallet-degen.json` | `9PXS54A6NyZga5J8YLCVMpH31svs79a4Uw7qdxtbGpdV` | $5,682 | 111 | 92% | 25% | 29 | `69.5 transactions a day. Do you sleep?` (`R10`, `R12`) |
| `wallet-empty.json` | `aouBJVSbz5Qma45vgiAQ8jS8S1hqzLgApphQPCBd6hu` | $106 | 2 | 0.0% | none | 0 | `A stablecoin bunker with a SOL window.` (`R04`) |

Refresh commands:

```bash
pnpm fixtures:record 3gd3dqgtJ4jWfBfLYTX67DALFetjc5iS72sCgRhCkW2u whale
pnpm fixtures:record 9PXS54A6NyZga5J8YLCVMpH31svs79a4Uw7qdxtbGpdV degen
pnpm fixtures:record aouBJVSbz5Qma45vgiAQ8jS8S1hqzLgApphQPCBd6hu empty
```
