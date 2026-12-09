export const SCENE_COUNT = 13
export const SCENE_SEC = 10
export const DURATION_SEC = SCENE_COUNT * SCENE_SEC
export const HALF_OVERLAP_SEC = 1.45

/** A scene's clock is shared by its standalone and overlapping render paths. */
export function continuousActTime(scene: number, seconds: number, overlap = HALF_OVERLAP_SEC) {
  const start = scene === 0 ? 0 : scene * SCENE_SEC - overlap
  const end = scene === SCENE_COUNT - 1 ? DURATION_SEC : (scene + 1) * SCENE_SEC + overlap
  return Math.max(0, Math.min(1, (seconds - start) / (end - start)))
}
