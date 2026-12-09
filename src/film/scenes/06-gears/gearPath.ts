export interface GearToothPathOptions {
  radius: number
  teeth: number
  toothHeightRatio?: number
}

/**
 * Generates an SVG path string centred at (0, 0) for a spur gear with trapezoid teeth.
 * Outer tooth tip radius = radius; root radius = radius * (1 - toothHeightRatio).
 * Default toothHeightRatio = 0.12 so rootRadius = 0.88 * r as specified.
 */
export function buildGearPath({
  radius,
  teeth,
  toothHeightRatio = 0.12,
}: GearToothPathOptions): string {
  const outerR = radius
  const rootR = radius * (1 - toothHeightRatio)
  const step = (Math.PI * 2) / teeth

  // Angular proportions within each pitch (centred on k * step = tooth centre)
  const tipHalf = step * 0.17
  const rootHalf = step * 0.27

  const pts: Array<[number, number]> = []

  for (let i = 0; i < teeth; i += 1) {
    const c = i * step
    const a1 = c - rootHalf
    const a2 = c - tipHalf
    const a3 = c + tipHalf
    const a4 = c + rootHalf

    pts.push([Math.cos(a1) * rootR, Math.sin(a1) * rootR])
    pts.push([Math.cos(a2) * outerR, Math.sin(a2) * outerR])
    pts.push([Math.cos(a3) * outerR, Math.sin(a3) * outerR])
    pts.push([Math.cos(a4) * rootR, Math.sin(a4) * rootR])
  }

  return (
    pts
      .map(
        ([x, y], idx) =>
          `${idx === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`,
      )
      .join(' ') + ' Z'
  )
}

/**
 * Solves exact mesh rotation (in radians) for driven gear B given driver gear A
 * rotated by `rotA`, placed at contact angle `thetaAB = atan2(yB - yA, xB - xA)`.
 */
export function solveMeshedRotation(
  rotA: number,
  teethA: number,
  teethB: number,
  thetaAB: number,
): number {
  return (
    thetaAB +
    Math.PI -
    Math.PI / teethB -
    (teethA / teethB) * (rotA - thetaAB)
  )
}
