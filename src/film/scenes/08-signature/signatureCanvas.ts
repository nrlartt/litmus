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
    monoFamily?: string
  },
) {
  const { width, height } = getSignatureCanvasDims(opts.aspect)
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  // Warm paper stock ground (#F3EEE2)
  ctx.fillStyle = '#F3EEE2'
  ctx.fillRect(0, 0, width, height)

  const scale = width / 1600
  const padX = Math.round(width * 0.075)
  const padY = Math.round(height * 0.08)
  const mono = opts.monoFamily ?? 'monospace'

  // Top-left header metadata
  ctx.font = `500 ${Math.round((opts.aspect === '9:16' ? 28 : 30) * scale)}px ${opts.interFamily}`
  ctx.fillStyle = '#3A4456'
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  ctx.fillText(`WALLET PORTRAIT · ${opts.addressShort}`, padX, padY)

  // Top-right Bauhaus signature stamp
  const stampSize = Math.round((opts.aspect === '9:16' ? 165 : 195) * scale)
  drawSignaturePatternStamp(ctx, opts.pattern, width - padX - stampSize, padY - 6, stampSize)

  // Geist Mono #2B5CFF code lines above the Newsreader verdict
  const codePx = Math.round((opts.aspect === '9:16' ? 24 : 28) * scale)
  const codeLineH = codePx * 1.45
  const codeTop = Math.round(height * (opts.aspect === '9:16' ? 0.24 : 0.25))
  const codeLines = [
    `const portrait = verify("${opts.addressShort}");`,
    `portrait.seal({ signature: "8x8", date: "${opts.dateDisplay}" });`,
    `// status: ${opts.sealed ? 'sealed_on_chain' : 'ready_to_seal'}`,
  ]
  ctx.font = `500 ${codePx}px ${mono}`
  ctx.fillStyle = '#2B5CFF'
  codeLines.forEach((cl, i) => {
    ctx.fillText(cl, padX, codeTop + i * codeLineH)
  })
  const lastCodeW = ctx.measureText(codeLines[codeLines.length - 1]).width
  if (opts.cursorVisible) {
    ctx.fillRect(
      padX + lastCodeW + 8,
      codeTop + (codeLines.length - 1) * codeLineH + 2,
      Math.max(3, Math.round(3 * scale)),
      codePx * 0.95,
    )
  }

  // Newsreader 64px (@1600 -> 68-82px legible at distance) #14161C typed verdict
  const maxLines = opts.aspect === '9:16' ? 3 : 2
  const verdictFontPx = Math.round((opts.aspect === '9:16' ? 62 : 76) * scale)
  ctx.font = `400 ${verdictFontPx}px ${opts.serifFamily}`
  const maxTextW = width - padX * 2 - (opts.aspect === '9:16' ? 0 : Math.round(140 * scale))
  const fullLines = wrapWords(ctx, opts.verdictLine, maxTextW, maxLines)
  const lineH = verdictFontPx * 1.15

  const textTop = Math.round(height * (opts.aspect === '9:16' ? 0.5 : 0.53))

  // #2B5CFF Figma selection box framing verdict
  const longestFull = Math.max(
    maxTextW * 0.48,
    ...fullLines.map(l => ctx.measureText(l).width),
  )
  const boxPadX = Math.round(28 * scale)
  const boxPadY = Math.round(22 * scale)
  const bx = padX - boxPadX
  const by = textTop - boxPadY
  const bw = Math.min(width - padX - bx + 16, longestFull + boxPadX * 2)
  const bh = Math.max(1, fullLines.length) * lineH + boxPadY * 2

  ctx.save()
  ctx.strokeStyle = '#2B5CFF'
  ctx.lineWidth = Math.max(2, Math.round(3.5 * scale))
  ctx.strokeRect(bx, by, bw, bh)

  // 8 handles
  const hs = Math.max(8, Math.round(12 * scale))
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
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs)
    ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs)
  }
  ctx.restore()

  // Typed verdict characters (#14161C ink)
  ctx.font = `400 ${verdictFontPx}px ${opts.serifFamily}`
  ctx.fillStyle = '#14161C'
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
    ctx.fillStyle = '#2B5CFF'
    ctx.fillRect(cursorX, cursorY + verdictFontPx * 0.08, Math.max(3, Math.round(4 * scale)), verdictFontPx * 0.86)
  }

  // Bottom-right seal footer
  ctx.font = `500 ${Math.round((opts.aspect === '9:16' ? 24 : 26) * scale)}px ${mono}`
  ctx.fillStyle = '#3A4456'
  ctx.textAlign = 'right'
  ctx.textBaseline = 'bottom'
  const sealText = opts.sealed ? 'sealed' : 'awaiting seal'
  ctx.fillText(`${opts.dateDisplay} · ${sealText}`, width - padX, height - padY + 6)
}
