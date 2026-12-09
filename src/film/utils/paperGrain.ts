'use client'

/**
 * Bauhaus risograph / letterpress palette calibrated directly against the reference artifact.
 */
export const PRINT_PALETTE = {
  salmon: '#F9B9A7',
  mint: '#94DCBD',
  yellow: '#FEC312',
  red: '#F0472B',
  ink: '#161412',
  paper: '#F3EEE2',
  stripeBlueA: '#3242CC',
  stripeBlueB: '#2A2AA2',
  headlineBlue: '#282AA2',
} as const

let cachedGrainUrl: string | null = null

/**
 * Generates a tileable 512x512 multi-octave paper grain PNG data URL once per session.
 * Blended via `mix-blend-mode: multiply` across 2D scenes for tactile paper stock.
 */
export function getPaperGrainDataUrl(): string {
  if (typeof document === 'undefined') return ''
  if (cachedGrainUrl !== null) return cachedGrainUrl

  const size = 512
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')
  if (!ctx) return ''

  const img = ctx.createImageData(size, size)
  const d = img.data

  // Deterministic pseudo-noise fbm approximation so screenshots match across runs
  let seed = 1337
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4
      const fine = rand() * 0.55
      const wave =
        Math.sin(x * 0.08 + y * 0.04) * 0.14 +
        Math.cos(y * 0.11 - x * 0.03) * 0.12 +
        0.5
      const fiber = x % 7 === 0 || y % 11 === 0 ? 0.05 : 0
      const v = Math.max(0, Math.min(255, Math.round((0.86 + (fine - 0.27) * 0.16 + (wave - 0.5) * 0.06 - fiber) * 255)))
      // Slightly warm ivory paper bias
      d[idx] = Math.min(255, v + 3)
      d[idx + 1] = v
      d[idx + 2] = Math.max(0, v - 5)
      d[idx + 3] = 255
    }
  }

  ctx.putImageData(img, 0, 0)
  cachedGrainUrl = c.toDataURL('image/png')
  return cachedGrainUrl
}
