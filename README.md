# LITMUS | Solana Flow Integrity & Visual Market Wire

**Live App:** [litmusapp.up.railway.app](https://litmusapp.up.railway.app)

LITMUS audits where Solana DEX volume comes from real market breadth versus recirculated wash churn or shallow orderbooks. Powered by live **CoinGecko Onchain & Market APIs** alongside direct **Solana Mainnet RPC** inspection, LITMUS delivers a daily Solana broadsheet, 5-pillar token flow dossiers, a head-to-head token battle arena, a connected Solana wallet wash-risk scanner, embeddable writer widgets, and Solana Actions (Blinks).

## Features

- **Today's Solana Desk (`/`)**: Cross-pool spot dispersion map comparing 24h `Trades / Unique Wallet` against `Volume / Pool Liquidity`, plus Zoom-to-Organic mode, a pinned pool inspector, Flagged Risk Drivers breakdown, Clone Ticker Impersonator Radar, live New Launches scouting, 60s manual/auto live refresh, sortable paginated token screener (including Tokenized Stocks), a one-click Daily Dispatch Publishing Studio, corporate SOL balance sheets, and 24h sector rotation.
- **Token Flow Dossier (`/token/[mint]`)**:
  - **5-Pillar Integrity Index (0 to 100)**: Breadth & Churn Defense, 30-Day Holder vs. Price Divergence (`Dual Axis` and `Base 100` modes, with automatic 48h intraday discovery for launches under 4 days), Size-Tiered Whale vs. Retail Tape, Multi-DEX Exit Slippage Simulator (`$5K` to `$1M`), and live Solana RPC Mint/Freeze Authority checks.
  - **Multi-Timeframe Velocity (`5m`, `15m`, `1h`, `6h`, `24h`)**: Live buy/sell ratio, trader counts, and price deltas across 5 windows.
- **Head-to-Head Compare (`/compare`)**: Side-by-side comparison of any two SPL tokens across Integrity Score, Churn Ratio, Holder Growth, Net Orderflow, Liquidity Depth, and `$50K` Exit Slippage, with a rebased-100 price chart and downloadable `1200x630` Battle PNG.
- **Solana Wallet Exposure Check (`/wallet`, `/wallet/[address]`)**: Connect Phantom or Solflare (or paste any Solana address) to score portfolio liquidity quality, calculate USD exposure to high-churn/thin pools, and model full-position exit slippage per holding.
- **Live Writer Embeds & Share Studio (`/embed/token/[mint]`, `/embed/wire`)**: Self-updating `<iframe>` widgets, 1-click clipboard copy for `1200x630` Paper or Terminal Dark tearsheet PNGs, and cited X/newsletter research briefs.
- **Editorial Manifesto & Interactive API Docs (`/about`, `/docs`, `/methodology`)**: Plain-English market thesis, live REST/OG/Embed endpoint reference, and an interactive in-browser API console.

## Screenshots

| Today's Solana Desk | Token Flow Dossier |
| --- | --- |
| ![Today's Solana Desk](docs/media/desk-overview.png) | ![Token Flow Dossier](docs/media/token-audit.png) |

| Head-to-Head Compare Arena | Solana Wallet Exposure Check |
| --- | --- |
| ![Head-to-Head Compare](docs/media/compare-battle.png) | ![Wallet Exposure Check](docs/media/wallet-scanner.png) |

## How CoinGecko API is Used

LITMUS uses CoinGecko Pro/Analyst API endpoints (`pro-api.coingecko.com/api/v3`) server-side with token-bucket rate limiting and SWR caching (`src/server/coingecko/`):

1. `/onchain/pools/megafilter` (`networks=solana`, `h24_volume_usd_desc` & `quote_token_preset=rwa_stock`): powers Today's Desk volume quality breakdown, spot dispersion map, and tokenized stock tracking.
2. `/onchain/networks/solana/new_pools`, `/onchain/networks/solana/trending_pools`, and `/onchain/search/pools`: surfaces emerging launches, Clone Ticker Radar clusters, and live token search.
3. `/onchain/networks/solana/tokens/{mint}`, `info`, `pools`, `ohlcv/day`, `ohlcv/hour`, `holders_chart`, `top_holders`, and `trades`: drives every 5-pillar Token Dossier, `5m-24h` velocity strip, Holder Divergence chart, Whale-vs-Retail swap tape, and Head-to-Head Compare.
4. `/onchain/wallets/{address}/balances`: retrieves live Solana token holdings for the Wallet Exposure Check before cross-auditing each holding against its active DEX pools.
5. `/companies/public_treasury/solana`, `/coins/categories`, and `/coins/solana`: powers institutional SOL treasury cushions, 24h sector flows, and live SOL header pricing.

## How Solana is Used

- **Mainnet SPL Mint Verification (`src/server/solana/mintRpc.ts`)**: Direct JSON-RPC `getAccountInfo` (`jsonParsed`) calls confirm live slot, token program (`SPL Token` vs. `Token-2022`), decimals, supply, Mint Authority, and Freeze Authority status for every audited token.
- **Wallet Adapter & Portfolio Scan (`src/components/WalletScannerView.tsx`)**: Users connect Phantom or Solflare directly to jump straight into a live exposure scan of their holdings.
- **On-Chain Audit Attestations (`src/components/SolanaStampPanel.tsx`, `/api/attest/verify`)**: Signs and broadcasts deterministic SHA-256 audit digests (`LITMUS|v1|mint|score|regime|hash`) via `@solana/spl-memo` on Solana Devnet or Mainnet, and verifies confirmed memo signatures against RPC.
- **Solana Actions & Blinks (`/actions.json`, `/api/actions/audit/[mint]`)**: Spec-compliant Action endpoints build unsigned SPL Memo transactions so any audit can be stamped directly from a Blink card.

## Local Setup & Quickstart

### 1. Requirements
- Node.js `>= 22.0.0`
- `pnpm` (`corepack enable`)
- CoinGecko API key (`COINGECKO_API_KEY`)

### 2. Configure Environment
```bash
cp .env.example .env
```
Populate `COINGECKO_API_KEY` (and optional `SOLANA_RPC_URL` / `COINGECKO_PLAN=analyst`) inside `.env`. Never commit `.env`.

### 3. Install & Start
```bash
pnpm install
pnpm dev
```
Open [http://localhost:3000](http://localhost:3000).

## Verification Scripts

```bash
pnpm typecheck     # Strict TypeScript check
pnpm lint          # ESLint check
pnpm test          # Vitest unit suite for scoring, slippage, and wallet risk math
pnpm secrets:scan  # Scans tracked files and built static bundles for leaked keys
pnpm build         # Production standalone Next.js build
pnpm e2e           # Playwright end-to-end suite (desktop & mobile)
```

## Attribution

Data provided by [CoinGecko API](https://www.coingecko.com/en/api) & GeckoTerminal. On-chain mint verification and SPL Memo attestations use Solana RPC.
