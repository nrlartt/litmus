# Decisions Log — Wallet Portrait: "The Last Boring Wallet Report"

## Architecture & Migration (M1)
- **Legacy Vite app preserved at `/legacy`**: Moved `index.html`, `vite.config.ts`, `core/`, `server/`, `src/`, `scripts/`, `tests/`, `public/`, legacy `docs/` files, `railway.toml`, `package-lock.json`, and `dist/` into `/legacy` (excluded in `tsconfig.json` and `eslint.config.mjs`, unused by Next.js build). Reused `.env` (`COINGECKO_API_KEY`).
- **Textures (`waternormals.jpg`)**: `three@0.187.0` npm tarball omits `examples/textures/`, so official Three.js `waternormals.jpg` (248,813 bytes) was saved to `public/textures/waternormals.jpg`.
- **ESLint in Next.js 16**: `next lint` CLI was removed in Next.js 16; switched `package.json` `"lint"` script to `"eslint ."` backed by flat `eslint.config.mjs` (`eslint-config-next/core-web-vitals` + `eslint-config-next/typescript`).
- **Railway schema**: Added root `railway.json` per §5.3 (`NIXPACKS`, `pnpm build`, `pnpm start`, `healthcheckPath: /api/health`). Earlier repo used `railway.toml` with `builder = "RAILPACK"` (moved to `/legacy`). Both are compatible; verify in Railway dashboard if deploying with Railpack vs Nixpacks.

## Live API & Package VERIFY Outcomes (checked 2026-12-09)
1. **VERIFY #1 — E1 `GET /onchain/wallets/{address}/balances?networks=solana`:**
   - Live probed with real wallet `EXJHiMkj6NRFDfhWBMKccHNwdSpCT7tdvQeRf87yHm6T`.
   - Native SOL arrives with `address: "11111111111111111111111111111111"`, `token_type: "native"`, `symbol: "SOL"`, `decimals: 9`, `coingecko_coin_id: "solana"`, and populated `total_reserve_in_usd: "16053465000.0"`.
   - SPL tokens arrive with `token_type: "spl"` and populated `total_reserve_in_usd`.
   - Adapter normalizes `token_type === 'native' || address === '11111111111111111111111111111111'` to canonical wSOL mint `So11111111111111111111111111111111111111112` with `isNative: true`.
2. **VERIFY #2 — E2 `tokens/multi` & E6 `trades`:**
   - Live E2 response on JUP occasionally omits `last_trade_timestamp`; schema treats `last_trade_timestamp` as optional (`nullable().optional()`).
   - Live E6 (`FkaLnX17cXZGyeu3kZGdHCNdFMJJzBrPPYVvd18B3MZp`) confirmed `attributes.{ block_timestamp, tx_hash, kind, from_token_address, to_token_address, volume_in_usd, pool_dex, is_anomalous }` with real SPL mint addresses.
3. **VERIFY #3 — CoinGecko Hackathon Key (`GET /key`):**
   - Confirmed `plan: "Other"`, `rate_limit_request_per_minute: 500`, `monthly_call_credit: 500000`.
   - `COINGECKO_RPM=400` sits safely at 80% of the 500 RPM quota.
4. **VERIFY #12 & #13 — Pinned Dependencies:**
   - `@noble/hashes@2.5.0` exports SHA-256 via `@noble/hashes/sha2.js`.
   - `@solana/spl-memo@0.2.5` pinned (`0.3.1` checked on npm also declares `@solana/web3.js: ^1.95.5`, so 0.2.5 / 0.3.1 are compatible with `@solana/web3.js@1.99.0`).
   - `typescript` kept on `~5.9.3` (did not upgrade to `7.0.2`).
5. **Contrast Check Note (`belt` items & buttons):**
   - Exact WCAG linearization showed `#FFFFFF` on `#2F6BFF` (`4.4988:1`, 0.0012 shy of `4.5:1`), so `COLORS.primaryBlue` and `COLORS.select` in `src/config/constants.ts` were tuned to `#2B66FA` (`>= 4.65:1` with `#FFFFFF`, passing all 25 WCAG AA checks in `tests/contrast.test.ts`).
   - `#111111` on `#FFC93C` (`--yellow`) yields `12.68:1`.
   - Note for M4: `#FFFFFF` on `--red` (`#E5484D`) is `3.93:1`, so small 12 px belt labels on red circles will either use `--down` (`#C2333A`, `>= 5.8:1`) or a dark label badge.

