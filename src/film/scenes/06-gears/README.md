# Scene 6 — `#gears` (61.0–71.0 s)

Visualises 30-day transaction cadence (`txPerDay`), swapped tokens, and UTC hourly rhythm on a mint `#A8E6CF` stage.

- **Headline**: Types `"So your wallet "` + gears verdict at 45 ms/char with a 4 px cobalt `#2B66FA` cursor.
- **Meshed Spur Gears**: Procedural trapezoid tooth generator (`toothHeight = 0.12r`) for Gear A (18t `#111111` + `#E5484D` hub), Gear B (12t `#FFC93C`), and Gear C (10t `#2B66FA` + `#FFC93C`), phase-locked via contact angle solver and driven deterministically from `masterTime`.
- **Conveyor Belt**: 44 px track with rotating rollers every 120 px and contrast-safe token discs (`r=26`) sampled from `swappedTokens30d` (or empty fallback note).
- **Monitor & Transition**: Right bezel monitor displaying normalized 24-hour UTC histogram (`#FFC93C` peak hour + local timezone label), followed by an `expo.in` `1 -> 6` scale zoom into `#swarm`.
