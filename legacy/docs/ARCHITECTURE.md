# Wallet Portrait

```mermaid
flowchart LR
  Browser[Address input] --> Proxy[Validated wallet API]
  Proxy --> Cache[15-minute process cache]
  Proxy --> CG[CoinGecko Analyst]
  Proxy --> RPC[Finalized Solana RPC]
  CG --> Profile[Normalized profile]
  RPC --> Profile
  Profile --> Insights[Pure bilingual insight functions]
  Insights --> Film[Time-indexed Three.js film]
  Film --> Player[120-second player]
  Film --> Files[Full film with audio and PNG]
  CG --> Market[Observed launch pools and hourly candles]
  Market --> Forest[Forest and personal garden]
  Market --> Weather[Market Weather]
  Market --> Sound[Market Sound and WAV]
```

The core has no network or browser dependencies. The Vite frontend uses the same time-based renderer for playback and export composition. Twelve chapters cover 120 seconds, with 2.2-second overlapping transitions. A requested recording samples that schedule in real time, with a tap into the generated WebAudio score. Browser scheduling and codec availability affect encoded frame cadence. Cancelling or hiding the tab aborts the recording. Reduced motion keeps chapter artwork static and offers chapter navigation.

The route shell lazy-loads the film, forest or atmosphere modules. GET /api/market supplies a bounded sample of launch pools, current token-side reserves, opportunistic weekly measurements and completed hourly candles for one WSOL/USDC pool. Concurrent callers share one request. Complete results cache for 15 minutes and partial results for one minute. No missing market observations are synthesized.

GET /api/wallet?address= returns a profile and derived insights. Accept application/x-ndjson for actual processing phases and a final result. GET /api/active chooses a transaction origin from a current Solana pool. Only server code constructs upstream URLs. Confirm 32 decoded base58 bytes, rate-limit six API calls per minute per IP and bound the response cache to 100 wallets for 15 minutes. Limits apply per running instance. An upstream 429 is surfaced. A failed optional enrichment leaves its metrics unavailable.

The build emits static client files and a standalone Cloudflare-compatible Worker ES module. The Railway preview uses a thin Node HTTP adapter around that module. Trusted client identity comes from the host gateway. The local development middleware uses the socket peer. Only compiled public assets are served in production.

## Scope of live estimates

- Query the highest valued 200 balance rows at most, top 20 market-cap IDs, up to 300 recent fills and 300 transfers from a 30-day window, up to 200 lifetime per-token PnL rows, and up to 1,000 finalized signatures. Age means earliest observed activity. Use an indexed transaction timestamp if RPC history is missing.
- An eligible closed trade has one lifetime buy and one sell, equal size, one indexed leg in each transaction, no anomalous flag, complete transfer page and no intervening external movement of the token. Its computed gain must reconcile with provider realized PnL to within 1.5% or one cent. Fees are excluded. Complex or unverified histories are omitted. This conservative implementation excludes partial sales.
- The graveyard sums negative net PnL by distressed mint with known cost coverage. Current liquidity and available peak determine status. Live classification currently uses reported reserve. Sample history includes an observed peak. A missing reserve is unknown. Post-exit highs use available completed hourly candles over the next 24 whole hours for up to four matched exits.
- A full-wallet benchmark needs a complete opening balance and external cash-flow timeline. The live adapter can reconcile short native-only histories containing at most six plain SOL transfer transactions, including fees, from zero opening balance. Historical SOL quotes use the last prior observation. More complex portfolios display unavailable. The labeled sample exercises several capital-flow and trade types.
- Each insight carries English and Turkish text and a source. The archetype uses the first satisfied rule in this order. Three distressed losers → Graveyard Keeper. At least three dated-pool entries with at least 60% in their first day → Early Bird. Over 80% blue-chip → Blue-chip Monk. Median hold of 30+ days with at most ten exits → Diamond Hands. Three or more exits with median under seven days → Rotator. Majority long-tail across at least two valued long-tail assets → Degen Explorer. Otherwise unclassified.
