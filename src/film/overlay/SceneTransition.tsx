'use client'

import { COLORS } from '@/src/config/constants'
import { useFilmStore } from '../store'

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function easeExpoInOut(t: number): number {
  const x = clamp01(t)
  if (x === 0 || x === 1) return x
  return x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2
}

function easeSineInOut(t: number): number {
  const x = clamp01(t)
  return -(Math.cos(Math.PI * x) - 1) / 2
}

/**
 * Deterministic masterTime-driven compositor for seamless match-cut transitions
 * between adjacent scenes (never a hard cut). Mounts above 2D/3D stage layers.
 */
export function SceneTransition() {
  const masterTime = useFilmStore((s) => s.masterTime)
  const reducedMotion = useFilmStore((s) => s.reducedMotion)

  if (reducedMotion) {
    // Gentle luminance-safe 0.35s crossfade across scene boundaries (zero flash)
    const boundaries = [
      { t: 9.0, color: COLORS.skyHorizon },
      { t: 19.0, color: COLORS.sunsetGold },
      { t: 51.0, color: COLORS.salmon },
      { t: 61.0, color: COLORS.mint },
      { t: 71.0, color: '#F7F4EC' },
      { t: 80.0, color: COLORS.stageBlack },
    ]
    for (const b of boundaries) {
      const dist = Math.abs(masterTime - b.t)
      if (dist < 0.22) {
        const a = easeSineInOut(1 - dist / 0.22) * 0.65
        return (
          <div
            aria-hidden="true"
            data-testid="scene-transition"
            className="pointer-events-none absolute inset-0 z-25"
            style={{ backgroundColor: b.color, opacity: a }}
          />
        )
      }
    }
    return null
  }

  // 1) report -> tower (8.45..9.35s): clean white-to-cobalt radial bridge from tumbling slide to sky
  if (masterTime >= 8.45 && masterTime <= 9.35) {
    const p = (masterTime - 8.45) / 0.9
    const bell = p < 0.55 ? easeSineInOut(p / 0.55) : easeSineInOut(1 - (p - 0.55) / 0.45)
    return (
      <div
        aria-hidden="true"
        data-testid="scene-transition"
        className="pointer-events-none absolute inset-0 z-25"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.92) 0%, rgba(191,214,255,0.88) 48%, rgba(47,107,255,0.72) 100%)',
          opacity: clamp01(bell * 0.9),
        }}
      />
    )
  }

  // 2) tower -> boat (18.40..19.65s): warm sunset wash (#F4A24A -> #F28B82) bridging orbit into golden ocean
  if (masterTime >= 18.4 && masterTime <= 19.65) {
    const p = (masterTime - 18.4) / 1.25
    const bell = p < 0.48 ? easeSineInOut(p / 0.48) : easeSineInOut(1 - (p - 0.48) / 0.52)
    return (
      <div
        aria-hidden="true"
        data-testid="scene-transition"
        className="pointer-events-none absolute inset-0 z-25"
        style={{
          background:
            'linear-gradient(180deg, rgba(242,139,130,0.95) 0%, rgba(244,162,74,0.96) 65%, rgba(255,227,163,0.9) 100%)',
          opacity: clamp01(bell * 0.92),
        }}
      />
    )
  }

  // 3) deep -> gauge (50.25..51.55s): rising geometric salmon (#F28B82) sheet wipe
  if (masterTime >= 50.25 && masterTime <= 51.55) {
    if (masterTime < 51.0) {
      const inP = easeExpoInOut((masterTime - 50.25) / 0.75)
      const topPct = (1 - inP) * 100
      return (
        <div
          aria-hidden="true"
          data-testid="scene-transition"
          className="pointer-events-none absolute inset-0 z-25"
          style={{
            backgroundColor: COLORS.salmon,
            clipPath: `inset(${topPct.toFixed(2)}% 0 0 0)`,
          }}
        />
      )
    }
    const outP = easeSineInOut((masterTime - 51.0) / 0.55)
    return (
      <div
        aria-hidden="true"
        data-testid="scene-transition"
        className="pointer-events-none absolute inset-0 z-25"
        style={{
          backgroundColor: COLORS.salmon,
          opacity: clamp01(1 - outP),
        }}
      />
    )
  }

  // 4) gauge -> gears (60.45..61.55s): mint (#A8E6CF) iris portal expanding from gauge monitor
  if (masterTime >= 60.45 && masterTime <= 61.55) {
    if (masterTime < 61.0) {
      const p = easeExpoInOut((masterTime - 60.45) / 0.55)
      const rPct = 4 + p * 125
      return (
        <div
          aria-hidden="true"
          data-testid="scene-transition"
          className="pointer-events-none absolute inset-0 z-25"
          style={{
            backgroundColor: COLORS.mint,
            clipPath: `circle(${rPct.toFixed(1)}% at 85% 78%)`,
          }}
        />
      )
    }
    const fadeOut = easeSineInOut((masterTime - 61.0) / 0.55)
    return (
      <div
        aria-hidden="true"
        data-testid="scene-transition"
        className="pointer-events-none absolute inset-0 z-25"
        style={{
          backgroundColor: COLORS.mint,
          opacity: clamp01(1 - fadeOut),
        }}
      />
    )
  }

  // 5) gears -> swarm (70.45..71.55s): warm paper (#F7F4EC) CRT iris expanding from right monitor
  if (masterTime >= 70.45 && masterTime <= 71.55) {
    if (masterTime < 71.0) {
      const p = easeExpoInOut((masterTime - 70.45) / 0.55)
      const rPct = 3 + p * 125
      return (
        <div
          aria-hidden="true"
          data-testid="scene-transition"
          className="pointer-events-none absolute inset-0 z-25"
          style={{
            backgroundColor: '#F7F4EC',
            clipPath: `circle(${rPct.toFixed(1)}% at 84% 55%)`,
          }}
        />
      )
    }
    const fadeOut = easeSineInOut((masterTime - 71.0) / 0.55)
    return (
      <div
        aria-hidden="true"
        data-testid="scene-transition"
        className="pointer-events-none absolute inset-0 z-25"
        style={{
          backgroundColor: '#F7F4EC',
          opacity: clamp01(1 - fadeOut),
        }}
      />
    )
  }

  // 6) swarm -> signature (79.15..80.65s): #0A0A0A studio veil bridge into dark reflective floor
  if (masterTime >= 79.15 && masterTime <= 80.65) {
    const p =
      masterTime < 80.0
        ? easeSineInOut((masterTime - 79.15) / 0.85)
        : 1 - easeSineInOut((masterTime - 80.0) / 0.65)
    return (
      <div
        aria-hidden="true"
        data-testid="scene-transition"
        className="pointer-events-none absolute inset-0 z-25"
        style={{
          backgroundColor: COLORS.stageBlack,
          opacity: clamp01(p * 0.95),
        }}
      />
    )
  }

  return null
}
