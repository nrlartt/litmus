'use client'

import { COLORS } from '@/src/config/constants'
import type { AspectRatio } from '../../store'

export function getSlide2Dimensions(aspect: AspectRatio): { width: number; height: number } {
  if (aspect === '1:1') return { width: 1536, height: 1536 }
  if (aspect === '9:16') return { width: 1152, height: 2048 }
  return { width: 2048, height: 1152 }
}

export function resolveCssFontFamily(cssVar: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback
  const probe = document.createElement('span')
  probe.style.fontFamily = `var(${cssVar}), ${fallback}`
  probe.style.position = 'absolute'
  probe.style.visibility = 'hidden'
  document.body.appendChild(probe)
  const resolved = getComputedStyle(probe).fontFamily
  probe.remove()
  return resolved || fallback
}

export interface Slide2BoxNorm {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Renders Slide 2 ("This slide is boring.") onto a 2D canvas and returns the
 * normalized percentage bounding box around the headline so SelectionBox aligns
 * accurately across 16:9, 1:1, and 9:16.
 */
export function drawReportSlide2(
  canvas: HTMLCanvasElement,
  aspect: AspectRatio,
  underlineProgress: number,
  serifFamily: string,
): Slide2BoxNorm {
  const { width, height } = getSlide2Dimensions(aspect)
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) return { x: 18, y: 40, w: 64, h: 20 }

  ctx.fillStyle = COLORS.paper
  ctx.fillRect(0, 0, width, height)

  const scale = width / 1920
  const basePx = aspect === '9:16' ? 96 : aspect === '1:1' ? 112 : 132
  const fontPx = Math.round(basePx * scale * (aspect === '9:16' ? 1920 / 1152 * 0.72 : 1))

  ctx.font = `400 ${fontPx}px ${serifFamily}`
  ctx.fillStyle = COLORS.ink
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'

  const partBefore = 'This slide is '
  const targetWord = 'boring.'
  const fullText = `${partBefore}${targetWord}`

  const totalW = ctx.measureText(fullText).width
  const beforeW = ctx.measureText(partBefore).width
  const wordW = ctx.measureText('boring').width

  const cx = width / 2
  const cy = height / 2 - fontPx * 0.04
  const startX = cx - totalW / 2

  ctx.fillText(fullText, startX, cy)

  // Hand-drawn slight arc red #E5484D underline beneath "boring"
  const ulP = Math.max(0, Math.min(1, underlineProgress))
  if (ulP > 0) {
    const ux0 = startX + beforeW - fontPx * 0.03
    const ux2 = startX + beforeW + wordW + fontPx * 0.04
    const ux1 = (ux0 + ux2) * 0.5
    const uy0 = cy + fontPx * 0.56
    const uy1 = uy0 - fontPx * 0.055
    const uy2 = uy0 + fontPx * 0.02

    ctx.save()
    ctx.strokeStyle = COLORS.red
    ctx.lineWidth = Math.max(4, fontPx * 0.06)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()

    const steps = 28
    const maxStep = Math.max(1, Math.floor(steps * ulP))
    for (let i = 0; i <= maxStep; i++) {
      const u = Math.min(ulP, (i / steps))
      const omt = 1 - u
      const px = omt * omt * ux0 + 2 * omt * u * ux1 + u * u * ux2
      const py = omt * omt * uy0 + 2 * omt * u * uy1 + u * u * uy2
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
    ctx.restore()
  }

  const padX = fontPx * 0.32
  const padY = fontPx * 0.42
  return {
    x: ((startX - padX) / width) * 100,
    y: ((cy - fontPx * 0.5 - padY) / height) * 100,
    w: ((totalW + padX * 2) / width) * 100,
    h: ((fontPx + padY * 2) / height) * 100,
  }
}
