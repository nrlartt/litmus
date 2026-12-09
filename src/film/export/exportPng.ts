import type { StoryJSON } from '@/src/story/types'
import { useFilmStore } from '../store'
import { compositeCurrentStage, getPngExportSize } from './stageComposite'

export interface PngExportResult {
  width: number
  height: number
  fileName: string
  blob: Blob
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  window.setTimeout(() => {
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, 1500)
}

/**
 * Renders the current stage frame offscreen at spec 4K/half-4K dimensions (§15.1),
 * composites attribution and watermark, and downloads `wallet-portrait-{short}-{scene}-{aspect}.png`.
 */
export async function exportStagePng(
  story: StoryJSON,
  options: { download?: boolean } = { download: true },
): Promise<PngExportResult> {
  const { aspect, gpuTier, sceneId } = useFilmStore.getState()
  const { width, height } = getPngExportSize(aspect, gpuTier === 'low')

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  await compositeCurrentStage(canvas, story)

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b)
        else reject(new Error('Failed to encode PNG'))
      },
      'image/png',
      1.0,
    )
  })

  const aspectSlug = aspect.replace(':', 'x')
  const safeShort = story.addressShort.replace(/[^a-zA-Z0-9]/g, '')
  const fileName = `wallet-portrait-${safeShort}-${sceneId}-${aspectSlug}.png`

  if (options.download !== false) {
    triggerBlobDownload(blob, fileName)
  }

  return { width, height, fileName, blob }
}
