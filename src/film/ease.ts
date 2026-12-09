import type * as THREE from 'three'

export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const smooth = (t: number): number => {
  const x = clamp(t)
  return x * x * (3 - 2 * x)
}
export const smoother = (t: number): number => {
  const x = clamp(t)
  return x * x * x * (x * (x * 6 - 15) + 10)
}
export const io3 = (t: number): number => {
  const x = clamp(t)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}
export const out3 = (t: number): number => 1 - Math.pow(1 - clamp(t), 3)
export const in2 = (t: number): number => {
  const x = clamp(t)
  return x * x
}
export const outBack = (t: number, s = 1.4): number => {
  const x = clamp(t) - 1
  return 1 + (s + 1) * x * x * x + s * x * x
}
export const ioExpo = (t: number): number => {
  const x = clamp(t)
  if (x === 0) return 0
  if (x === 1) return 1
  return x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2
}
export const spring = (t: number, f = 1.6, d = 5): number => {
  const x = clamp(t, 0, 10)
  return 1 - Math.exp(-d * x) * Math.cos(Math.PI * 2 * f * x)
}
export const k = (local: number, a: number, b: number, e: (v: number) => number = io3): number =>
  e((local - a) / Math.max(1e-4, b - a))

export const filmMouse = { x: 0, y: 0 }

/**
 * Adds organic camera breathing, subtle horizon roll noise (±0.012 rad),
 * and smooth pointer parallax without allocating per frame.
 */
export function applyCameraLife(
  cam: THREE.PerspectiveCamera,
  t: number,
  reducedMotion: boolean,
  skipParallax = false,
): void {
  if (reducedMotion) {
    cam.up.set(0, 1, 0)
    return
  }
  const roll = Math.sin(t * 0.29) * 0.012 + Math.sin(t * 0.41) * 0.006
  cam.up.set(roll, 1, 0).normalize()
  cam.position.x += Math.sin(t * 0.16) * 0.1
  cam.position.y += Math.sin(t * 0.23) * 0.05
  cam.position.z += Math.sin(t * 0.09) * 0.1
  if (!skipParallax) {
    cam.position.x += filmMouse.x * 0.45
    cam.position.y += filmMouse.y * 0.2
  }
}
