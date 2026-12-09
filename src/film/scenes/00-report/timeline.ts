export interface ReportPhase {
  slide2Push: number // 0 = slide 1 visible, 1 = slide 2 settled
  underlineProgress: number // 0..1 from 6.0s to 6.5s
  is3dTakeover: boolean // true >= 7.1s
  fallProgress: number // 0..1 from 7.2s to 8.8s
  skyOpacity: number // 0..1 from 7.2s to 8.2s
  camPitchRad: number // 0 -> +18 deg from 7.2s to 8.8s
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function easeExpoInOut(t: number): number {
  if (t <= 0) return 0
  if (t >= 1) return 1
  return t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2
}

function easePower2InOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}

function easePower3In(t: number): number {
  return t * t * t
}

export function evalReportPhase(localTime: number, reducedMotion: boolean): ReportPhase {
  const pushT = clamp01((localTime - 4.4) / 0.7)
  const slide2Push = reducedMotion ? (localTime >= 4.4 ? 1 : 0) : easeExpoInOut(pushT)

  const ulT = clamp01((localTime - 6.0) / 0.5)
  const underlineProgress = reducedMotion ? (localTime >= 6.0 ? 1 : 0) : easePower2InOut(ulT)

  const is3dTakeover = localTime >= 7.1
  const fallRaw = clamp01((localTime - 7.2) / 1.6)
  const fallProgress = reducedMotion ? clamp01((localTime - 7.2) / 0.8) : easePower3In(fallRaw)

  const skyRaw = clamp01((localTime - 7.2) / 1.0)
  const skyOpacity = reducedMotion ? (localTime >= 7.2 ? 1 : 0) : skyRaw

  const pitchDeg = 18 * easePower2InOut(fallRaw)
  const camPitchRad = reducedMotion ? 0 : (pitchDeg * Math.PI) / 180

  return {
    slide2Push,
    underlineProgress,
    is3dTakeover,
    fallProgress,
    skyOpacity,
    camPitchRad,
  }
}
