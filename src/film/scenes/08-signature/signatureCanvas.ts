'use client'

import { COLORS } from '@/src/config/constants'
import type { StoryJSON } from '@/src/story/types'
import type { AspectRatio } from '../../store'

export function getSignatureCanvasDims(aspect: AspectRatio): { width: number; height: number } {
  if (aspect === '9:16') return { width: 1152, height: 2048 }
  return { width: 2048, height: 1152 }
}

function wrapWords(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate
    } else {
      lines.push(current)
      current = w
      if (lines.length === maxLines - 1) break
    }
  }
  const consumed = lines.join(' ').length
  const rest = current || ''
  if (lines.length < maxLines) {
    const remainingWords = text
      .slice(consumed)
      .trim()
    if (lines.length === maxLines - 1 && remainingWords.length > rest.length) {
      // Fit remaining text on last line cleanly
      lines.push(remainingWords)
    } else if (rest) {
      lines.push(rest)
    }
  }
  return lines.slice(0, maxLines)
}

function drawSignaturePatternStamp(
  ctx: CanvasRenderingContext2D,
  pattern: StoryJSON['signaturePattern'],
  x: number,
  y: number,
  size: number,
) {
  const { cells, cols, rows, palette } = pattern
  const cellW = size / cols
  const cellH = size / rows

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const packed = cells[r * cols + c] ?? 0
      if (packed === 0) continue
      const glyph = Math.floor(packed / 16)
      const rot = Math.floor((packed % 16) / 4)
      const colIdx = packed % 4

      const cx = x + (c + 0.5) * cellW
      const cy = y + (r + 0.5) * cellH
      const half = Math.min(cellW, cellH) * 0.42

      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate((rot * Math.PI) / 2)
      ctx.fillStyle = palette[colIdx] ?? COLORS.ink

      if (glyph === 1) {
        ctx.beginPath()
        ctx.arc(0, 0, half * 0.9, 0, Math.PI * 2)
        ctx.fill()
      } else if (glyph === 2) {
        ctx.fillRect(-half, -half, half * 2, half * 2)
      } else if (glyph === 3) {
        ctx.beginPath()
        ctx.moveTo(-half, half)
        ctx.lineTo(0, -half)
        ctx.lineTo(half, half)
        ctx.closePath()
        ctx.fill()
      } else if (glyph === 4) {
        ctx.beginPath()
        ctx.arc(0, 0, half, 0, Math.PI)
        ctx.closePath()
        ctx.fill()
      } else {
        ctx.fillRect(-half * 0.36, -half, half * 0.72, half * 2)
      }
      ctx.restore()
    }
  }
}

export function drawSignatureSlide(
  canvas: HTMLCanvasElement,
  opts: {
    aspect: AspectRatio
    addressShort: string
    verdictLine: string
    typedCount: number
    cursorVisible: boolean
    dateDisplay: string
    sealed: boolean
    pattern: StoryJSON['signaturePattern']
    interFamily: string
    serifFamily: string
  },
) {
  const { width, height } = getSignatureCanvasDims(opts.aspect)
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  // White paper background
  ctx.fillStyle = COLORS.paper
  ctx.fillRect(0, 0, width, height)

  const padX = Math.round(width * 0.075)
  const padY = Math.round(height * 0.085)

  // Top-left metadata
  ctx.font = `500 ${opts.aspect === '9:16' ? 34 : 40}px ${opts.interFamily}`
  ctx.fillStyle = COLORS.ink3
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  ctx.fillText(`Wallet Portrait \u00B7 ${opts.addressShort}`, padX, padY)

  // Top-right generative signature stamp
  const stampSize = opts.aspect === '9:16' ? 190 : 220
  drawSignaturePatternStamp(ctx, opts.pattern, width - padX - stampSize, padY - 12, stampSize)

  // Centre-left verdict typography + selection box + cursor
  const maxLines = opts.aspect === '9:16' ? 3 : 2
  const verdictFontPx = opts.aspect === '9:16' ? 102 : 120
  ctx.font = `400 ${verdictFontPx}px ${opts.serifFamily}`
  const maxTextW = width - padX * 2 - (opts.aspect === '9:16' ? 0 : 120)
  const fullLines = wrapWords(ctx, opts.verdictLine, maxTextW, maxLines)
  const lineH = verdictFontPx * 1.12

  const blockHeight = Math.max(1, fullLines.length) * lineH
  const textTop = Math.round(height * (opts.aspect === '9:16' ? 0.38 : 0.41) - blockHeight / 2)

  // Draw blue selection box sized around the full verdict bounding box
  const longestFull = Math.max(
    maxTextW * 0.52,
    ...fullLines.map(l => ctx.measureText(l).width),
  )
  const boxPadX = 34
  const boxPadY = 26
  const bx = padX - boxPadX
  const by = textTop - boxPadY
  const bw = Math.min(width - padX - bx + 18, longestFull + boxPadX * 2)
  const bh = blockHeight + boxPadY * 2

  ctx.save()
  ctx.strokeStyle = COLORS.primaryBlue
  ctx.lineWidth = 4
  ctx.strokeRect(bx, by, bw, bh)

  // Chip "Verdict"
  ctx.fillStyle = COLORS.primaryBlue
  ctx.fillRect(bx, by - 40, 128, 36)
  ctx.font = `600 22px ${opts.interFamily}`
  ctx.fillStyle = COLORS.paper
  ctx.textBaseline = 'middle'
  ctx.fillText('Verdict', bx + 16, by - 22)

  // 8 handles
  const hs = 14
  const pts: Array<[number, number]> = [
    [bx, by],
    [bx + bw / 2, by],
    [bx + bw, by],
    [bx + bw, by + bh / 2],
    [bx + bw, by + bh],
    [bx + bw / 2, by + bh],
    [bx, by + bh],
    [bx, by + bh / 2],
  ]
  for (const [hx, hy] of pts) {
    ctx.fillStyle = COLORS.paper
    ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs)
    ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs)
  }
  ctx.restore()

  // Typed text characters across wrapped lines
  ctx.font = `400 ${verdictFontPx}px ${opts.serifFamily}`
  ctx.fillStyle = COLORS.ink
  ctx.textBaseline = 'top'
  let remaining = Math.max(0, opts.typedCount)
  let cursorX = padX
  let cursorY = textTop

  fullLines.forEach((line, idx) => {
    const y = textTop + idx * lineH
    if (remaining <= 0) {
      if (idx === 0) {
        cursorX = padX
        cursorY = y
      }
      return
    }
    const slice = line.slice(0, remaining)
    ctx.fillText(slice, padX, y)
    cursorX = padX + ctx.measureText(slice).width + 6
    cursorY = y
    remaining -= slice.length + 1
  })

  if (opts.cursorVisible) {
    ctx.fillStyle = COLORS.primaryBlue
    ctx.fillRect(cursorX, cursorY + verdictFontPx * 0.06, 5, verdictFontPx * 0.88)
  }

  // Bottom-right seal status
  ctx.font = `500 ${opts.aspect === '9:16' ? 30 : 34}px ${opts.interFamily}`
  ctx.fillStyle = COLORS.ink3
  ctx.textAlign = 'right'
  ctx.textBaseline = 'bottom'
  const sealText = opts.sealed ? '\u2713' : 'not yet'
  ctx.fillText(`${opts.dateDisplay} \u00B7 sealed: ${sealText}`, width - padX, height - padY + 10)
}
