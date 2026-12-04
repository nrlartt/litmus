# Forest map

A spatial view of measured token reserves, not a survival simulation or price forecast.

The scene must show grounded trees, distinct launchpad islands, readable labels and visible differences between known low reserves and missing data. Tree positions stay fixed while filtering. A selected token has a white ground ring; a matched holding has a violet ring. Each state is also named in text. The default view fits the full cohort; focus moves the camera to a token without changing its data scale.

| Rendering choice | Value |
| --- | --- |
| Camera | 42° vertical perspective; orbit, pan and zoom |
| Palette | Cool teal water, warm stone, green terrain, amber/green crowns |
| Tone curve | Three.js ACES, exposure 1.15; no post-processing or bloom |
| Lighting | Hemisphere fill plus one warm directional shadow light |
| Materials | Flat-shaded matte geometry; no textures on terrain |
| Pixel ratio | Capped at 1.75 |
| Motion | On-demand rendering; 650ms camera transition, instant with reduced motion |
| Tree scale | 1.1 + 0.95 × log10(1 + reserve / 100), reserve capped at $10m |
| Missing reserve | Hollow marker, excluded from measured denominators |

Controls: drag to orbit, wheel/pinch to zoom, right-drag/two-finger drag to pan. With the canvas focused, W/A/S/D or arrows pan and +/− zoom. The selector and table provide keyboard-accessible inspection. No avatar or simulated trade mechanics are used.

Wallet balances are intersected with the sampled cohort. Matching does not imply complete wallet coverage. Weekly values are recorded observations, not generated growth rings. CSV exports preserve missing observations as empty cells and neutralize formula-leading text. PNG exports use the current camera and retain source, snapshot date and filtered counts. When WebGL is unavailable, data inspection and CSV remain available.

Validation: 22 unit tests passed, including reserve boundaries, unknowns, fixed heights, cohort filtering, deterministic island separation and CSV escaping. Chrome browser checks used a real CoinGecko snapshot for raycast selection, keyboard pan, focus, reserve/search filters, empty states, fullscreen, CSV download and a 1080×1920 PNG. Layout was checked at 390, 768 and 1440 pixels. Disabled WebGL retained token inspection and CSV. Injected Phantom provider tests covered connect, account switching and disconnect; wallet balance fixtures verified that only positive returned holdings match the cohort. Physical mobile hardware and wallet-extension approval were not exercised.
