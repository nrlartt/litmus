import { ATTRIBUTION_SHORT, COLORS } from '@/src/config/constants'
import type { StoryJSON } from '@/src/story/types'
import { captureStageWebGL } from '../Stage3D'
import { drawReportSlide2, resolveCssFontFamily } from '../scenes/00-report/slideCanvas'
import { type AspectRatio, useFilmStore } from '../store'

export function getPngExportSize(
  aspect: AspectRatio,
  lowTier: boolean,
): { width: number; height: number } {
  const div = lowTier ? 2 : 1
  if (aspect === '1:1') return { width: 2160 / div, height: 2160 / div }
  if (aspect === '9:16') return { width: 2160 / div, height: 3840 / div }
  return { width: 3840 / div, height: 2160 / div }
}

export function getVideoExportSize(aspect: AspectRatio): {
  width: number
  height: number
  bitrate: number
} {
  if (aspect === '1:1') return { width: 1080, height: 1080, bitrate: 8_000_000 }
  if (aspect === '9:16') return { width: 1080, height: 1920, bitrate: 12_000_000 }
  return { width: 1920, height: 1080, bitrate: 12_000_000 }
}

async function rasterizeStageSvg(
  svgEl: SVGSVGElement,
  bgColor: string,
  width: number,
  height: number,
  ctx: CanvasRenderingContext2D,
): Promise<void> {
  const cloned = svgEl.cloneNode(true) as SVGSVGElement
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  cloned.setAttribute('width', String(width))
  cloned.setAttribute('height', String(height))

  let xml = new XMLSerializer().serializeToString(cloned)
  xml = xml
    .replaceAll('var(--font-sans)', 'Inter, system-ui, sans-serif')
    .replaceAll('var(--font-mono)', 'JetBrains Mono, ui-monospace, monospace')
    .replaceAll('var(--font-serif)', 'Instrument Serif, Georgia, serif')

  ctx.fillStyle = bgColor
  ctx.fillRect(0, 0, width, height)

  const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    await new Promise<void>((resolve, reject) => {
      const img = new Image()
      img.onload = () => {
        ctx.drawImage(img, 0, 0, width, height)
        resolve()
      }
      img.onerror = () => reject(new Error('SVG rasterization failed'))
      img.src = url
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Composites the currently active stage frame (3D WebGL, SVG 2D, or Slide DOM) plus
 * Counter + CoinGecko/GeckoTerminal attribution + watermark onto `targetCanvas`.
 */
export async function compositeCurrentStage(
  targetCanvas: HTMLCanvasElement,
  story: StoryJSON,
): Promise<void> {
  const state = useFilmStore.getState()
  const { sceneId, sceneLocalTime, aspect } = state
  const { width, height } = targetCanvas
  const ctx = targetCanvas.getContext('2d')
  if (!ctx) return

  ctx.clearRect(0, 0, width, height)

  const is3D =
    (sceneId === 'report' && sceneLocalTime >= 7.1) ||
    sceneId === 'tower' ||
    sceneId === 'boat' ||
    sceneId === 'surface' ||
    sceneId === 'deep' ||
    sceneId === 'signature'

  if (is3D) {
    ctx.fillStyle = sceneId === 'signature' ? COLORS.stageBlack : COLORS.ocean
    ctx.fillRect(0, 0, width, height)
    const glCanvas = captureStageWebGL()
    if (glCanvas && glCanvas.width > 0 && glCanvas.height > 0) {
      ctx.drawImage(glCanvas, 0, 0, width, height)
    }
  } else if (sceneId === 'report') {
    if (sceneLocalTime < 3.4) {
      // Slide 1 dark neutral slate
      ctx.fillStyle = '#0F1115'
      ctx.fillRect(0, 0, width, height)
      ctx.fillStyle = COLORS.paper
      ctx.font = `700 ${Math.round(width * 0.048)}px Inter, system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('Another quarter.', width * 0.5, height * 0.44)
      ctx.fillStyle = 'rgba(255,255,255,0.68)'
      ctx.font = `400 ${Math.round(width * 0.022)}px Inter, system-ui, sans-serif`
      ctx.fillText(`Solana Wallet Review · ${story.addressShort}`, width * 0.5, height * 0.54)
    } else {
      const slideCanvas = document.createElement('canvas')
      const serif = resolveCssFontFamily('--font-serif', 'Georgia, serif')
      const underlineP = Math.max(0, Math.min(1, (sceneLocalTime - 5.2) / 0.8))
      drawReportSlide2(slideCanvas, aspect, underlineP, serif)
      ctx.fillStyle = '#E8ECF2'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(slideCanvas, 0, 0, width, height)
    }
  } else {
    const stageEl = document.querySelector<HTMLElement>('[data-testid="film-stage"]')
    const svgEl = stageEl?.querySelector<SVGSVGElement>('svg')
    const bgMap: Record<string, string> = {
      gauge: COLORS.salmon,
      gears: COLORS.mint,
      swarm: '#F7F4EC',
    }
    const bg = bgMap[sceneId] ?? COLORS.paper
    if (svgEl) {
      await rasterizeStageSvg(svgEl, bg, width, height, ctx)
    } else {
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, width, height)
    }
  }

  // Composite Attribution Footer (bottom-left) + Wallet badge (bottom-right)
  const padX = Math.round(width * 0.045)
  const padY = Math.round(height * 0.045)
  const footerH = Math.max(28, Math.round(height * 0.036))
  const fontSize = Math.max(12, Math.round(height * 0.017))
  const pillW = Math.min(width - padX * 2, Math.round(fontSize * 34))

  ctx.save()
  ctx.fillStyle = 'rgba(10, 10, 12, 0.72)'
  ctx.beginPath()
  ctx.roundRect(padX, height - padY - footerH, pillW, footerH, 8)
  ctx.fill()

  ctx.fillStyle = COLORS.paper
  ctx.font = `500 ${fontSize}px Inter, system-ui, sans-serif`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText(
    `${ATTRIBUTION_SHORT}  ·  ${story.addressShort}`,
    padX + 14,
    height - padY - footerH * 0.5,
  )
  ctx.restore()
}

/**
 * Draws a branded 2-second end card for video exports (§15.2).
 */
export function drawExportEndCard(
  canvas: HTMLCanvasElement,
  story: StoryJSON,
  siteUrl: string,
): void {
  const { width, height } = canvas
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.fillStyle = COLORS.stageBlack
  ctx.fillRect(0, 0, width, height)

  // Minimalist accent border
  ctx.strokeStyle = COLORS.primaryBlue
  ctx.lineWidth = 4
  ctx.strokeRect(width * 0.06, height * 0.08, width * 0.88, height * 0.84)

  ctx.fillStyle = COLORS.paper
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `400 ${Math.round(width * 0.046)}px "Instrument Serif", Georgia, serif`
  ctx.fillText(`"${story.verdict.line}"`, width * 0.5, height * 0.39)

  ctx.fillStyle = COLORS.mint
  ctx.font = `600 ${Math.round(width * 0.02)}px "JetBrains Mono", monospace`
  ctx.fillText(
    `${story.addressShort}  ·  ${story.totals.tokenCount} tokens  ·  ${story.longTail.countPct.display} long tail`,
    width * 0.5,
    height * 0.53,
  )

  ctx.fillStyle = 'rgba(255,255,255,0.78)'
  ctx.font = `500 ${Math.round(width * 0.018)}px Inter, system-ui, sans-serif`
  ctx.fillText(siteUrl, width * 0.5, height * 0.65)

  ctx.fillStyle = 'rgba(255,255,255,0.52)'
  ctx.font = `400 ${Math.round(width * 0.015)}px Inter, system-ui, sans-serif`
  ctx.fillText(ATTRIBUTION_SHORT, width * 0.5, height * 0.72)
}
