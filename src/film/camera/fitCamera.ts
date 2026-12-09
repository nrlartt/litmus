import * as THREE from 'three'
import type { AspectRatio } from '../store'

export function aspectToNumber(aspect: AspectRatio): number {
  if (aspect === '1:1') return 1
  if (aspect === '9:16') return 9 / 16
  return 16 / 9
}

export interface FittedCameraResult {
  fov: number
  distance: number
  center: THREE.Vector3
}

/**
 * Solves vertical FOV and camera distance so `subjectBox` fits cleanly inside
 * a target aspect ratio frame with `padding` (percentage margin factor, e.g. 1.15).
 * For portrait aspect ratios (< 1), keeps horizontal FOV consistent while
 * clamping vertical FOV to <= 65 degrees per section 13.3.
 */
export function fitCamera(
  subjectBox: THREE.Box3,
  aspect: AspectRatio | number,
  designVFovDeg = 40,
  padding = 1.15,
): FittedCameraResult {
  const aspectNum = typeof aspect === 'number' ? aspect : aspectToNumber(aspect)
  const size = new THREE.Vector3()
  const center = new THREE.Vector3()
  subjectBox.getSize(size)
  subjectBox.getCenter(center)

  const baseVFovRad = THREE.MathUtils.degToRad(designVFovDeg)
  const designAspect = 16 / 9
  const designHFovHalf = Math.tan(baseVFovRad / 2) * designAspect

  let vFovDeg = designVFovDeg
  if (aspectNum < 1) {
    const portraitVFovRad = 2 * Math.atan(designHFovHalf / Math.max(aspectNum, 0.25))
    vFovDeg = Math.min(65, THREE.MathUtils.radToDeg(portraitVFovRad))
  } else if (aspectNum < 1.2) {
    const squareVFovRad = 2 * Math.atan((designHFovHalf * 0.85) / aspectNum)
    vFovDeg = Math.min(60, Math.max(designVFovDeg, THREE.MathUtils.radToDeg(squareVFovRad)))
  }

  const vFovRad = THREE.MathUtils.degToRad(vFovDeg)
  const tanHalfV = Math.tan(vFovRad / 2)
  const tanHalfH = tanHalfV * aspectNum

  const halfH = (size.y * padding) / 2
  const halfW = (size.x * padding) / 2
  const distV = halfH / Math.max(tanHalfV, 1e-4)
  const distH = halfW / Math.max(tanHalfH, 1e-4)
  const distance = Math.max(distV, distH) + size.z / 2

  return {
    fov: vFovDeg,
    distance,
    center,
  }
}