## M1 Data Verification, Featured Picks & Benchmarks (2026-12-09)
- **Featured Wallets (`src/config/featured.ts`)**: `pnpm featured:pick` scanned top-cap Solana DEX traders and holders, selecting 3 real wallets in `$15k–$68k`, `37–78` visible tokens, `41–49%` long-tail share, all 4 tiers populated, active spam filtered, and high activity:
  1. `A8A9GoxfmcjY2QAQ8tYS98SqDBF6hUFDmxAKBsLw29sL` ($15.0k, 78 tokens, 41% long tail)
  2. `FUBVxWEmxHbm3H9TbLgEQQ6d8bvsdw4sgkNJysFeSLRG` ($19.2k, 59 tokens, 42% long tail)
  3. `HiMomvku1FajUW4mc33wudNg6vjaSVEwZhcv7DXGJmjH` ($68.2k, 37 tokens, 49% long tail)
- **OHLCV Attachment Fix (`src/server/aggregate.ts`)**: Caught and fixed `filterHoldings()` returning cloned `Holding` objects — `aggregateWallet` now writes `daily` and `hourly` OHLCV series onto canonical `holdingsByMint` entries so `curve30d` (`30` points) and `anchor.vol7dPct` (`4.4%` on SOL) populate cleanly.
- **Standalone / `pnpm start` note**: `next.config.ts` uses `output: "standalone"` per §5.3 (`next start` emits an advisory warning locally; production container/Railway can use `.next/standalone/server.js` or `next start`).
- **Live `/api/story/A8A9GoxfmcjY2QAQ8tYS98SqDBF6hUFDmxAKBsLw29sL` latency**:
  - Uncached NDJSON stream: first event `33 ms` (<100 ms target), complete `StoryJSON` `11,322 ms` (hash `4b0023fc0880132c3e939cb2cc13f5e75ea38d48f83d030ff22c45d51a4e39f1`).
  - Cached NDJSON stream: first event `20 ms`, total `21 ms` (<=300 ms target, matching hash).

## M2 Player Shell, Scene 0 & Scene 8 Notes (2026-12-09)
- **React 19 `react-hooks/immutability` + R3F**: `eslint-config-next@16.5.1` enforces React Compiler immutability rules against mutating `useMemo` values or hook-returned `camera`. In `00-report` and `08-signature`, Three.js `CanvasTexture` / `ShaderMaterial` references live in `useEffect`-managed refs (`texRef`, `skyMatRef`, `slideMatRef`), and `useFrame(state => ...)` mutates `state.camera` directly.
- **`next/font/google` Canvas2D font resolution**: `next/font/google` registers hashed internal font-family names (`__Instrument_Serif_*`), not literal `"Instrument Serif"`. Added `resolveCssFontFamily` (`src/film/scenes/00-report/slideCanvas.ts`) reading computed CSS font-family strings after `document.fonts.ready` so Slide 2 (`#report`) and Signature (`#signature`) canvases match DOM typography identically.
- **`#report` DOM→3D swap continuity**: Holding Slide 2's `SelectionBox` across `7.1 s` until `7.2 s` (when the 3D tumble begins) and rendering Slide 2 on a pixel-matched Canvas2D → unlit `MeshBasicMaterial` plane kept Playwright's measured `7.05 s` vs `7.15 s` stage diff at **`0.978%`** (`< 1.0%` target).
- **`SelectionBox` scene-switch safety**: `setTimeState` clears `selectionBox` atomically on scene transitions and `SelectionBox` cancels active GSAP tweens via `gsap.killTweensOf(el)` so fast scrubbing or chapter jumps never leave orphaned selection rectangles across scenes.
- **Landing route alert disambiguation**: Next.js injects `#__next-route-announcer__` with `role="alert"`; added `data-testid="landing-error"` on `LandingForm` error alerts.

