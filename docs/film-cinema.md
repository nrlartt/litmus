# Wallet film revision — 5 December 2026

The reference was reviewed visually in Chrome. Its large editorial type, paper-to-world transitions, wide compositions and warm/cool lighting informed an original wallet narrative. No reference source code or artwork was copied.

The film has twelve chapters over 120 seconds. Cameras continue through both sides of each 2.2-second overlap. Transition inputs are decoded from sRGB, blended in linear light and encoded once. Endpoint anchoring avoids an exposure or position jump when entering and leaving the compositor. Portrait framing uses separately composed camera targets.

The foreground tells the wallet's observed story: priced positions, signature count, matched exits, distressed losses, best trade, actual UTC exit dates, holding durations, priced long-tail share, later-price coverage, the available SOL benchmark and a rule-derived archetype. Unknown values remain unknown. The calendar ends at the latest observed exit and excludes future observations. Signature blocks are capped at 2,500. The after-exit sculpture shows at most twelve exits and uses bounded logarithmic heights. Architectural scenery, rings and stars are illustrations, not additional market observations or forecasts.

## Environmental artwork

Generated with the built-in `image_gen` tool, then converted to WebP (quality 94). These original matte paintings supply environmental detail; boats, anchors, other subjects, wallet data and typography are independently rendered. They are not fully modeled 3D environments.

| Saved asset | Prompt specification |
| --- | --- |
| `public/film/ocean-dawn.webp` | Original photoreal cinematic CG, wide 16:9 split-level ocean at dawn. Waterline 38% down from the top. Charcoal storm clouds and a restrained golden sun on the left above the water; teal underwater caustics and shafts of light below. Quiet left side for editorial text, open right side for a separately rendered anchor. No boat, anchor, people, text, logo, charts or other foreground objects. Physically convincing water and high detail, restrained color grading. |
| `public/film/coastal-futures.webp` | Original premium photoreal cinematic CG, wide 16:9 future coastal city in golden morning light. Terraced grass in the foreground, a turquoise bay, ivory architecture and bridges on the right, rooftop gardens, a huge ivory orbital ring across the sky and distant mountains. Calm left area for editorial typography. No text, charts, logos or financial predictions. |

Generation outputs: `exec-eb3ffd79-8d0a-4693-94b5-5a62b6c7f9f8.png` and `exec-ee918049-c8da-4759-91ea-2f57410c11d9.png`. Runtime paths are the project assets above; no dependency on the generation directory remains.

## Verification

- 25 unit tests, including monotonic chapter clocks, actual UTC calendar placement, exclusion of future observations and empty-history behavior.
- TypeScript and the production build pass.
- Headless Chrome rendering: twelve landscape and twelve portrait compositions, zero page or shader errors in the render harness. Empty-history and 5,000-signature profiles also rendered all twelve chapters without errors.
- 36 compositor endpoint/color checks across nine modes; channel error at most two levels.
- 33 boundary continuity checks; largest mean RGB difference across a 0.2ms boundary interval remained below 0.1/255.
- Full 1920×1080 recording with generated stereo sound, plus an isolated final-chapter recording. The first recording exposed truncated video despite complete audio; explicit canvas readback and frame requests corrected the offscreen capture path. The corrected MP4 contains 120.042 seconds of H.264 video and 120.127 seconds of AAC stereo audio at 1920?1080; the decoded last second contains the closing card. Average encoded cadence on this machine was 25.48 fps. An ffmpeg scene-change scan found no frames above the 0.35 hard-cut threshold.
- Physical iOS/Android export and subjective audio listening on those devices remain unverified. Browser scheduling can lower the encoded frame rate on busy devices.

Canvas capture follows the [W3C canvas media capture model](https://www.w3.org/TR/mediacapture-fromelement/#html-canvas-element-media-capture-extensions). PNG remains available when the browser cannot record video. The same renderer drives playback and export; sample and CoinGecko attribution remain visible.
