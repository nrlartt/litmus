# Scene 02 — `#boat` (11.0 s)

Anchor holding riding Three.js `Water` beneath a volumetric sunset shader sky:
- **Wave Physics:** `anchor.vol7dPct` sets wave distortion (`1.5–6.0`), bob amplitude (`0.03–0.32 m`), period (`3.4–1.6 s`), roll/pitch, and crest splash particles.
- **Paper Boat:** Procedural flat-shaded folded paper craft (`boatGeometry.ts`) with tileable paper-fibre normal map, `#D8D2C4` creases, printed sail decal, and an unfurling starboard rope ladder (`7.4 s`) leading down into `#surface`.
- **No Cut:** Shares `OceanWorld` continuously with `#surface` and `#deep`.
