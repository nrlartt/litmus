export interface ReportPhase {
  slideIndex: 0 | 1 | 2
  slide2Push: number // 0 -> 1 around t=3.4..4.0
  slide3Push: number // 0 -> 1 around t=7.6..8.2
  is3dTakeover: boolean // true >= 10.6s
  foldProgress: number // 0 -> 1 from 10.6s to 12.0s (matches tower start pull-back)
  skyOpacity: number // 0 -> 1 from 10.6s to 11.7s
  camPitchRad: number
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function easeExpoInOut(t: number): number {
  if (t <= 0) return 0
  if (t >= 1) return 1
  return t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2
}

function easeSmoother(t: number): number {
  const x = clamp01(t)
  return x * x * x * (x * (x * 6 - 15) + 10)
}

export function evalReportPhase(localTime: number, reducedMotion: boolean): ReportPhase {
  const push2 = reducedMotion
    ? localTime >= 3.6
      ? 1
      : 0
    : easeExpoInOut(clamp01((localTime - 3.4) / 0.65))
  const push3 = reducedMotion
    ? localTime >= 7.8
      ? 1
      : 0
    : easeExpoInOut(clamp01((localTime - 7.6) / 0.65))

  const slideIndex: 0 | 1 | 2 = localTime < 3.6 ? 0 : localTime < 7.8 ? 1 : 2
  const is3dTakeover = localTime >= 10.6
  const foldRaw = clamp01((localTime - 10.6) / 1.4)
  const foldProgress = reducedMotion ? clamp01((localTime - 10.6) / 0.5) : easeSmoother(foldRaw)
  const skyOpacity = reducedMotion ? (localTime >= 10.6 ? 1 : 0) : clamp01((localTime - 10.6) / 0.9)
  const camPitchRad = reducedMotion ? 0 : (14 * Math.PI * easeSmoother(foldRaw)) / 180

  return {
    slideIndex,
    slide2Push: push2,
    slide3Push: push3,
    is3dTakeover,
    foldProgress,
    skyOpacity,
    camPitchRad,
  }
}
