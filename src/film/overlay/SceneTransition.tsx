'use client'

import { COLORS } from '@/src/config/constants'
import { useFilmStore } from '../store'

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function easeSineInOut(t: number): number {
  const x = clamp01(t)
  return -(Math.cos(Math.PI * x) - 1) / 2
}

/**
 * Reduced-motion safe crossfade compositor on scene boundaries (112 s timeline).
 * Smooth continuous cuts (paper fold, wash, portal-in zoom) happen directly inside 3D/2D scenes.
 */
export function SceneTransition() {
  const masterTime = useFilmStore(s => s.masterTime)
  const reducedMotion = useFilmStore(s => s.reducedMotion)

  if (!reducedMotion) return null

  const boundaries = [12, 28, 42, 54, 63, 75, 86, 96]
  for (const b of boundaries) {
    const dist = Math.abs(masterTime - b)
    if (dist < 0.2) {
      const alpha = easeSineInOut(1 - dist / 0.2) * 0.55
      return (
        <div
          aria-hidden="true"
          data-testid="scene-transition"
          className="pointer-events-none absolute inset-0 z-25"
          style={{ backgroundColor: COLORS.stageBlack, opacity: alpha }}
        />
      )
    }
  }
  return null
}
