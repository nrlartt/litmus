export interface SignaturePhase {
  camProgress: number // 0 -> 1 over 0.0 - 6.0s
  typedCount: number // 55ms/char starting at 2.6s (instant on reducedMotion)
  typingActive: boolean
  endScreenOpacity: number // 0 -> 1 from 8.5s - 9.2s
  endScreenVisible: boolean
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function easePower2InOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}

export function evalSignaturePhase(
  localTime: number,
  verdictLength: number,
  reducedMotion: boolean,
): SignaturePhase {
  const camT = clamp01(localTime / 8.0)
  const camProgress = reducedMotion ? 1 : easePower2InOut(camT)

  const typingStart = 3.2
  const charDuration = 0.06
  let typedCount = verdictLength
  let typingActive = false

  if (!reducedMotion) {
    if (localTime < typingStart) {
      typedCount = 0
    } else {
      const elapsed = localTime - typingStart
      typedCount = Math.min(verdictLength, Math.floor(elapsed / charDuration) + 1)
      typingActive = typedCount < verdictLength
    }
  }

  const endScreenOpacity = clamp01((localTime - 13.5) / 0.8)
  return {
    camProgress,
    typedCount,
    typingActive,
    endScreenOpacity,
    endScreenVisible: localTime >= 13.5,
  }
}