## M3 3D World, OceanWorld & Continuous Cutaway Notes (2026-12-09)
- **Continuous `OceanWorld` (`src/film/scenes/OceanWorld.tsx`)**: `#boat`, `#surface`, and `#deep` share one persistent world inside `Stage3D` (`showOcean3D`) with zero scene cuts. `Water` (`three/examples/jsm/objects/Water.js`) render targets, paper normal map, sail decal texture, procedural geometries, and the single `PMREMGenerator` environment target are disposed cleanly on unmount or GPU tier change.
- **Cutaway waterline split in `#surface`**: During `#surface` (`t = 29.5–41.0 s`), the `Water` plane slides smoothly to `z = -999.45` (placing its front edge at `z = +0.55` right alongside the hero boat) while underwater depth fog (`#0F5F68` exponential attenuation in `algae.glsl.ts` & `caustics.glsl.ts`), Voronoi seabed caustics, red authority buoys, and the DOM `#BFE9F0` refracted meniscus strip render cleanly below `y = 0`.
- **Snell's window & `#deep` contrast**: `underwaterSurface.glsl.ts` renders an overhead `DoubleSide` portal (`smoothstep(0.84, 0.92, upDot)`) visible from the seabed (`y = -5.5..-5.0`), paired with a `#06282E` (`opacity 0.72`) glass backdrop behind the staggered `#FFFFFF` headline so text stays >12:1 contrast against the luminous sky portal.
- **OKLab GT color scale (`src/film/utils/color.ts`)**: Piecewise-linear interpolation in OKLab across `0 (#5B6168) -> 40 (#8C8A5A) -> 70 (#3FBF7F) -> 100 (#34E39B)` (`null -> #6F7A80`), darkening seabed rocks by 25% and blooming `gtScore >= 70` algae tips.
- **M3 Telemetry (`?debug=1`, headless Chromium SwiftShader Low tier)**:
  - `#tower`: `17` draw calls, `3,886` triangles, `2` textures
  - `#boat`: `1–17` draw calls, `12–3,886` triangles
  - `#surface`: `14–34` draw calls, `1,720–9,896` triangles
  - `#deep`: `9–31` draw calls, `1,694–8,856` triangles (well under `<= 80` Low budget)

## M4 2D Kinetic SVG Scenes (`#gauge`, `#gears`, `#swarm`) Notes (2026-12-09)
- **Three Hand-Authored SVG Aspect Layouts**: `05-gauge`, `06-gears`, and `07-swarm` define explicit viewBox layouts per stage ratio (`1920x1080` `16:9`, `1080x1080` `1:1`, `1080x1920` `9:16`) instead of scaling a single desktop artboard, keeping headlines, counters, legends, and bottom safe areas free of collisions across portrait and square frames.
- **Meshed Spur Gear Phase Solver (`src/film/scenes/06-gears/gearPath.ts`)**: Generates trapezoid tooth profiles (`toothHeight = 0.12r`, `rootRadius = 0.88r`) with centre spacing `(rA + rB) * 0.96` (`355.2 px` / `249.6 px`) and computes contact-angle rotation phase `thetaAB + PI - PI/N_B - (N_A/N_B)*(rotA - thetaAB)` deterministically from `masterTime` (`log10(txPerDay)` velocity mapping).
- **WCAG AA Belt Palette**: Conveyor belt token badges use `#2B66FA` (`primaryBlue`) + `#FFFFFF`, `#C2333A` (`down`) + `#FFFFFF`, `#FFC93C` (`yellow`) + `#111111`, and `#FFFFFF` (with `2px #111111` border) + `#111111` so every symbol pill exceeds WCAG AA 4.5:1 contrast.
- **Concentric Rings & 3-Segment IK Arms (`src/film/scenes/07-swarm/`)**: `solveThreeSegmentArm` solves analytic 2-bone IK (`L1=180`, `L2=140`) behind a `90 px` forearm/2-finger gripper targeting ring label anchors every `2.2 s`. Concentric notched rings draw center-out (`0.07 s` stagger, `expo.out`), with left/right leader anchors ordered monotonically so leader lines never cross.
- **Standalone Static Asset Parity**: With `output: "standalone"` in `next.config.ts`, running `node .next/standalone/server.js` directly requires `.next/static` (and `public` if present) copied into `.next/standalone/.next/static` so client chunks hydrate (`window.__WP_DEBUG__`).

