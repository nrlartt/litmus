# Scene 08 — `#signature` (10.0 s)

Final verdict stage rendered inside the persistent R3F `<Canvas>` against `#0A0A0A`:
- **Reflective Floor:** 40×40 plane using drei `MeshReflectorMaterial` (`1024` High / `512` Medium) with `dithering` and a baked radial `#0E0E0E` fallback on Low GPU tier.
- **Floating Slide:** 4.8×2.7×0.02 m (`2.7×4.8×0.02` in `9:16`) slab carrying a `2048×1152` `CanvasTexture` updated only as characters type (`55 ms/char` starting at `2.6 s`), including the 8×8 `signaturePattern` stamp, blue `SelectionBox`, blinking cursor, and seal status.
- **Lighting & Post:** `RectAreaLight` (`RectAreaLightUniformsLib.init()`), key `SpotLight`, `#2F6BFF` rim light, `Bloom`, `Vignette`, `Noise`, and `DepthOfField` (High).
- **End Screen:** Fades in over `#signature` at `8.5 s` (`src/ui/EndScreen.tsx`).
