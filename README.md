# LITMUS — Solana Flow Forensics & Live Visual Publishing

LITMUS separates genuine Solana spot conviction from wash-flow mirage. Using live **CoinGecko Onchain & Market APIs** alongside direct **Solana Mainnet RPC** inspection, LITMUS audits multi-pool breadth, 30-day holder divergence, whale-vs-retail orderflow tapes, and exit slippage — then turns every audit into live embeddable widgets, dynamic 1200×630 tearsheets, and verifiable Solana SPL Memo attestations & Actions (Blinks).

## Core Capabilities

- **The Solana Mirage Map (`/`)**: Log-log cross-pool dispersion plot comparing repeat wallet churn (`Trades / Unique Trader`) against capital turnover (`24h Volume / Liquidity`), paired with a sortable pool screener including Tokenized Equities (`rwa_stock`), Public Solana Treasury holdings, and 24h sector rotation.
- **Forensic Token Dossier (`/token/[mint]`)**:
  - **5-Pillar Integrity Index (0–100)**: Breadth & Wash Defense, 30-Day Holder Conviction Divergence (with automatic 48h intraday fallback for brand-new tokens), Whale vs. Retail Size-Bucketed Tape, Multi-DEX HHI & Exit Slippage Simulator, and Live Solana RPC Mint/Freeze Authority verification.
- **Live Writer Embeds (`/embed/token/[mint]`, `/embed/pulse`)**: Auto-refreshing, chrome-free `<iframe>` charts (`verdict`, `divergence`, `tape`) in `paper` or `ink` themes.
- **Shareable Tearsheets & Briefs**: Server-rendered dynamic OpenGraph PNGs (`/api/og/token/[mint]`, `/api/og/pulse`) and one-click cited X/newsletter research threads.
- **Solana SPL Memo Proofs & Actions/Blinks**: Wallet Adapter integration to stamp deterministic audit hashes (`LITMUS|v1|...`) on Solana Devnet or Mainnet, transaction verification (`/api/attest/verify`), and Blink endpoints (`/actions.json`, `/api/actions/audit/[mint]`).

## Local Setup & Quickstart

### 1. Prerequisites
- Node.js `>= 22.0.0`
- `pnpm` (`corepack enable`)
- A CoinGecko Analyst / Pro API key (set in `.env`)

### 2. Environment Configuration
```bash
cp .env.example .env
```
Add your `COINGECKO_API_KEY` inside `.env` (never commit `.env`).

### 3. Install & Run
```bash
pnpm install
pnpm dev
```
Open [http://localhost:3000](http://localhost:3000).

## Quality Checks & Tests

```bash
pnpm typecheck     # TypeScript strict check
pnpm lint          # ESLint check
pnpm test          # Vitest unit tests for forensic scoring & math
pnpm secrets:scan  # Static scan ensuring zero leaked keys
pnpm build         # Production Next.js standalone build
```

## Attribution

Market prices, DEX pool metrics, holder history, trade tapes, category rotation, and public treasury data are powered by **CoinGecko** and **GeckoTerminal**. Mint authority inspection and SPL Memo attestations interact directly with **Solana RPC**.
