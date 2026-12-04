# Wallet Portrait

[Open Wallet Portrait](https://wallet-portrait-production.up.railway.app/) · [Three-minute demo script](DEMO_SCRIPT.md)

Enter a public Solana address to create a 120-second, twelve-chapter film about its observed history, holdings, verifiable exits, distressed positions, SOL comparison and rule-based identity. Download the complete film with its generated score. [Film design and verification notes](docs/film-cinema.md). The entire site, film captions and exports use English.

Navigate between **Film**, **Long Tail Forest**, **Weather** and **Music**. Explore three additional perspectives on Solana. **Long Tail Forest** is a navigable 3D reserve map: launchpad islands, one tree per sampled token, logarithmic reserve heights, explicit unknown markers, pointer inspection and keyboard navigation. Filter by mint, launchpad or reserve band, inspect recorded weekly reserves, match public wallet holdings, export the filtered CSV and capture the current camera as a source-attributed image. **Weather** compares the latest 6 or 12 completed hours with the previous equal-length window: price return, traded volume, hourly volatility, coverage and largest hourly move. Its 24-hour chart and selectable hour tiles expose the underlying observations. A separate long-tail panel reports measured token reserve distributions by launchpad, with unknown reserves excluded from percentage calculations. **Music** is a market replay tool: a synchronized hourly close-price chart, volume bars and three independently switchable audio layers for price direction, volume and absolute move size. Jump to the largest rise, largest fall or busiest hour, compare volume with the observed median, export the selected observation as an image, and download the underlying CSV or audio as WAV. Playback preserves missing hours as visible gaps and silence; replay speed changes timing without changing the pitch mapping. Forest supports orbit, pan, zoom, token focus and fullscreen, with an accessible token selector and a data-only fallback when WebGL is unavailable. Weather exports a timestamped comparative briefing and hourly CSV. Each exploration page has a share studio with custom headlines, square (1080×1080), portrait (1080×1350) and story (1080×1920) images, source attribution, native sharing and an X compose link.

![Centered wallet entry](docs/screens/home.png)
![Long Tail Forest](docs/screens/forest.png)
![Market Weather](docs/screens/weather.png)
![Market Sound](docs/screens/sound.png)

## Run locally

Install Node.js 22.12 or newer and run these commands in the repository.

```sh
npm ci
npm run dev
```

Open the Local URL Vite prints. **Play sample film** works immediately. The bundled fictional ledger includes an eightfold profitable exit, two distressed positions and a complete capital timeline. Sample labeling travels with the downloaded media.

For live wallets, copy `.env.example` to `.env`, set `COINGECKO_API_KEY` to an Analyst-or-higher key, then restart the server. An optional `HELIUS_API_KEY` supplies a dedicated finalized Solana RPC. The public mainnet RPC is the default. Leave the variables server-side. [Environment example](.env.example)

```sh
npm test
npm run build
npm start
```

The production adapter listens on localhost port 4000 by default. For a local pre-release check use `node --env-file-if-exists=.env scripts/check-secrets.mjs` after building. The check scans working sources, Git history and built Worker bytes, including matches against configured keys.

## Use the studio

1. Paste an address and choose **Create film**. **Try an active wallet** discovers a recent trader in a Solana pool. One independently checked address is `2fcY9Umy6JmjHfv38Yjxocew1BAJEZpp5z98KcBkw1yB`.
2. Play, pause, scrub or select a chapter. With reduced motion enabled, chapters open as stills. Expand **Sources and coverage** for transaction limits and data gaps.
3. Select **Hide wallet address** if desired. Choose 9:16, 1:1 or 16:9. **Export full film** saves all 100 seconds as MP4 when supported, otherwise WebM or a clearly indicated PNG fallback. The export includes sound when the player is unmuted. A progress bar and cancel button remain available. Keep the tab visible during recording; hiding it stops capture to avoid an incomplete film. **Save PNG** produces the final identity card. Use the mobile system share sheet where available, or download and attach the file to the prepared X post.
4. Use the navigation to explore the forest, weather and sound. Use **Connect wallet** anywhere on the site. Installed Solana Wallet Standard wallets are discovered, with injected Phantom, Solflare and Backpack fallbacks. Approve the public-address connection in your wallet; no message or transaction signature is requested. The connected address fills the film form and the personal garden. Account changes and disconnects update both flows. Mobile visitors can open the site in their wallet browser, or enter an address manually. The garden only matches holdings within the observed forest cohort.

## How CoinGecko API is used

| Endpoint | What it drives |
| --- | --- |
| `/onchain/wallets/{address}/balances?networks=solana` | Mint, balance, symbol, current price and reserve for each holding. Orb area follows share of priced USD value. |
| `/coins/markets` | Top 20 market-cap IDs augment SOL, USDC, USDT and JUP in the blue-chip set. |
| `/onchain/wallets/{address}/pnl?networks=solana` | Lifetime wallet and per-token PnL, distressed token losses and cross-checks on underlying executions. |
| `/onchain/networks/solana/wallets/{address}/trades` and `/transfers` | Recent indexed fills, mint amounts, timestamps, transaction identity and external token movements for verifying eligible entries and exits. |
| `/onchain/simple/networks/solana/token_price/{mints}` | Current available prices and reserves for sold distressed tokens. |
| `/onchain/networks/solana/pools/{pool}` and `/ohlcv/hour` on that pool | Pool creation dates and post-exit hourly highs for eligible trades. |
| `/coins/solana/market_chart/range` | Historical SOL quotes for verified external flows. |
| `/onchain/networks/solana/tokens/{mint}/pools` and `/onchain/networks/solana/pools/{pool}/trades` | Discover recent real wallets for the random-wallet flow. |
| `/onchain/pools/megafilter` | Bounded launch-pool cohorts around weekly age milestones and one page of observed new pools. |
| `/onchain/networks/solana/tokens/multi/{mints}` | Current token-side reserves for forest trees. |
| `/onchain/networks/solana/pools/{pool}/ohlcv/hour` | Twenty-four completed hourly SOL/USDC candles drive weather and sound. |

**Data by CoinGecko API**. On-chain market data provided by GeckoTerminal. Official brand marks are self-hosted for canvas export. [CoinGecko API](https://www.coingecko.com/en/api/) · [GeckoTerminal](https://www.geckoterminal.com/) · [Endpoint limits, response fields and transaction evidence](docs/DATA_FEASIBILITY.md)

## How Solana is used

The server validates that each input decodes to a 32-byte Solana address, queries finalized signatures and combines the evidence with Solana-native CoinGecko wallet data. For a verifiable native-only capital timeline it reads finalized transactions and checks balances, fees, transfer instructions and chronology. Addresses are read-only. Wallet connection is optional; no transaction or message signing is used.

## Known limitations

The oldest visible signature can be later than the wallet's actual birth. Portfolio percentages cover priced holdings. The indexer can omit pools, transfers or prices, and native SOL transfers require RPC. Dense activity can fill the 300-row cap. Unknown opening lots, partial exits and complex routes can leave best trade, median hold and post-exit behavior unavailable. The SOL comparison requires a reconciled capital timeline. Zero and missing values remain distinct. Status uses observed liquidity and available peak data. [Methods and exact thresholds](docs/ARCHITECTURE.md)

The forest is a bounded sample, not a census of every token launched in 30 days. Weekly records contain only genuine observations made within one hour after a weekly anniversary and retained by the current server instance. Missing history stays empty. A reserve below $1,000 is a threshold classification, not proof of fraud or a token's permanent death. Weather and sound describe one observed SOL/USDC pool, not the entire market.

Limits and the 15-minute cache live within each server instance. First-request latency also depends on upstream RPC and host startup. Export formats and cadence depend on the local browser. Chrome desktop produced a verified 1080×1920 H.264 film with AAC audio lasting 100.01 seconds; the source timeline is 100 seconds. All four pages passed 390px responsive-browser checks. Weather passed real-data 6h/12h comparison, missing-hour, reserve-boundary, CSV/PNG and responsive-layout checks. Market replay passed event-selection, chart/audio synchronization, speed, looping, layer isolation, missing-data, PNG, CSV and WAV export checks. Sonification tests verify rising/falling pitch, relative volume energy and silent missing hours. Wallet Standard and Phantom detection, account changes, trusted reconnection and disconnect were tested with injected provider mocks; physical wallet approval remains a manual check. Autoplay fallback was tested with a suspended AudioContext, and allowed autoplay was checked in Chrome. Physical iOS Safari and Android device export testing remain open.

Built from an empty workspace during the December 2026 Long Tail hackathon. [Decisions](CHANGELOG.md) · [Milestones](PLAN.md)
