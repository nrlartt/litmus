import { exitCalendar } from '../core/film-data'
import { insights } from '../core/insights'
import type { Language, WalletProfile } from '../core/types'

const PPT_BLUE = '#2b5cff'
const DISPLAY_STACK = '"Inter", "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif'
const SERIF_STACK = '"Instrument Serif", Georgia, "Times New Roman", serif'
const MONO_STACK = '"IBM Plex Mono", ui-monospace, monospace'

const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v))
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}
const mixNum = (a: number, b: number, t: number) => a + (b - a) * t

function usd(v: number) {
  const abs = Math.abs(v)
  const sign = v < 0 ? '-' : ''
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 1_000) return `${sign}$${Math.round(abs).toLocaleString('en-US')}`
  return `${sign}$${abs.toFixed(0)}`
}

function shortAddr(address: string) {
  return address.length > 10 ? `${address.slice(0, 4)}…${address.slice(-4)}` : address
}

/** Crisp PowerPoint / Figma #2b5cff bounding box with 8 corner/edge square handles + rotation stalk. */
export function drawPptSelectionBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  s: number,
  options?: { stalk?: boolean; radius?: number; alpha?: number },
): void {
  const alpha = options?.alpha ?? 1
  if (alpha <= 0.01) return
  const r = (options?.radius ?? 5.5) * s
  const stalk = options?.stalk ?? true
  const stalkH = 30 * s

  ctx.save()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = PPT_BLUE
  ctx.lineWidth = Math.max(1.5, 2.5 * s)
  ctx.strokeRect(x, y, w, h)

  if (stalk) {
    const cx = x + w * 0.5
    ctx.beginPath()
    ctx.moveTo(cx, y)
    ctx.lineTo(cx, y - stalkH)
    ctx.stroke()

    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(cx, y - stalkH - r * 0.65, r * 0.9, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }

  const pts: [number, number][] = [
    [x, y],
    [x + w * 0.5, y],
    [x + w, y],
    [x, y + h * 0.5],
    [x + w, y + h * 0.5],
    [x, y + h],
    [x + w * 0.5, y + h],
    [x + w, y + h],
  ]

  for (const [hx, hy] of pts) {
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(hx, hy, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

function typeSlice(text: string, tStart: number, tEnd: number, t: number): string {
  if (t <= tStart) return ''
  if (t >= tEnd) return text
  const frac = (t - tStart) / (tEnd - tStart)
  return text.slice(0, Math.max(0, Math.round(text.length * frac)))
}

function deleteSlice(text: string, tStart: number, tEnd: number, t: number): string {
  if (t <= tStart) return text
  if (t >= tEnd) return ''
  const frac = 1 - (t - tStart) / (tEnd - tStart)
  return text.slice(0, Math.max(0, Math.round(text.length * frac)))
}

function drawPptRibbonAndFooter(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: number,
  pageNum: string,
  logo: HTMLImageElement,
): void {
  const barH = Math.max(12, 24 * s)
  ctx.fillStyle = '#8faadc'
  ctx.fillRect(0, h - barH - Math.max(2, 4 * s), w, Math.max(2, 3 * s))
  ctx.fillStyle = '#3b6ea5'
  ctx.fillRect(0, h - barH, w, barH)

  ctx.fillStyle = '#7f7f7f'
  ctx.font = `400 ${Math.round(22 * s)}px Arial, sans-serif`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(pageNum, w - 34 * s, h - barH - 18 * s)

  ctx.textAlign = 'left'
  ctx.font = `400 ${Math.round(16 * s)}px ${MONO_STACK}`
  const x = 36 * s
  const y = h - barH - 18 * s
  if (logo.complete && logo.naturalWidth) {
    ctx.drawImage(logo, x, y - 15 * s, 18 * s, 18 * s)
    ctx.fillText('Data by CoinGecko API', x + 25 * s, y)
  } else {
    ctx.fillText('Data by CoinGecko API', x, y)
  }
}

export function drawCornerFooter(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: number,
  pageNum: string,
  logo: HTMLImageElement,
  darkInk = false,
): void {
  ctx.save()
  ctx.textBaseline = 'alphabetic'
  ctx.font = `500 ${Math.round(22 * s)}px ${MONO_STACK}`
  ctx.fillStyle = darkInk ? 'rgba(20, 22, 26, 0.72)' : 'rgba(255, 255, 255, 0.78)'
  ctx.textAlign = 'right'
  ctx.fillText(pageNum, w - 38 * s, h - 30 * s)

  ctx.font = `400 ${Math.round(15 * s)}px ${MONO_STACK}`
  ctx.fillStyle = darkInk ? 'rgba(20, 22, 26, 0.56)' : 'rgba(255, 255, 255, 0.58)'
  ctx.textAlign = 'left'
  const x = 36 * s
  const y = h - 30 * s
  if (logo.complete && logo.naturalWidth) {
    ctx.drawImage(logo, x, y - 14 * s, 17 * s, 17 * s)
    ctx.fillText('Data by CoinGecko API', x + 24 * s, y)
  } else {
    ctx.fillText('Data by CoinGecko API', x, y)
  }
  ctx.restore()
}

/**
 * SCENE 0 ('office' -> 'Better.' Tour de Force):
 * - 0.00..0.12: Slide 1 deadpan corporate deck ("Solana Wallet Overview")
 * - 0.12..0.44: Slide 2 Agenda -> "This slide is bad." -> chart bends off top -> grid + "I can fix it."
 * - 0.44..0.80: 7 rapid-fire graphic design worlds (Swiss circle, Editorial Serif, Brutalist Yellow,
 *               Retro Pixel Mint, Cobalt Pinwheel + Typo Wall, Concentric Pink Rings, Chrome Sunset)
 * - 0.80..1.00: Returns false -> WebGL 3D extruded "BETTER." on sunlit tangerine cyclorama!
 */
export function renderAct0Opening(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  profile: WalletProfile,
  ins: ReturnType<typeof insights>,
  lang: Language,
  hide: boolean,
  logo: HTMLImageElement,
): boolean {
  const tr = lang === 'tr'
  const s = Math.min(w / 1920, h / 1080)

  // Stage A: Deadpan Title Slide (0.00 .. 0.12)
  if (t < 0.12) {
    ctx.save()
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
    drawPptRibbonAndFooter(ctx, w, h, s, '1', logo)

    ctx.fillStyle = '#111111'
    ctx.font = `400 ${Math.round(92 * s)}px ${DISPLAY_STACK}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(tr ? 'Solana Cüzdan Özeti' : 'Solana Wallet Overview', w * 0.5, h * 0.44)

    ctx.fillStyle = '#6b7280'
    ctx.font = `400 ${Math.round(38 * s)}px ${DISPLAY_STACK}`
    const sub = profile.sample
      ? tr
        ? 'Zincir Üstü Portföy Değerlendirmesi · Örnek'
        : 'An On-Chain Portfolio Overview'
      : hide
        ? tr
          ? 'Zincir Üstü Portföy Değerlendirmesi'
          : 'An On-Chain Portfolio Overview'
        : `${shortAddr(profile.address)} · Solana`
    ctx.fillText(sub, w * 0.5, h * 0.54)
    ctx.restore()
    return true
  }

  // Stage B: Self-aware Agenda + Exponential Line Breakout + "I can fix it." Grid (0.12 .. 0.44)
  if (t < 0.44) {
    ctx.save()
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)

    // Subtle Swiss layout grid fading in cleanly for "I can fix it."
    const gridAlpha = smoothstep(0.32, 0.37, t)
    if (gridAlpha > 0.01) {
      ctx.save()
      ctx.globalAlpha = gridAlpha
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.55)'
      ctx.lineWidth = Math.max(1, 1.2 * s)
      const cols = 10
      const rows = 6
      for (let c = 1; c < cols; c++) {
        const gx = (c / cols) * w
        ctx.beginPath()
        ctx.moveTo(gx, 0)
        ctx.lineTo(gx, h)
        ctx.stroke()
      }
      for (let r = 1; r < rows; r++) {
        const gy = (r / rows) * h
        ctx.beginPath()
        ctx.moveTo(0, gy)
        ctx.lineTo(w, gy)
        ctx.stroke()
      }
      ctx.restore()
    }

    drawPptRibbonAndFooter(ctx, w, h, s, t < 0.33 ? '2' : t < 0.38 ? '3' : '4', logo)

    const h0 = tr ? 'Gündem' : 'Agenda'
    const h1 = tr ? 'Bu slayt çok sıkıcı.' : 'This slide is bad.'
    const h2 = tr ? 'Düzeltebilirim.' : 'I can fix it.'

    let titleText = h0
    const selected = t >= 0.165
    if (t < 0.175) titleText = h0
    else if (t < 0.20) titleText = deleteSlice(h0, 0.175, 0.20, t)
    else if (t < 0.275) titleText = typeSlice(h1, 0.20, 0.26, t)
    else if (t < 0.295) titleText = h1
    else if (t < 0.32) titleText = deleteSlice(h1, 0.295, 0.32, t)
    else titleText = typeSlice(h2, 0.325, 0.365, t)

    // "I can fix it." snaps to monumental center-stage poster scale on the Swiss grid!
    const snapCenter = smoothstep(0.36, 0.405, t)
    const titleX = mixNum(140 * s, w * 0.5, snapCenter)
    const titleY = mixNum(175 * s, h * 0.53, snapCenter)
    const titleSize = mixNum(78 * s, 148 * s, snapCenter)
    const titleWeight = snapCenter > 0.5 ? 700 : 400

    const bulletsFade = 1 - smoothstep(0.24, 0.295, t)
    if (bulletsFade > 0.01) {
      ctx.save()
      ctx.globalAlpha = bulletsFade
      const bullets = tr
        ? [
            `Ağ: Solana (${profile.sample ? 'Örnek' : hide ? 'Gizli' : shortAddr(profile.address)})`,
            `Gözlenen yaş: ${ins.ageDays !== null ? `${ins.ageDays} gün` : 'Bilinmiyor'}`,
            `Fiyatlanan varlıklar: ${ins.holdings.filter(x => x.value !== null).length} pozisyon`,
            `Eşleşen çıkışlar: ${profile.trades.length} işlem`,
            'Sorular',
          ]
        : [
            'Introduction',
            `Observed age: ${ins.ageDays !== null ? `${ins.ageDays} days` : 'Unavailable'}`,
            `Priced positions: ${ins.holdings.filter(x => x.value !== null).length} assets`,
            `Matched exits: ${profile.trades.length} trades`,
            'Questions',
          ]

      ctx.fillStyle = '#1f2937'
      ctx.font = `400 ${Math.round(42 * s)}px ${DISPLAY_STACK}`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      bullets.forEach((b, idx) => {
        const by = (340 + idx * 100) * s
        ctx.beginPath()
        ctx.arc(174 * s, by - 14 * s, 6 * s, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillText(b, 208 * s, by)
      })
      ctx.restore()
    }

    // Boring linear chart whose blue curve suddenly shoots straight up through the ceiling!
    const chartExit = 1 - smoothstep(0.325, 0.355, t)
    const lineBreak = smoothstep(0.265, 0.335, t)
    if (chartExit > 0.01) {
      const cx = w * 0.54
      const cy = 285 * s
      const cw = w * 0.37
      const ch = 415 * s
      const plotX0 = cx + 62 * s
      const plotX1 = cx + cw - 26 * s
      const plotYBottom = cy + 56 * s + (ch - 90 * s)

      ctx.save()
      ctx.globalAlpha = chartExit * (1 - smoothstep(0.28, 0.32, t) * 0.85)
      ctx.fillStyle = '#262626'
      ctx.font = `400 ${Math.round(31 * s)}px ${DISPLAY_STACK}`
      ctx.textAlign = 'center'
      ctx.fillText(tr ? 'Portföy İlerlemesi (Tahmini)' : 'Portfolio Progress (Projected)', cx + cw * 0.5, cy)

      ctx.font = `400 ${Math.round(21 * s)}px Arial, sans-serif`
      for (let g = 0; g <= 5; g++) {
        const val = g * 20
        const gy = cy + 56 * s + (1 - g / 5) * (ch - 90 * s)
        ctx.strokeStyle = '#e5e7eb'
        ctx.lineWidth = Math.max(1, 1.4 * s)
        ctx.beginPath()
        ctx.moveTo(cx + 56 * s, gy)
        ctx.lineTo(cx + cw - 20 * s, gy)
        ctx.stroke()

        ctx.fillStyle = '#595959'
        ctx.textAlign = 'right'
        ctx.fillText(String(val), cx + 42 * s, gy + 7 * s)
      }

      const xLabels = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6']
      ctx.textAlign = 'center'
      xLabels.forEach((xl, idx) => {
        const lx = plotX0 + (idx / (xLabels.length - 1)) * (plotX1 - plotX0)
        ctx.fillStyle = '#595959'
        ctx.fillText(xl, lx, plotYBottom + 32 * s)
      })
      ctx.restore()

      // The chart line itself bends wildly up off the screen!
      ctx.save()
      ctx.globalAlpha = chartExit
      ctx.strokeStyle = '#2f65b9'
      ctx.lineWidth = Math.max(2.5, 4.8 * s)
      ctx.lineCap = 'round'
      ctx.beginPath()
      const startY = plotYBottom - 22 * s
      ctx.moveTo(plotX0, startY)
      if (lineBreak < 0.02) {
        ctx.lineTo(plotX1, cy + 56 * s + 52 * s)
      } else {
        const tipX = mixNum(plotX1, plotX0 + (plotX1 - plotX0) * 0.52, lineBreak)
        const tipY = mixNum(cy + 56 * s + 52 * s, -40 * s, Math.pow(lineBreak, 1.3))
        ctx.bezierCurveTo(
          plotX0 + (plotX1 - plotX0) * 0.38,
          startY - 12 * s,
          plotX0 + (plotX1 - plotX0) * 0.46,
          mixNum(cy + 200 * s, 120 * s, lineBreak),
          tipX,
          tipY,
        )
      }
      ctx.stroke()
      ctx.restore()
    }

    ctx.fillStyle = '#111111'
    ctx.textAlign = snapCenter > 0.5 ? 'center' : 'left'
    ctx.textBaseline = snapCenter > 0.5 ? 'middle' : 'alphabetic'
    ctx.font = `${titleWeight} ${Math.round(titleSize)}px ${DISPLAY_STACK}`
    ctx.fillText(titleText, titleX, titleY)

    if (selected) {
      const tw = Math.max(36 * s, ctx.measureText(titleText).width)
      const boxH = titleSize * 1.32
      const boxW = tw + 56 * s
      const bx = snapCenter > 0.5 ? titleX - boxW * 0.5 : titleX - 24 * s
      const by = snapCenter > 0.5 ? titleY - boxH * 0.52 : titleY - boxH * 0.80
      drawPptSelectionBox(ctx, bx, by, boxW, boxH, s, { stalk: true, radius: 7.5 })
      if (t < 0.40 && Math.floor(t * 18) % 2 === 0) {
        const curX = snapCenter > 0.5 ? titleX + tw * 0.5 + 8 * s : titleX + tw + 8 * s
        ctx.fillStyle = '#111111'
        ctx.fillRect(curX, by + 16 * s, Math.max(2, 3.5 * s), boxH - 32 * s)
      }
    }

    ctx.restore()
    return true
  }

  // Stage C: 7 Rapid-Fire High-Craft Graphic Design Worlds (0.44 .. 0.80, matching recording_2.mp4!)
  if (t < 0.80) {
    const word = tr ? 'Daha iyi.' : 'Better.'
    const uWord = tr ? 'DAHA İYİ.' : 'BETTER.'
    const lWord = tr ? 'daha iyi.' : 'better.'
    ctx.save()

    if (t < 0.49) {
      // 1. Swiss Constructivist: Warm paper #f4f3ef + giant vermilion circle #e52217 + bold grotesk in #2b5cff box
      ctx.fillStyle = '#f4f3ef'
      ctx.fillRect(0, 0, w, h)
      const u = clamp((t - 0.44) / 0.05)
      ctx.fillStyle = '#e52217'
      ctx.beginPath()
      ctx.arc(w * 0.69, h * 0.39, (285 + u * 22) * s, 0, Math.PI * 2)
      ctx.fill()

      ctx.fillStyle = '#0e0e11'
      ctx.font = `800 ${Math.round(285 * s)}px ${DISPLAY_STACK}`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(word, w * 0.14, h * 0.62)
      const bw = ctx.measureText(word).width + 44 * s
      drawPptSelectionBox(ctx, w * 0.14 - 22 * s, h * 0.47, bw, 310 * s, s, { stalk: true, radius: 9 })
      drawCornerFooter(ctx, w, h, s, '5', logo, true)
    } else if (t < 0.54) {
      // 2. Editorial Ice-Blue Serif: #d8e5f5 + navy rules + italic Serif in #2b5cff box
      ctx.fillStyle = '#d8e5f5'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#18243c'
      ctx.fillRect(w * 0.15, h * 0.16, w * 0.70, 5 * s)
      ctx.fillRect(w * 0.15, h * 0.84, w * 0.70, 5 * s)

      ctx.fillStyle = '#112142'
      ctx.font = `italic 400 ${Math.round(320 * s)}px ${SERIF_STACK}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(word, w * 0.5, h * 0.51)
      drawPptSelectionBox(ctx, w * 0.18, h * 0.29, w * 0.64, h * 0.42, s, { stalk: true, radius: 9 })
      drawCornerFooter(ctx, w, h, s, '6', logo, true)
    } else if (t < 0.59) {
      // 3. Brutalist Yellow Poster: #ffd60a + monumental staggered condensed BLACK typography
      ctx.fillStyle = '#ffd60a'
      ctx.fillRect(0, 0, w, h)
      const u = clamp((t - 0.54) / 0.05)
      const letters = (tr ? 'DAHAİYİ' : 'BETTER').split('')
      ctx.fillStyle = '#09090b'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      letters.forEach((ch, idx) => {
        const lx = w * (0.14 + (idx / (letters.length - 1)) * 0.72)
        const scaleY = 1.65 + 0.35 * Math.sin(u * Math.PI + idx * 0.9)
        const bounceY = Math.sin(u * Math.PI * 2 + idx * 1.1) * 32 * s
        ctx.save()
        ctx.translate(lx, h * 0.51 + bounceY)
        ctx.scale(0.82, scaleY)
        ctx.font = `900 ${Math.round(285 * s)}px ${DISPLAY_STACK}`
        ctx.fillText(ch, 0, 0)
        ctx.restore()
      })
      drawPptSelectionBox(ctx, w * 0.06, h * 0.06, w * 0.88, h * 0.88, s, { stalk: true, radius: 9 })
      drawCornerFooter(ctx, w, h, s, '7', logo, true)
    } else if (t < 0.64) {
      // 4. Retro Pixel Matrix: Mint green #8de6b8 with pixelated stepping + chunky bitmap word
      ctx.fillStyle = '#8de6b8'
      ctx.fillRect(0, 0, w, h)
      const u = clamp((t - 0.59) / 0.05)
      const sz = 44 * s
      ctx.fillStyle = '#141418'
      for (let k = 0; k < 22; k++) {
        const px = Math.floor(((k * 173 + u * 500) % 40)) * sz
        const py = ((k % 3 === 0 ? 1 : k % 3 === 1 ? 19 : 21) * sz) % h
        ctx.fillRect(px, py, sz * 0.88, sz * 0.88)
      }
      ctx.fillStyle = '#e5f9ef'
      for (let k = 0; k < 10; k++) {
        ctx.fillRect((10 + k * 2) * sz, h * 0.77, sz * 1.4, sz * 0.8)
      }
      ctx.fillStyle = '#0f172a'
      ctx.font = `700 ${Math.round(185 * s)}px ${MONO_STACK}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(lWord, w * 0.5, h * 0.49)
      drawPptSelectionBox(ctx, w * 0.17, h * 0.34, w * 0.66, h * 0.28, s, { stalk: true, radius: 8 })
      drawCornerFooter(ctx, w, h, s, '8', logo, true)
    } else if (t < 0.70) {
      // 5. Cobalt Radial Pinwheel opening onto Wavy Coral Ribbon & Typographic Wall!
      const u = clamp((t - 0.64) / 0.06)
      ctx.fillStyle = '#183fe0'
      ctx.fillRect(0, 0, w, h)

      // Repeating typographic wall of token symbols / "better than"
      const syms = profile.holdings.length ? profile.holdings.map(x => x.symbol).join(' · ') + ' · ' : 'SOL · JUP · BONK · '
      const rowStr = (`better than ${syms}`).repeat(5)
      ctx.fillStyle = 'rgba(130, 165, 255, 0.36)'
      ctx.font = `500 ${Math.round(30 * s)}px ${MONO_STACK}`
      ctx.textAlign = 'left'
      for (let r = 0; r < 14; r++) {
        ctx.fillText(rowStr, -((r * 90 + u * 360) % 460) * s, (72 + r * 72) * s)
      }

      // Organic coral-pink wavy ribbon along left edge (exact match to video 00:09!)
      ctx.fillStyle = '#f79ab8'
      ctx.beginPath()
      ctx.moveTo(0, 0)
      for (let y = 0; y <= h; y += 24) {
        const waveX = (155 + Math.sin(y * 0.008 + u * 6.0) * 58) * s
        ctx.lineTo(waveX, y)
      }
      ctx.lineTo(0, h)
      ctx.closePath()
      ctx.fill()

      // Brief radial mint-green pinwheel wipe entering frame
      if (u < 0.35) {
        const angClose = (1 - u / 0.35) * (Math.PI / 8)
        ctx.fillStyle = '#8de6b8'
        for (let b = 0; b < 8; b++) {
          const a0 = (b / 8) * Math.PI * 2 + u * 1.4
          ctx.beginPath()
          ctx.moveTo(w * 0.5, h * 0.5)
          ctx.arc(w * 0.5, h * 0.5, w, a0 - angClose, a0 + angClose)
          ctx.closePath()
          ctx.fill()
        }
      }

      ctx.fillStyle = '#ffffff'
      ctx.font = `700 ${Math.round(188 * s)}px ${DISPLAY_STACK}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(tr ? 'daha iyi' : 'better', w * 0.5, h * 0.50)
      drawCornerFooter(ctx, w, h, s, '9', logo, false)
    } else if (t < 0.75) {
      // 6. Concentric Hypnotic Pink Rings spinning typography
      const u = clamp((t - 0.70) / 0.05)
      ctx.fillStyle = '#f8a8bd'
      ctx.fillRect(0, 0, w, h)
      const cx = w * 0.5
      const cy = h * 0.5
      const ringRadii = [125, 220, 325, 445, 580]
      const ringFont = [48, 56, 66, 74, 82]
      const txtRing = tr ? 'dahaiyi' : 'better'
      ctx.fillStyle = '#18181b'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ringRadii.forEach((rad, ri) => {
        const r = rad * s
        const copies = 10 + ri * 4
        const spin = u * (ri % 2 === 0 ? 1 : -1) * 0.55
        ctx.font = `700 ${Math.round(ringFont[ri] * s)}px ${DISPLAY_STACK}`
        for (let i = 0; i < copies; i++) {
          const theta = (i / copies) * Math.PI * 2 + spin
          const ch = txtRing[i % txtRing.length]
          ctx.save()
          ctx.translate(cx + Math.cos(theta) * r, cy + Math.sin(theta) * r)
          ctx.rotate(theta + Math.PI * 0.5)
          ctx.fillText(ch, 0, 0)
          ctx.restore()
        }
      })
      ctx.fillStyle = '#fff5f7'
      ctx.beginPath()
      ctx.arc(cx, cy, 18 * s, 0, Math.PI * 2)
      ctx.fill()
      drawCornerFooter(ctx, w, h, s, '10', logo, true)
    } else {
      // 7. Liquid Chrome Sunset (0.75 .. 0.80) dissolving cleanly into tangerine studio!
      const u = clamp((t - 0.75) / 0.05)
      const g = ctx.createLinearGradient(0, 0, w * 0.35, h)
      g.addColorStop(0, '#6aa0dc')
      g.addColorStop(0.55, '#a8b7d4')
      g.addColorStop(1, '#e8a888')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)

      ctx.save()
      ctx.font = `800 ${Math.round(280 * s)}px ${DISPLAY_STACK}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      // Deep drop shadow
      ctx.fillStyle = 'rgba(22, 34, 58, 0.32)'
      ctx.fillText(word, w * 0.5 + 14 * s, h * 0.52 + 16 * s)
      // Chrome multi-stop gradient fill
      const cg = ctx.createLinearGradient(0, h * 0.36, 0, h * 0.66)
      cg.addColorStop(0, '#ffffff')
      cg.addColorStop(0.32, '#dbeafe')
      cg.addColorStop(0.48, '#284066')
      cg.addColorStop(0.54, '#f8fafc')
      cg.addColorStop(0.78, '#c7b8a8')
      cg.addColorStop(1, '#ffffff')
      ctx.fillStyle = cg
      ctx.fillText(word, w * 0.5, h * 0.51)
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'
      ctx.lineWidth = Math.max(1.5, 2.5 * s)
      ctx.strokeText(word, w * 0.5, h * 0.51)
      ctx.restore()

      drawPptSelectionBox(ctx, w * 0.16, h * 0.33, w * 0.68, h * 0.35, s, { stalk: true, radius: 9 })
      drawCornerFooter(ctx, w, h, s, '11', logo, true)

      if (u > 0.60) {
        ctx.fillStyle = `rgba(245, 148, 60, ${smoothstep(0.60, 1.0, u)})`
        ctx.fillRect(0, 0, w, h)
      }
    }

    ctx.restore()
    return true
  }

  return false
}

export function drawAct0ExtrudedOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: number,
  logo: HTMLImageElement,
): void {
  const bx = w * 0.135
  const by = h * 0.305
  const bw = w * 0.73
  const bh = h * 0.38
  drawPptSelectionBox(ctx, bx, by, bw, bh, s, { stalk: true, radius: 9 })
  drawCornerFooter(ctx, w, h, s, '12', logo, true)
}

/**
 * SCENE 3 ('loop' -> Mid-Century Risograph / Bauhaus Kinetic Cycle):
 * Uses real wallet metrics (% winning exits, trade count, median hold) across 3 zoom-linked stages:
 *   1) 0.00..0.34: Warm Marigold paper (#f8c31a) + tumbling red blocks + framed pink mini-poster
 *   2) 0.34..0.68: Coral-pink paper (#f5b2a6) + 26-segment Cobalt Fan Gauge + Pantone fan + mint box
 *   3) 0.68..1.00: Mint green (#9ae0bb) Bauhaus interlocking gears + recursive Droste white screen!
 */
export function renderAct3BauhausLoop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  profile: WalletProfile,
  ins: ReturnType<typeof insights>,
  lang: Language,
  logo: HTMLImageElement,
): void {
  const tr = lang === 'tr'
  const s = Math.min(w / 1920, h / 1080)
  const totalTrades = profile.trades.length
  const winTrades = profile.trades.filter(trd => trd.exitPrice > trd.entryPrice).length
  const winPct = totalTrades > 0 ? Math.round((winTrades / totalTrades) * 100) : Math.round(ins.mix ?? 26)
  const holdStr = ins.behavior.value !== null ? `${Number(ins.behavior.value).toFixed(1)}d` : '—'

  ctx.save()

  if (t < 0.35) {
    // STAGE 1: Marigold Paper (#f8c31a) -> zooms cleanly into bottom-right Coral Poster!
    const zIn = smoothstep(0.27, 0.35, t)
    const zoom = 1 + zIn * 2.85
    const pivotX = w * 0.77
    const pivotY = h * 0.69

    ctx.save()
    ctx.translate(pivotX, pivotY)
    ctx.scale(zoom, zoom)
    ctx.translate(-pivotX, -pivotY)

    ctx.fillStyle = '#f8c31a'
    ctx.fillRect(-w, -h, w * 3, h * 3)

    // Subtle paper grain flecks
    ctx.fillStyle = 'rgba(180, 120, 10, 0.14)'
    for (let i = 0; i < 65; i++) {
      const fx = ((i * 397) % 1920) * s
      const fy = ((i * 613) % 1080) * s
      ctx.fillRect(fx, fy, (3 + (i % 4)) * s, (2 + (i % 3)) * s)
    }

    // Wavy black ink horizon along bottom
    ctx.fillStyle = '#111216'
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let x = 0; x <= w; x += 24) {
      const wy = h * 0.87 + Math.sin(x * 0.014 + t * 5.0) * 8 * s + Math.cos(x * 0.037) * 4 * s
      ctx.lineTo(x, wy)
    }
    ctx.lineTo(w, h)
    ctx.closePath()
    ctx.fill()

    // Giant amber & red woodblock rectangles resting on the black floor
    ctx.fillStyle = '#f29f15'
    ctx.fillRect(w * 0.17, h * 0.44, 520 * s, 470 * s)

    ctx.save()
    const tilt = -0.14 + Math.sin(t * 9.0) * 0.05
    ctx.translate(w * 0.16, h * 0.69)
    ctx.rotate(tilt)
    ctx.fillStyle = '#e83828'
    ctx.fillRect(-135 * s, -170 * s, 270 * s, 320 * s)
    ctx.strokeStyle = 'rgba(120, 15, 10, 0.28)'
    ctx.lineWidth = 3 * s
    for (let k = -130; k <= 120; k += 22) {
      ctx.beginPath()
      ctx.moveTo(-110 * s, k * s)
      ctx.lineTo(110 * s, (k + 6) * s)
      ctx.stroke()
    }
    ctx.restore()

    // Framed Stage-2 Coral Pink Mini-Poster in bottom-right!
    const px = w * 0.625
    const py = h * 0.56
    const pw = 510 * s
    const ph = 300 * s
    ctx.fillStyle = '#f5b2a6'
    ctx.fillRect(px, py, pw, ph)
    // Miniature radial fan preview inside mini poster
    ctx.strokeStyle = '#2638c7'
    ctx.lineWidth = 2.2 * s
    ctx.beginPath()
    ctx.arc(px + pw * 0.48, py + ph * 0.72, 108 * s, Math.PI * 1.15, Math.PI * 1.85)
    ctx.stroke()
    drawPptSelectionBox(ctx, px, py, pw, ph, s, { stalk: true, radius: 7.5 })

    // Headline
    ctx.fillStyle = '#121318'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.font = `600 ${Math.round(78 * s)}px ${DISPLAY_STACK}`
    ctx.fillText(
      tr ? `${totalTrades} işlemle kurulan döngü.` : 'The loop writes the trade.',
      115 * s,
      165 * s,
    )
    ctx.fillStyle = '#4a3605'
    ctx.font = `500 ${Math.round(28 * s)}px ${MONO_STACK}`
    ctx.fillText(
      tr ? `${totalTrades} eşleşen çıkış · ${holdStr} medyan tutuş` : `${totalTrades} matched exits · ${holdStr} median hold`,
      118 * s,
      215 * s,
    )

    ctx.restore()
    if (zIn > 0.35) {
      ctx.fillStyle = `rgba(245, 178, 166, ${smoothstep(0.35, 1.0, zIn)})`
      ctx.fillRect(0, 0, w, h)
    }
  } else if (t < 0.68) {
    // STAGE 2: Coral Pink Poster (#f5b2a6) with 26-Blade Cobalt Fan Gauge -> zooms into Mint Machine!
    const localU = clamp((t - 0.35) / 0.33)
    const fanOpen = smoothstep(0.05, 0.52, localU)
    const zIn = smoothstep(0.80, 1.0, localU)
    const zoom = 1 + zIn * 2.95
    const pivotX = w * 0.80
    const pivotY = h * 0.74

    ctx.save()
    ctx.translate(pivotX, pivotY)
    ctx.scale(zoom, zoom)
    ctx.translate(-pivotX, -pivotY)

    ctx.fillStyle = '#f5b2a6'
    ctx.fillRect(-w, -h, w * 3, h * 3)

    // Fanned Pantone swatches behind bottom-right machine
    const swatchColors = ['#e83828', '#ffffff', '#1492e6', '#f8c31a', '#ef4444']
    swatchColors.forEach((sc, idx) => {
      ctx.save()
      ctx.translate(w * 0.80, h * 0.82)
      ctx.rotate((-0.72 + idx * 0.22) * (0.4 + 0.6 * fanOpen))
      ctx.fillStyle = sc
      ctx.fillRect(-160 * s, -360 * s, 260 * s, 320 * s)
      ctx.restore()
    })

    // Left comparison vertical stem ("entry" vs "winPct%")
    ctx.strokeStyle = '#d9382e'
    ctx.lineWidth = 8 * s
    ctx.beginPath()
    ctx.moveTo(w * 0.14, h * 0.36)
    ctx.lineTo(w * 0.14, h * 0.80)
    ctx.stroke()
    ctx.fillStyle = '#2638c7'
    ctx.font = `700 ${Math.round(30 * s)}px ${DISPLAY_STACK}`
    ctx.textAlign = 'left'
    ctx.fillText(`${holdStr}`, w * 0.155, h * 0.42)
    ctx.fillStyle = '#6b2520'
    ctx.font = `500 ${Math.round(18 * s)}px ${MONO_STACK}`
    ctx.fillText(tr ? 'medyan tutuş' : 'median hold', w * 0.155, h * 0.455)

    // Center monumental Cobalt Radial Fan Gauge!
    const gCx = w * 0.46
    const gCy = h * 0.78
    const rad = 390 * s
    const blades = 26
    const openSpan = Math.PI * 0.78 * fanOpen
    ctx.strokeStyle = 'rgba(217, 56, 46, 0.55)'
    ctx.setLineDash([7 * s, 8 * s])
    ctx.lineWidth = 2.5 * s
    ctx.beginPath()
    ctx.arc(gCx, gCy, rad + 18 * s, Math.PI * 1.05, Math.PI * 1.95)
    ctx.stroke()
    ctx.setLineDash([])

    for (let b = 0; b < blades; b++) {
      const f = b / blades
      const a0 = -Math.PI * 0.5 - openSpan * 0.5 + f * openSpan
      const a1 = a0 + (openSpan / blades) * 0.88
      ctx.fillStyle = b % 2 === 0 ? '#2638c7' : '#3045d8'
      ctx.beginPath()
      ctx.moveTo(gCx, gCy)
      ctx.arc(gCx, gCy, rad, a0, a1)
      ctx.closePath()
      ctx.fill()
    }

    // Center eye node
    ctx.fillStyle = '#e83828'
    ctx.beginPath()
    ctx.arc(gCx, gCy, 34 * s, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(gCx, gCy, 12 * s, 0, Math.PI * 2)
    ctx.fill()

    // Giant White % Readout inside Fan
    if (fanOpen > 0.30) {
      ctx.save()
      ctx.globalAlpha = smoothstep(0.30, 0.70, fanOpen)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `800 ${Math.round(138 * s)}px ${DISPLAY_STACK}`
      ctx.fillText(`${winPct}%`, gCx, gCy - 210 * s)
      ctx.font = `500 ${Math.round(22 * s)}px ${MONO_STACK}`
      ctx.fillText(tr ? 'KAZANÇ ORANI' : 'PROFITABLE EXITS', gCx, gCy - 120 * s)
      ctx.restore()
    }

    // Nested Mint-Green Machine Box in Bottom-Right!
    const mx = w * 0.69
    const my = h * 0.645
    const mw = 415 * s
    const mh = 238 * s
    ctx.fillStyle = '#9ae0bb'
    ctx.fillRect(mx, my, mw, mh)
    ctx.strokeStyle = '#18181b'
    ctx.lineWidth = 4 * s
    ctx.strokeRect(mx, my, mw, mh)
    // Mini gear preview inside box
    ctx.fillStyle = '#2638c7'
    ctx.beginPath()
    ctx.arc(mx + mw * 0.30, my + mh * 0.52, 54 * s, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f8c31a'
    ctx.beginPath()
    ctx.arc(mx + mw * 0.30, my + mh * 0.52, 24 * s, 0, Math.PI * 2)
    ctx.fill()
    drawPptSelectionBox(ctx, mx - 8 * s, my - 8 * s, mw + 16 * s, mh + 16 * s, s, { stalk: true, radius: 7 })

    // Headline
    ctx.fillStyle = '#14151a'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.font = `600 ${Math.round(74 * s)}px ${DISPLAY_STACK}`
    ctx.fillText(
      tr ? `Çıkışların %${winPct}'ini belirledi.` : `And drove ${winPct}% of exits.`,
      115 * s,
      165 * s,
    )
    ctx.fillStyle = '#5c241e'
    ctx.font = `500 ${Math.round(26 * s)}px ${MONO_STACK}`
    ctx.fillText(
      tr ? `${winTrades} kârlı / ${totalTrades} eşleşen zincir üstü işlem` : `${winTrades} profitable of ${totalTrades} matched Solana trades`,
      118 * s,
      212 * s,
    )

    ctx.restore()
    if (zIn > 0.40) {
      ctx.fillStyle = `rgba(154, 224, 187, ${smoothstep(0.40, 1.0, zIn)})`
      ctx.fillRect(0, 0, w, h)
    }
  } else {
    // STAGE 3: Mint Green Bauhaus Kinetic Machine (#9ae0bb) + Recursive Droste White Screen!
    const localU = clamp((t - 0.68) / 0.32)
    const ang1 = localU * Math.PI * 3.2
    const ang2 = -ang1 * 2.0

    ctx.fillStyle = '#9ae0bb'
    ctx.fillRect(0, 0, w, h)

    const drawBauhausGear = (
      cx: number,
      cy: number,
      rOuter: number,
      rInner: number,
      teeth: number,
      rot: number,
      ringCol: string,
      coreCol: string,
      pins: number,
    ) => {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(rot)
      ctx.fillStyle = '#111216'
      ctx.beginPath()
      const step = (Math.PI * 2) / (teeth * 2)
      for (let i = 0; i < teeth * 2; i++) {
        const rr = i % 2 === 0 ? rOuter : rInner
        const a0 = i * step
        const a1 = (i + 0.72) * step
        if (i === 0) ctx.moveTo(Math.cos(a0) * rr, Math.sin(a0) * rr)
        else ctx.lineTo(Math.cos(a0) * rr, Math.sin(a0) * rr)
        ctx.lineTo(Math.cos(a1) * rr, Math.sin(a1) * rr)
      }
      ctx.closePath()
      ctx.fill()

      ctx.fillStyle = ringCol
      ctx.beginPath()
      ctx.arc(0, 0, rInner * 0.84, 0, Math.PI * 2)
      ctx.fill()

      ctx.fillStyle = coreCol
      ctx.beginPath()
      ctx.arc(0, 0, rInner * 0.52, 0, Math.PI * 2)
      ctx.fill()

      ctx.fillStyle = '#e83828'
      ctx.beginPath()
      ctx.arc(0, 0, rInner * 0.22, 0, Math.PI * 2)
      ctx.fill()

      for (let p = 0; p < pins; p++) {
        const pa = (p / pins) * Math.PI * 2
        ctx.fillStyle = '#f8c31a'
        ctx.beginPath()
        ctx.arc(Math.cos(pa) * rInner * 0.68, Math.sin(pa) * rInner * 0.68, 12 * s, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }

    // Track lines connecting gears to recursive monitor
    ctx.strokeStyle = '#111216'
    ctx.lineWidth = 7 * s
    ctx.beginPath()
    ctx.moveTo(w * 0.44, h * 0.56)
    ctx.lineTo(w * 0.56, h * 0.56)
    ctx.moveTo(w * 0.46, h * 0.72)
    ctx.lineTo(w * 0.96, h * 0.72)
    ctx.moveTo(w * 0.46, h * 0.88)
    ctx.lineTo(w * 0.96, h * 0.88)
    ctx.stroke()

    drawBauhausGear(w * 0.165, h * 0.68, 325 * s, 275 * s, 14, ang1, '#ffffff', '#2638c7', 7)
    drawBauhausGear(w * 0.405, h * 0.62, 162 * s, 130 * s, 10, ang2, '#e83828', '#f8c31a', 3)

    // Phase-circle conveyor balls
    for (let k = 0; k < 6; k++) {
      const bx = w * (0.58 + k * 0.068)
      const by = h * 0.80
      ctx.fillStyle = '#f8c31a'
      ctx.beginPath()
      ctx.arc(bx, by, 28 * s, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#111216'
      ctx.beginPath()
      ctx.arc(bx, by, 28 * s, ang1 + k * 0.6, ang1 + k * 0.6 + Math.PI)
      ctx.fill()
      ctx.strokeStyle = '#111216'
      ctx.lineWidth = 4 * s
      ctx.stroke()
    }

    // Recursive Droste Screen-in-Screen Box on right!
    const monX = w * 0.53
    const monY = h * 0.34
    const monW = 735 * s
    const monH = 345 * s
    const screenDive = smoothstep(0.74, 1.0, localU)

    ctx.fillStyle = '#1492e6'
    ctx.fillRect(monX, monY, monW, monH)
    ctx.strokeStyle = '#2638c7'
    ctx.lineWidth = 6 * s
    ctx.strokeRect(monX, monY, monW, monH)

    // v4 badge
    ctx.fillStyle = '#f8c31a'
    ctx.fillRect(monX + monW - 76 * s, monY + 18 * s, 56 * s, 36 * s)
    ctx.fillStyle = '#111216'
    ctx.font = `700 ${Math.round(22 * s)}px ${MONO_STACK}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('v4', monX + monW - 48 * s, monY + 36 * s)

    // Concentric vibrant Bauhaus monitor rings inside!
    const mCx = monX + monW * 0.56
    const mCy = monY + monH * 0.54
    const ringCols = ['#e83828', '#f8c31a', '#1492e6', '#2638c7', '#ffffff']
    for (let r = 0; r < 5; r++) {
      ctx.strokeStyle = ringCols[r]
      ctx.lineWidth = 10 * s
      ctx.beginPath()
      ctx.ellipse(mCx, mCy, (165 - r * 28) * s, (118 - r * 20) * s, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    // Glowing white inner portal that launches straight into Scene 4!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(mCx - 66 * s, mCy - 38 * s, 132 * s, 76 * s)

    // Headline
    ctx.fillStyle = '#111216'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.font = `600 ${Math.round(74 * s)}px ${DISPLAY_STACK}`
    ctx.fillText(
      tr ? 'Sonra bir sonraki hızla geliyor.' : 'So the next one comes',
      115 * s,
      165 * s,
    )

    if (screenDive > 0.01) {
      ctx.fillStyle = `rgba(255, 255, 255, ${screenDive * 0.92})`
      ctx.fillRect(0, 0, w, h)
    }
  }

  drawCornerFooter(ctx, w, h, s, '75,025', logo, t < 0.95)
  ctx.restore()
}

function densestUtcCalendar(profile: WalletProfile) {
  const cal = exitCalendar(profile)
  const latest = cal.latest
  const last = latest || Math.floor(Date.UTC(2026, 8, 14) / 1000)
  const cells = latest
    ? cal.cells
    : Array.from({ length: 35 }, (_, i) => ({
        at: last - (34 - i) * 86400,
        pnl: 0,
        rows: [] as WalletProfile['trades'],
      }))
  return { latest, last, cells }
}

/**
 * SCENE 6 ('calendar'): Tactile Wall-Mounted Physical Paper Calendar on Vermilion Studio Wall (#d6281f)!
 * Matches recording_5.mp4 00:26-00:29: 35 days start equal -> active trading days explode cleanly!
 */
export function renderAct6WarpingCalendar(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  profile: WalletProfile,
  _ins: ReturnType<typeof insights>,
  lang: Language,
  logo: HTMLImageElement,
): void {
  const tr = lang === 'tr'
  const s = Math.min(w / 1920, h / 1080)
  const morph = smoothstep(0.24, 0.78, t)
  const { latest, last, cells } = densestUtcCalendar(profile)

  ctx.save()

  // 1. Vivid Vermilion Studio Wall behind the hung paper calendar!
  const wallGrad = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.1, w * 0.5, h * 0.5, w * 0.85)
  wallGrad.addColorStop(0, '#de2c20')
  wallGrad.addColorStop(1, '#a61c14')
  ctx.fillStyle = wallGrad
  ctx.fillRect(0, 0, w, h)

  // Gentle camera zoom into the focal active cell right at end
  const zoomEnd = smoothstep(0.84, 1.0, t)
  const zoomScale = 1 + zoomEnd * 0.18
  ctx.translate(w * 0.5, h * 0.54)
  ctx.scale(zoomScale, zoomScale)
  ctx.translate(-w * 0.5, -h * 0.54)

  const sheetX = 90 * s
  const sheetY = 58 * s
  const sheetW = w - 180 * s
  const sheetH = h - 108 * s

  // Realistic multi-pass drop shadow behind paper sheet on red wall
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.52)'
  ctx.shadowBlur = 46 * s
  ctx.shadowOffsetY = 22 * s
  ctx.fillStyle = '#faf8f3'
  ctx.fillRect(sheetX, sheetY, sheetW, sheetH)
  ctx.restore()

  // Crisp paper header strip (`2026` + editorial headline)
  const yearStr = String(new Date(last * 1000).getUTCFullYear())
  ctx.fillStyle = '#111216'
  ctx.font = `400 ${Math.round(92 * s)}px ${DISPLAY_STACK}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(yearStr, sheetX + 42 * s, sheetY + 106 * s)

  const b1Alpha = 1 - smoothstep(0.20, 0.28, t)
  const b2Alpha = smoothstep(0.26, 0.36, t)
  ctx.font = `500 ${Math.round(44 * s)}px ${DISPLAY_STACK}`
  if (b1Alpha > 0.01) {
    ctx.save()
    ctx.globalAlpha = b1Alpha
    ctx.fillText(
      tr ? 'Takvimde her gün aynı boyutta görünür.' : 'Every day looks the same size.',
      sheetX + 310 * s,
      sheetY + 86 * s,
    )
    ctx.restore()
  }
  if (b2Alpha > 0.01) {
    ctx.save()
    ctx.globalAlpha = b2Alpha
    ctx.fillText(
      tr ? 'Şimdi her günü yaşananlara göre büyüt.' : 'Now size each day by what happened on-chain.',
      sheetX + 310 * s,
      sheetY + 86 * s,
    )
    ctx.restore()
  }

  const endDateStr = new Date(last * 1000).toLocaleDateString(tr ? 'tr-TR' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
  ctx.fillStyle = '#6b6760'
  ctx.font = `400 ${Math.round(21 * s)}px ${MONO_STACK}`
  const sub = latest
    ? tr
      ? `${endDateStr} itibarıyla 35 UTC günü · ${profile.trades.length} eşleşen çıkış zamanı büktü.`
      : `35 UTC days ending ${endDateStr} · ${profile.trades.length} matched exits warped time.`
    : tr
      ? 'Mevcut geçmişte eşleşen çıkış bulunamadı — boş günler olduğu gibi bırakıldı.'
      : 'No matched exits in the available history — empty days remain uniform.'
  ctx.fillText(sub, sheetX + 312 * s, sheetY + 122 * s)

  // Hairline horizontal rule below calendar header
  ctx.strokeStyle = '#18181b'
  ctx.lineWidth = Math.max(1.5, 2.5 * s)
  ctx.beginPath()
  ctx.moveTo(sheetX + 36 * s, sheetY + 144 * s)
  ctx.lineTo(sheetX + sheetW - 36 * s, sheetY + 144 * s)
  ctx.stroke()

  // Warping 7x5 physical calendar grid inside paper sheet
  const cols = 7
  const rows = 5
  const cellWeights = cells.map(c =>
    c.rows.length > 0 ? 1.8 + Math.min(9.5, Math.log1p(Math.abs(c.pnl)) * 1.18 + c.rows.length * 0.8) : 1,
  )

  const colW = new Array<number>(cols).fill(0)
  const rowH = new Array<number>(rows).fill(0)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wgt = 1 + (cellWeights[r * cols + c] - 1) * morph
      colW[c] += wgt
      rowH[r] += wgt
    }
  }
  const sumC = colW.reduce((a, b) => a + b, 0)
  const sumR = rowH.reduce((a, b) => a + b, 0)

  const gridX = sheetX + 36 * s
  const gridY = sheetY + 160 * s
  const gridW = sheetW - 72 * s
  const gridH = sheetH - 196 * s
  const gap = Math.max(1.5, 3.5 * s)

  let curY = gridY
  for (let r = 0; r < rows; r++) {
    const rh = (rowH[r] / sumR) * gridH
    let curX = gridX
    for (let c = 0; c < cols; c++) {
      const cw = (colW[c] / sumC) * gridW
      const idx = r * cols + c
      const cell = cells[idx]
      const hasExits = cell.rows.length > 0
      const active = morph > 0.06 && hasExits
      const isWin = cell.pnl >= 0

      const rx = curX + gap * 0.5
      const ry = curY + gap * 0.5
      const rw = Math.max(2, cw - gap)
      const rrh = Math.max(2, rh - gap)

      ctx.save()
      if (active) {
        const g = clamp(morph * 1.15)
        ctx.fillStyle = isWin
          ? `rgba(16, 185, 129, ${0.14 + 0.82 * g})`
          : `rgba(220, 38, 38, ${0.14 + 0.82 * g})`
        ctx.strokeStyle = isWin ? '#047857' : '#991b1b'
      } else {
        ctx.fillStyle = '#ffffff'
        ctx.strokeStyle = '#d6d3cd'
      }
      ctx.lineWidth = Math.max(1, 1.3 * s)
      ctx.fillRect(rx, ry, rw, rrh)
      ctx.strokeRect(rx, ry, rw, rrh)

      const dateLabel = new Date(cell.at * 1000).toLocaleDateString(tr ? 'tr-TR' : 'en-US', {
        day: '2-digit',
        month: 'short',
        timeZone: 'UTC',
      })
      if (rw > 38 * s && rrh > 26 * s) {
        ctx.fillStyle = active && morph > 0.42 ? 'rgba(255,255,255,0.92)' : c >= 5 ? '#dc2626' : '#57534e'
        ctx.font = `500 ${Math.round(clamp(Math.min(rw, rrh) * 0.14, 11 * s, 20 * s))}px ${MONO_STACK}`
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
        ctx.fillText(dateLabel, rx + 10 * s, ry + 23 * s)
      }

      if (active && morph > 0.24 && rw > 84 * s && rrh > 76 * s) {
        ctx.globalAlpha = smoothstep(0.24, 0.54, morph)
        ctx.fillStyle = morph > 0.42 ? '#ffffff' : '#111827'
        const topSym = cell.rows[0].symbol
        const extra = cell.rows.length > 1 ? ` +${cell.rows.length - 1}` : ''
        const symSize = clamp(Math.min(rw * 0.19, rrh * 0.25), 17 * s, 46 * s)
        ctx.font = `700 ${Math.round(symSize)}px ${DISPLAY_STACK}`
        ctx.fillText(`${topSym}${extra}`, rx + 13 * s, ry + rrh - symSize * 0.90)

        const subSize = clamp(symSize * 0.52, 13 * s, 25 * s)
        ctx.font = `600 ${Math.round(subSize)}px ${MONO_STACK}`
        ctx.fillText(`${cell.pnl >= 0 ? '+' : ''}${usd(cell.pnl)}`, rx + 13 * s, ry + rrh - 13 * s)
      }
      ctx.restore()
      curX += cw
    }
    curY += rh
  }

  // Subtle vertical center-spine paper fold shadow down the middle of the wall calendar
  const foldGrad = ctx.createLinearGradient(w * 0.5 - 18 * s, 0, w * 0.5 + 18 * s, 0)
  foldGrad.addColorStop(0, 'rgba(0,0,0,0)')
  foldGrad.addColorStop(0.5, 'rgba(0,0,0,0.09)')
  foldGrad.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = foldGrad
  ctx.fillRect(w * 0.5 - 18 * s, sheetY, 36 * s, sheetH)

  ctx.restore()
  drawCornerFooter(ctx, w, h, s, '10,610,209,857,723', logo, false)
}

/**
 * SCENE 8 ('selectall'): #2b5cff selection rectangle framing the Solar Star & Dyson Swarm.
 */
export function drawAct8SelectAllOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  s: number,
): void {
  if (t < 0.34) return
  const drag = smoothstep(0.34, 0.58, t)
  const x0 = w * 0.49
  const y0 = h * 0.13
  const targetW = w * 0.415
  const targetH = h * 0.74
  drawPptSelectionBox(ctx, x0, y0, Math.max(24 * s, targetW * drag), Math.max(24 * s, targetH * drag), s, {
    stalk: drag > 0.85,
    radius: 10,
  })
}

/**
 * SCENE 9 ('aim'): Origin #2b5cff box + clean desktop Edit -> Undo (disabled) menu!
 */
export function drawAct9NoUndoOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  lang: Language,
  s: number,
): void {
  const tr = lang === 'tr'

  drawPptSelectionBox(ctx, w * 0.085, h * 0.605, 86 * s, 42 * s, s, {
    stalk: true,
    radius: 5.5,
  })

  if (t < 0.46) return
  const pop = smoothstep(0.46, 0.55, t)

  const mw = 590 * s
  const mh = 504 * s
  const mx = (w - mw) * 0.5
  const my = h * 0.132

  ctx.save()
  ctx.globalAlpha = pop
  ctx.translate(mx + mw * 0.5, my + mh * 0.5)
  ctx.scale(0.95 + 0.05 * pop, 0.95 + 0.05 * pop)
  ctx.translate(-(mx + mw * 0.5), -(my + mh * 0.5))

  ctx.shadowColor = 'rgba(0, 0, 0, 0.70)'
  ctx.shadowBlur = 46 * s
  ctx.shadowOffsetY = 18 * s
  ctx.fillStyle = '#f4f4f5'
  ctx.fillRect(mx, my, mw, mh)
  ctx.shadowColor = 'transparent'

  const barH = 72 * s
  ctx.fillStyle = '#e4e4e7'
  ctx.fillRect(mx, my, mw, barH)
  ctx.fillStyle = '#d1d1d6'
  ctx.fillRect(mx + 14 * s, my + 8 * s, 148 * s, barH - 14 * s)

  ctx.fillStyle = '#18181b'
  ctx.font = `600 ${Math.round(35 * s)}px ${DISPLAY_STACK}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(tr ? 'Düzenle' : 'Edit', mx + 36 * s, my + barH * 0.5)

  ctx.strokeStyle = '#c4c4cc'
  ctx.lineWidth = Math.max(1, 1.5 * s)
  ctx.beginPath()
  ctx.moveTo(mx, my + barH)
  ctx.lineTo(mx + mw, my + barH)
  ctx.stroke()

  const rowH = 80 * s
  const r0Y = my + barH + 10 * s
  ctx.fillStyle = '#d1d1d6'
  ctx.fillRect(mx + 8 * s, r0Y, mw - 16 * s, rowH)

  const items: { label: string; disabled?: boolean; sepBefore?: boolean }[] = tr
    ? [
        { label: 'Geri Al', disabled: true },
        { label: 'Kes' },
        { label: 'Kopyala' },
        { label: 'Yapıştır' },
        { label: 'Tümünü Seç', sepBefore: true },
      ]
    : [
        { label: 'Undo', disabled: true },
        { label: 'Cut' },
        { label: 'Copy' },
        { label: 'Paste' },
        { label: 'Select All', sepBefore: true },
      ]

  let ry = r0Y
  for (const item of items) {
    if (item.sepBefore) {
      ctx.strokeStyle = '#d4d4d8'
      ctx.beginPath()
      ctx.moveTo(mx + 24 * s, ry + 6 * s)
      ctx.lineTo(mx + mw - 24 * s, ry + 6 * s)
      ctx.stroke()
      ry += 14 * s
    }
    ctx.fillStyle = item.disabled ? '#9ca3af' : '#111111'
    ctx.font = `500 ${Math.round(37 * s)}px ${DISPLAY_STACK}`
    ctx.fillText(item.label, mx + 42 * s, ry + rowH * 0.52)
    ry += rowH
  }

  ctx.strokeStyle = '#a1a1aa'
  ctx.lineWidth = Math.max(1, 1.5 * s)
  ctx.strokeRect(mx, my, mw, mh)
  ctx.restore()
}

/**
 * SCENE 10 ('futures'): Interactive PowerPoint #2b5cff vertical split divider & handles!
 */
export function drawAct10SplitEdge(
  ctx: CanvasRenderingContext2D,
  splitX: number,
  w: number,
  h: number,
  s: number,
  lang: Language,
): void {
  ctx.save()
  ctx.strokeStyle = PPT_BLUE
  ctx.lineWidth = Math.max(2, 3.2 * s)
  ctx.beginPath()
  ctx.moveTo(splitX, 0)
  ctx.lineTo(splitX, h)
  ctx.stroke()

  const r = 9 * s
  for (const py of [16 * s, h * 0.54, h - 16 * s]) {
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(splitX, py, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }

  if (splitX > 70 * s && splitX < w - 120 * s) {
    const label = lang === 'tr' ? '↔ Sürükle' : '↔ Drag'
    ctx.font = `600 ${Math.round(14 * s)}px ${MONO_STACK}`
    const pw = ctx.measureText(label).width + 22 * s
    const ph = 28 * s
    const px = splitX + 16 * s
    const py = h * 0.54 - ph * 0.5
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)'
    ctx.beginPath()
    ctx.roundRect(px, py, pw, ph, 14 * s)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, px + 11 * s, h * 0.54)
  }
  ctx.restore()
}

/**
 * SCENE 12 ('questions'):
 * Full-circle return onto dark obsidian studio (#0d0f13) revealing the white PowerPoint slide tilted 1.2°:
 * "Any questions?" sits above as "What will your next block be?" types out cleanly beneath it!
 */
export function renderAct12QuestionsSlide(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  profile: WalletProfile,
  ins: ReturnType<typeof insights>,
  lang: Language,
  hide: boolean,
  logo: HTMLImageElement,
): void {
  const tr = lang === 'tr'
  const s = Math.min(w / 1920, h / 1080)

  ctx.save()
  ctx.fillStyle = '#0d0f13'
  ctx.fillRect(0, 0, w, h)

  const selectAppear = smoothstep(0.32, 0.44, t)
  const tiltDeg = smoothstep(0.46, 0.88, t) * 1.2 // Dramatic 1.2° callback tilt on charcoal ground!

  const cardW = mixNum(w, w * 0.90, selectAppear)
  const cardH = mixNum(h, h * 0.84, selectAppear)
  const cardX = (w - cardW) * 0.5
  const cardY = (h - cardH) * 0.5

  ctx.save()
  ctx.translate(w * 0.5, h * 0.5)
  ctx.rotate((tiltDeg * Math.PI) / 180)
  ctx.translate(-w * 0.5, -h * 0.5)

  ctx.shadowColor = `rgba(0, 0, 0, ${0.55 * selectAppear})`
  ctx.shadowBlur = 48 * s
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(cardX, cardY, cardW, cardH)
  ctx.shadowColor = 'transparent'

  const barH = 22 * s
  ctx.fillStyle = '#8faadc'
  ctx.fillRect(cardX, cardY + cardH - barH - 4 * s, cardW, 3 * s)
  ctx.fillStyle = '#3b6ea5'
  ctx.fillRect(cardX, cardY + cardH - barH, cardW, barH)

  const qMain = tr ? 'Sorusu olan?' : 'Any questions?'
  const qSub = tr ? 'Sıradaki bloğun ne olacak?' : 'What will your next block be?'
  const typedSub = typeSlice(qSub, 0.24, 0.58, t)

  ctx.fillStyle = '#0f172a'
  ctx.font = `400 ${Math.round(86 * s)}px ${DISPLAY_STACK}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(qMain, w * 0.5, h * (typedSub.length ? 0.39 : 0.46))

  if (typedSub.length > 0) {
    ctx.fillStyle = '#111827'
    ctx.font = `400 ${Math.round(54 * s)}px ${DISPLAY_STACK}`
    ctx.fillText(typedSub, w * 0.5, h * 0.50)

    const sw = ctx.measureText(typedSub).width
    if (t < 0.62 || Math.floor(t * 10) % 2 === 0) {
      ctx.fillStyle = PPT_BLUE
      ctx.fillRect(w * 0.5 + sw * 0.5 + 8 * s, h * 0.50 - 28 * s, Math.max(2, 3 * s), 56 * s)
    }
  }

  if (t > 0.58) {
    ctx.save()
    ctx.globalAlpha = smoothstep(0.58, 0.72, t)
    const arch = tr ? ins.nameTR : ins.type
    const addrLabel = profile.sample
      ? tr
        ? 'ÖRNEK CÜZDAN'
        : 'SAMPLE WALLET'
      : hide
        ? 'SOLANA'
        : shortAddr(profile.address)
    const stats = [
      addrLabel,
      arch.toUpperCase(),
      ins.ageDays !== null ? `${ins.ageDays}D` : null,
      ins.bestMultiple !== null ? `${ins.bestMultiple.toFixed(1)}× PEAK` : null,
      ins.paths.value !== null
        ? `${Number(ins.paths.value) >= 0 ? '+' : ''}${usd(Number(ins.paths.value))} VS SOL`
        : null,
    ]
      .filter(Boolean)
      .join('  ·  ')

    ctx.fillStyle = '#64748b'
    ctx.font = `500 ${Math.round(20 * s)}px ${MONO_STACK}`
    ctx.fillText(stats, w * 0.5, h * 0.61)
    ctx.restore()
  }

  ctx.fillStyle = '#737373'
  ctx.font = `500 ${Math.round(20 * s)}px ${MONO_STACK}`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('1', cardX + cardW - 36 * s, cardY + cardH - barH - 16 * s)

  ctx.textAlign = 'left'
  ctx.fillStyle = '#737373'
  ctx.font = `400 ${Math.round(16 * s)}px ${MONO_STACK}`
  const cgX = cardX + 36 * s
  const cgY = cardY + cardH - barH - 16 * s
  if (logo.complete && logo.naturalWidth) {
    ctx.drawImage(logo, cgX, cgY - 15 * s, 18 * s, 18 * s)
    ctx.fillText('Data by CoinGecko API', cgX + 24 * s, cgY)
  } else {
    ctx.fillText('Data by CoinGecko API', cgX, cgY)
  }

  if (selectAppear > 0.02) {
    drawPptSelectionBox(ctx, cardX, cardY, cardW, cardH, s, {
      stalk: true,
      radius: 9,
      alpha: selectAppear,
    })
  }

  ctx.restore()
  ctx.restore()
}

/**
 * Editorial negative-space typography for 3D scenes (1, 2, 4, 5, 7, 8, 9, 10, 11).
 */
export function drawSceneEditorialText(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scene: number,
  t: number,
  profile: WalletProfile,
  ins: ReturnType<typeof insights>,
  lang: Language,
  logo: HTMLImageElement,
): void {
  const tr = lang === 'tr'
  const s = Math.min(w / 1920, h / 1080)
  const beat2 = t >= 0.46
  const entryFade = smoothstep(0.11, 0.21, t)
  const exitFade = 1 - smoothstep(0.78, 0.87, t)
  const singleBeatScene = scene === 5 || scene === 9 || scene === 11
  const midDip = singleBeatScene ? 1 : 1 - Math.exp(-Math.pow((t - 0.455) / 0.026, 2))
  const alpha = entryFade * exitFade * midDip
  if (alpha <= 0.005) return

  ctx.save()
  ctx.globalAlpha = alpha
  ctx.textBaseline = 'alphabetic'

  const easeOutQuint = (x: number) => {
    const u = clamp(x)
    return 1 - Math.pow(1 - u, 5)
  }

  const beatStart = beat2 && !singleBeatScene ? 0.46 : 0.11
  const elapsedInBeat = Math.max(0, t - beatStart)

  const drawMultiLine = (
    lines: string[],
    x: number,
    y: number,
    size: number,
    lineHeight: number,
    color: string,
    weight = 500,
    align: CanvasTextAlign = 'left',
    shadow = true,
    maxWCap?: number,
  ) => {
    ctx.save()
    ctx.textAlign = align
    ctx.fillStyle = color

    const safeMargin = Math.max(34, w * 0.055)
    let availW = align === 'center' ? w - safeMargin * 2 : Math.max(220, w - x - safeMargin)
    if (maxWCap !== undefined) availW = Math.min(availW, maxWCap)
    let fitSize = size
    let fitLh = lineHeight
    ctx.font = `${weight} ${Math.round(fitSize)}px ${DISPLAY_STACK}`
    let maxMeasured = 0
    for (const ln of lines) maxMeasured = Math.max(maxMeasured, ctx.measureText(ln).width)
    if (maxMeasured > availW && maxMeasured > 1) {
      const ratio = availW / maxMeasured
      fitSize *= ratio
      fitLh *= ratio
      ctx.font = `${weight} ${Math.round(fitSize)}px ${DISPLAY_STACK}`
    }

    if ('letterSpacing' in ctx && fitSize > 42 * s) {
      ;(ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${(-0.026 * fitSize).toFixed(1)}px`
    }

    lines.forEach((ln, idx) => {
      const lineProg = easeOutQuint((elapsedInBeat - idx * 0.042) / 0.19)
      if (lineProg <= 0.005) return

      const baseY = y + idx * fitLh
      const slideOffset = (1 - lineProg) * fitSize * 0.62

      ctx.save()
      if (lineProg < 0.985) {
        ctx.beginPath()
        ctx.rect(0, baseY - fitSize * 1.25, w, fitSize * 1.78)
        ctx.clip()
      }

      ctx.globalAlpha = alpha * clamp(lineProg * 1.25)
      if (shadow) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.56)'
        ctx.shadowBlur = 24 * s
        ctx.shadowOffsetY = 3 * s
      }
      ctx.fillText(ln, x, baseY + slideOffset)
      ctx.restore()
    })
    ctx.restore()
  }

  switch (scene) {
    case 1: {
      // SCENE 1 ('tower'): Mirror Salt Flat + Orbital Chart Monolith
      const peakStr = ins.bestMultiple
        ? `${ins.bestMultiple.toFixed(1)}× ${ins.best?.symbol ?? ''}.`
        : tr
          ? 'Yörüngeye Çıkış.'
          : 'Into Orbit.'
      const lines = beat2
        ? tr
          ? [peakStr, 'Tek bir mum', 'atmosferi deldi.']
          : [peakStr, 'When one candle', 'left the atmosphere.']
        : tr
          ? ['Gerçek grafik', 'slayttan taştı.']
          : ['It left the slide', 'on the first breakout.']
      drawMultiLine(lines, 92 * s, beat2 ? 225 * s : 210 * s, 70 * s, 84 * s, '#ffffff', 500, 'left', true, w * 0.34)
      drawMultiLine(
        [
          tr ? 'Doğrusal olan her şey en dipte ezildi.' : 'Everything linear stayed crushed at the bottom.',
        ],
        94 * s,
        beat2 ? 495 * s : 395 * s,
        24 * s,
        34 * s,
        'rgba(255,255,255,0.90)',
        400,
        'left',
        true,
        w * 0.33,
      )
      drawCornerFooter(ctx, w, h, s, '89', logo, false)
      break
    }

    case 2: {
      // SCENE 2 ('boat'): Origami Boat & Cognitive Anchor
      const lossTxt = ins.loss !== null ? usd(ins.loss) : tr ? 'Ölü tokenlar' : 'Distressed bags'
      const lines =
        t < 0.58
          ? beat2
            ? tr
              ? ['İşte bu bilişsel çıpadır.', `${lossTxt} dibe çekti.`]
              : ['That is a cognitive anchor.', `${lossTxt} pulled below.`]
            : tr
              ? ['Sezgin düşenlerin', 'döneceğini sanır.']
              : ['Your gut expects', 'tomorrow to look like today.']
          : [tr ? 'Zinciri kır. Bırak gitsin.' : 'Let go.']
      drawMultiLine(lines, 96 * s, t < 0.38 ? 195 * s : 560 * s, 68 * s, 82 * s, '#ffffff', 500, 'left', true, w * 0.38)
      drawCornerFooter(ctx, w, h, s, '610', logo, false)
      break
    }

    case 4: {
      // SCENE 4 ('swarm'): One Signature -> Mirror Obsidian Sea of Screens + Giant Block Counter!
      const txTotal = profile.txCount !== null ? `${profile.txCount}${profile.txCapped ? '+' : ''}` : '—'
      const lines =
        t < 0.28
          ? [tr ? 'Bir.' : 'One.']
          : beat2
            ? tr
              ? [`${txTotal} imza.`, 'Işık hızında mutabakat.']
              : [`${txTotal} signatures.`, 'Fifty times human speed.']
            : [tr ? 'Sonra binlercesi birden.' : 'Then thousands at once.']
      drawMultiLine(lines, 108 * s, 195 * s, 72 * s, 86 * s, '#ffffff', 500)
      drawMultiLine([ins.age[lang]], 110 * s, 385 * s, 24 * s, 34 * s, 'rgba(226,232,240,0.84)', 400)

      // Giant real-time tabular block counter in lower-left (matching part1.jpg row 4!)
      if (t > 0.48) {
        const cFade = smoothstep(0.48, 0.58, t)
        const secVal = (1.2 + Math.pow(clamp((t - 0.48) / 0.44), 1.45) * 34.8).toFixed(1)
        ctx.save()
        ctx.globalAlpha = alpha * cFade
        ctx.textAlign = 'left'
        ctx.fillStyle = 'rgba(226, 232, 240, 0.72)'
        ctx.font = `400 ${Math.round(20 * s)}px ${MONO_STACK}`
        ctx.fillText(
          tr ? 'Bu sahne açıldığından beri kesinleşen blok yılı' : 'Since this slide opened, Solana blocks verified',
          108 * s,
          h - 178 * s,
        )
        ctx.fillStyle = '#ffffff'
        ctx.font = `400 ${Math.round(108 * s)}px ${DISPLAY_STACK}`
        ctx.fillText(secVal, 106 * s, h - 78 * s)
        const numW = ctx.measureText(secVal).width
        ctx.font = `400 ${Math.round(34 * s)}px ${DISPLAY_STACK}`
        ctx.fillStyle = 'rgba(255,255,255,0.84)'
        ctx.fillText(tr ? ' blok-yılı.' : ' block-years.', 118 * s + numW, h - 82 * s)
        ctx.restore()
      }
      drawCornerFooter(ctx, w, h, s, '39,088,169', logo, false)
      break
    }

    case 5: {
      // SCENE 5 ('dominoes'): Thirty Steps across Desk -> Room -> City -> Skyscraper Monolith!
      const bigNum =
        t < 0.24
          ? '1'
          : t < 0.48
            ? '10'
            : t < 0.72
              ? '20'
              : ins.bestMultiple !== null
                ? `${ins.bestMultiple.toFixed(1)}×`
                : '30'
      const scaleSub =
        t < 0.24
          ? '1 cm'
          : t < 0.48
            ? '38 cm'
            : t < 0.72
              ? '22 m'
              : `${ins.best?.symbol ?? 'Peak'} · 1.3 km`

      drawMultiLine([bigNum], 112 * s, 235 * s, 148 * s, 155 * s, '#1f1a17', 400, 'left', false)
      drawMultiLine([scaleSub], 118 * s, 305 * s, 46 * s, 56 * s, '#2b241d', 500, 'left', false)
      if (t > 0.22) {
        drawMultiLine(
          [tr ? 'Otuz adım.' : 'Thirty steps.'],
          114 * s,
          120 * s,
          56 * s,
          64 * s,
          '#1f1a17',
          500,
          'left',
          false,
        )
      }
      drawCornerFooter(ctx, w, h, s, '7,778,742,049', logo, true)
      break
    }

    case 7: {
      // SCENE 7 ('lamp'): Single Lantern -> 1,000 Lanterns -> Golden Valley Dawn
      const lines = beat2
        ? tr
          ? ['Sabır,', 'tüm ufku görür.']
          : ['Patience sees', 'the whole horizon.']
        : tr
          ? ['İnanç, karanlıkta', 'ne kadar uzağı gördüğündür.']
          : ['Conviction is how far', 'you can see.']
      drawMultiLine(lines, 112 * s, 210 * s, 72 * s, 86 * s, '#ffffff', 500)
      drawMultiLine([ins.behavior[lang]], 114 * s, 395 * s, 24 * s, 34 * s, 'rgba(253, 230, 138, 0.88)', 400)
      drawCornerFooter(ctx, w, h, s, '8.9 × 10^40', logo, false)
      break
    }

    case 8: {
      // SCENE 8 ('selectall'): Solar Star & Dyson Collector Bands
      const longTailPct = ins.mix !== null ? `${Math.round(100 - ins.mix)}%` : `${ins.holdings.length}`
      const lines =
        t < 0.40
          ? tr
            ? [`Değerin %${ins.mix !== null ? Math.round(100 - ins.mix) : 68}'i`, 'uzak yörüngede.']
            : [`${longTailPct} chased the`, 'outer token swarm.']
          : [tr ? 'Tümünü seç.' : 'Select all.']
      drawMultiLine(lines, 96 * s, t < 0.40 ? 200 * s : 490 * s, t < 0.40 ? 68 * s : 96 * s, 84 * s, '#ffffff', 500, 'left', true, w * 0.36)
      drawCornerFooter(ctx, w, h, s, '∞', logo, false)
      break
    }

    case 9: {
      // SCENE 9 ('aim'): 1° Diverging Laser Beams & No Undo
      if (t < 0.46) {
        drawMultiLine(
          tr ? ['Sadece bir derece sapma.', ins.timing.tr] : ['Miss by one degree.', ins.timing.en],
          112 * s,
          215 * s,
          68 * s,
          82 * s,
          '#ffffff',
          500,
        )
      } else {
        drawMultiLine(
          [tr ? 'Ve geri al tuşu yoktur.' : 'And there is no undo.'],
          w * 0.5,
          842 * s,
          80 * s,
          92 * s,
          '#ffffff',
          500,
          'center',
        )
        drawMultiLine([ins.timing[lang]], w * 0.5, 908 * s, 24 * s, 34 * s, 'rgba(226,232,240,0.82)', 400, 'center')
      }
      drawCornerFooter(ctx, w, h, s, '∞', logo, false)
      break
    }

    case 10: {
      // SCENE 10 ('futures'): Same Bay, Two Futures
      const lines =
        t < 0.40
          ? tr
            ? ['Aynı sermaye.', 'Farklı rota.']
            : ['Same bay.', 'Same power.']
          : tr
            ? ['Sonuç,', 'henüz yazılmadı.']
            : ['It is not', 'decided yet.']
      drawMultiLine(lines, 114 * s, 165 * s, 80 * s, 94 * s, '#ffffff', 500)
      if (t < 0.40) {
        drawMultiLine([ins.paths[lang]], 116 * s, 355 * s, 25 * s, 35 * s, 'rgba(255,255,255,0.9)', 400)
      }
      drawCornerFooter(ctx, w, h, s, '∞', logo, false)
      break
    }

    case 11: {
      // SCENE 11 ('pile'): Sky-Scraping Exponential Wall ("You are here.")
      const arch = tr ? ins.nameTR : ins.type
      drawMultiLine([tr ? 'Buradasın.' : 'You are here.', arch], 114 * s, 200 * s, 78 * s, 90 * s, '#1f2937', 500, 'left', false)
      drawMultiLine(
        [tr ? 'Burası hâlâ düz kısım.' : 'This is still the flat part.', ins.identity[lang]],
        116 * s,
        385 * s,
        24 * s,
        34 * s,
        '#374151',
        500,
        'left',
        false,
        w * 0.34,
      )
      drawCornerFooter(ctx, w, h, s, '1', logo, true)
      break
    }
  }

  ctx.restore()
}