## M5 Transitions, 3D Upgrades, Audio, Export, OG Share & Seal on Solana (2026-12-09)
- **Director Match-Cut Transition Layer (`src/film/overlay/SceneTransition.tsx`)**: Deterministic `masterTime`-driven bridges eliminate hard cuts between every adjacent scene (`report -> tower` radial cobalt bridge, `tower -> boat` golden sunset wash, `deep -> gauge` rising salmon sheet wipe, `gauge -> gears` mint iris portal expand, `gears -> swarm` paper CRT iris reveal, `swarm -> signature` studio veil), collapsing to luminance-safe `0.35 s` opacity crossfades under `reducedMotion`.
- **3D Atmospheric Upgrades (`01-tower/index.tsx`, `OceanWorld.tsx`)**: Added procedural studio ground tile grid, distant mist parallax monoliths, cobalt front-bevel trim strips + back rim light on `#tower`, and submerged additive sun shafts (`y = -3.55..-3.65`, below waterline) + instanced rising micro-bubbles across `#surface`/`#deep`.
- **Generative Tone.js Soundtrack (`src/film/audio/soundEngine.ts`)**: Muted by default (`wp:muted:v1`), unlocked only via user gesture (`Tone.start()`), deriving BPM (`68–124`) from `txPerDay` and pentatonic/Dorian scale from `change30dPct`, with scene-specific synths (`PolySynth`, curve arpeggio, brown-noise waves, `MembraneSynth` belt ticks, `FMSynth` tier bells, typewriter clicks) and optional `MediaStreamAudioDestinationNode`.
- **4K/Half-4K PNG & Deterministic Video Exporter (`src/film/export/`)**: Synchronous WebGL capture bridge (`captureStageWebGL` invoking `gl.render(scene, camera)` inside `Stage3D.tsx`) + serialized 2D SVG rasterizer composite frames alongside CoinGecko/GeckoTerminal attribution (`exportPng.ts`, `3840x2160` High/Medium or `1920x1080` Low). `exportVideo.ts` encodes deterministic 30 fps MP4/WebM via `mediabunny@1.66.5` (`CanvasSource`) + WebCodecs (`avc1.640028` / `vp09.00.40.08` / `av01.0.08M.08`) with `MediaRecorder` audio fallback for both 30 s Short Cut and 90 s Full Film (+ 2 s end card).
- **Dynamic OG Card (`app/api/og/[address]/route.tsx`) & Share on X**: `ImageResponse` serves `1200x630` PNG social cards featuring the wallet's verdict, long-tail stats, explicit 8x8 row/column Bauhaus stamp, `SEALED ON SOLANA` ASCII badge, and metadata links wired into `generateMetadata` on `app/w/[address]/page.tsx`.
- **Lazy-Loaded Seal on Solana (`src/solana/`, `src/ui/SealModal.tsx`, `app/api/seal/verify/route.ts`)**: `WalletProviders` (`@solana/wallet-adapter-react`) loads dynamically on modal open only, signs SPL Memo (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`) payloads (`<= 200` ASCII bytes verified in `tests/sealMemo.test.ts`) with compute-limit + priority-fee instructions, Devnet/Mainnet switch, blockhash expiry retry, and server-side on-chain memo verification.

## Visual Reference Alignment Overhaul (2026-12-09)
- **Warm Concrete Cityscape & Domino Staircase (`src/film/scenes/01-tower/cityscape.tsx`, `index.tsx`)**: Replaced the dark tower ground with an instanced warm-white low-poly architectural city (concrete slit windows, red accent towers, faceted horizon mountains, warm directional shadow light) and a 30-day animated `CurveStaircase` whose leaning domino slabs rise along the 30-day portfolio valuation alongside a crimson-contrasted panel chart (`#C2333A` line, `24` draw calls Low tier).
- **Underwater Anchor Chain, Volumetric God Rays & Voronoi Caustic Webs (`src/film/scenes/02-boat/anchorChain.tsx`, `src/film/shaders/godRays.glsl.ts`, `caustics.glsl.ts`, `OceanWorld.tsx`, `03-surface/index.tsx`)**: Added an instanced 26-link alternating torus cast-iron chain + ship's anchor suspended beneath the hero paper boat, a translucent inverted hull reflection under the wavy SVG waterline meniscus, feathered additive cyan GLSL god rays (`GOD_RAYS_FRAGMENT`), and dual-layer Voronoi `F2 - F1` caustic ridges across the ocean floor (`39` draw calls Low tier `#surface`, `34` `#deep`).
