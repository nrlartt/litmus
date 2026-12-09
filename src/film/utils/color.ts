import * as THREE from 'three'
import { COLORS } from '@/src/config/constants'

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function invLerp(a: number, b: number, v: number): number {
  if (Math.abs(b - a) < 1e-9) return 0
  return clamp01((v - a) / (b - a))
}

export function logMap(v: number, minV: number, maxV: number, minOut: number, maxOut: number): number {
  const safeV = Math.max(minV, Math.min(maxV, v))
  const t = invLerp(Math.log10(minV), Math.log10(maxV), Math.log10(safeV))
  return lerp(minOut, maxOut, t)
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

function linearToSrgb(c: number): number {
  const clamped = clamp01(c)
  return clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055
}

type Oklab = [number, number, number]

function hexToOklab(hex: string): Oklab {
  const clean = hex.replace('#', '')
  const r = srgbToLinear(parseInt(clean.slice(0, 2), 16) / 255)
  const g = srgbToLinear(parseInt(clean.slice(2, 4), 16) / 255)
  const b = srgbToLinear(parseInt(clean.slice(4, 6), 16) / 255)

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

function oklabToRgb([L, a, b]: Oklab): [number, number, number] {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.291485548 * b

  const l = l_ * l_ * l_
  const m = m_ * m_ * m_
  const s = s_ * s_ * s_

  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s

  return [linearToSrgb(r), linearToSrgb(g), linearToSrgb(bl)]
}

const GT_STOPS: Array<{ score: number; lab: Oklab }> = [
  { score: 0, lab: hexToOklab(COLORS.gt0) },
  { score: 40, lab: hexToOklab(COLORS.gt40) },
  { score: 70, lab: hexToOklab(COLORS.gt70) },
  { score: 100, lab: hexToOklab(COLORS.gt100) },
]
const NULL_LAB = hexToOklab(COLORS.gtNull)

export function gtColorRgb(score: number | null, darken = 1): [number, number, number] {
  if (score === null || !Number.isFinite(score)) {
    const [r, g, b] = oklabToRgb(NULL_LAB)
    return [r * darken, g * darken, b * darken]
  }
  const s = Math.max(0, Math.min(100, score))
  for (let i = 0; i < GT_STOPS.length - 1; i++) {
    const lo = GT_STOPS[i]
    const hi = GT_STOPS[i + 1]
    if (s <= hi.score) {
      const t = invLerp(lo.score, hi.score, s)
      const [r, g, b] = oklabToRgb([
        lerp(lo.lab[0], hi.lab[0], t),
        lerp(lo.lab[1], hi.lab[1], t),
        lerp(lo.lab[2], hi.lab[2], t),
      ])
      return [r * darken, g * darken, b * darken]
    }
  }
  const [r, g, b] = oklabToRgb(GT_STOPS[GT_STOPS.length - 1].lab)
  return [r * darken, g * darken, b * darken]
}

export function gtColorThree(score: number | null, darken = 1): THREE.Color {
  const [r, g, b] = gtColorRgb(score, darken)
  return new THREE.Color(r, g, b)
}

export function gtColorHex(score: number | null): string {
  const [r, g, b] = gtColorRgb(score, 1)
  const toHex = (c: number) => Math.round(clamp01(c) * 255).toString(16).padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

const _corner = new THREE.Vector3()

/**
 * Projects a 3D Box3 into stage percentage rectangle { x, y, w, h } padded in pct units.
 */
export function projectBoxToStagePct(
  box: THREE.Box3,
  camera: THREE.Camera,
  padPct = 1.0,
): { x: number; y: number; w: number; h: number } | null {
  const { min, max } = box
  const xs = [min.x, max.x]
  const ys = [min.y, max.y]
  const zs = [min.z, max.z]

  let minPx = Infinity
  let maxPx = -Infinity
  let minPy = Infinity
  let maxPy = -Infinity
  let anyFront = false

  for (const x of xs) {
    for (const y of ys) {
      for (const z of zs) {
        _corner.set(x, y, z).project(camera)
        if (_corner.z >= -1 && _corner.z <= 1) anyFront = true
        const px = (_corner.x * 0.5 + 0.5) * 100
        const py = (-_corner.y * 0.5 + 0.5) * 100
        if (px < minPx) minPx = px
        if (px > maxPx) maxPx = px
        if (py < minPy) minPy = py
        if (py > maxPy) maxPy = py
      }
    }
  }

  if (!anyFront || !Number.isFinite(minPx)) return null
  const x = Math.max(1, minPx - padPct)
  const y = Math.max(1, minPy - padPct)
  const x2 = Math.min(99, maxPx + padPct)
  const y2 = Math.min(99, maxPy + padPct)
  if (x2 - x < 1.5 || y2 - y < 1.5) return null
  return { x, y, w: x2 - x, h: y2 - y }
}

const _pt = new THREE.Vector3()

export function projectWorldPointToStagePct(
  worldPos: [number, number, number],
  camera: THREE.Camera,
): { x: number; y: number } | null {
  _pt.set(worldPos[0], worldPos[1], worldPos[2]).project(camera)
  if (_pt.z < -1 || _pt.z > 1) return null
  const x = (_pt.x * 0.5 + 0.5) * 100
  const y = (-_pt.y * 0.5 + 0.5) * 100
  if (x < 2 || x > 98 || y < 2 || y > 98) return null
  return { x, y }
}
