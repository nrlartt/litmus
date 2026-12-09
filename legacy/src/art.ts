/** All quantities are USD unless the field name supplies a different unit. */
export interface ArtModel {
  address: string
  holdings: { symbol: string; value: number | null; blue: boolean; status: string }[]
  ageDays: number | null
  bestMultiple: number | null
  loss: number | null
  distressed?: {status:string}[]
  actual: number | null
  benchmark: number | null
  archetype: string
}

type Context = CanvasRenderingContext2D
type Vec = [number, number, number]
type Surface = HTMLCanvasElement | OffscreenCanvas
type Orb = { x: number; y: number; r: number; blue: boolean }

const TAU = Math.PI * 2
const INK = '#101013'
const CORAL = '#ff704e'
const PEARL = '#e4ded2'
const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n))
const known = (n: number | null): n is number => n !== null && Number.isFinite(n)
const circle = (ctx: Context, x: number, y: number, r: number) => {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
}

function hash(text: string) {
  let value = 2166136261
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619)
  return value >>> 0
}

function fraction(seed: number, index: number) {
  let h = Math.imul(seed ^ index, 0x45d9f3b)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function glow(ctx: Context, x: number, y: number, radius: number, rgb: string, alpha: number) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')')
  gradient.addColorStop(0.38, 'rgba(' + rgb + ',' + alpha * 0.36 + ')')
  gradient.addColorStop(1, 'rgba(' + rgb + ',0)')
  ctx.fillStyle = gradient
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

function dashedReference(ctx: Context, x: number, y: number, r: number) {
  ctx.save()
  ctx.strokeStyle = 'rgba(218,204,188,0.22)'
  ctx.lineWidth = 0.002
  ctx.setLineDash([0.007, 0.019])
  circle(ctx, x, y, r)
  ctx.stroke()
  ctx.restore()
}

function drawBirth(ctx: Context, model: ArtModel, t: number) {
  if (!known(model.ageDays)) return
  const years = Math.max(0, model.ageDays / 365.2425)
  const turns = Math.min(years, 12)
  const radius = 0.13 + 0.49 * (1 - Math.exp(-years / 3))
  const end = t * TAU * turns
  ctx.strokeStyle = 'rgba(255,137,97,0.6)'
  ctx.lineWidth = 0.003
  ctx.beginPath()
  const steps = Math.max(1, Math.ceil(turns * 96))
  let x = 0, y = 0
  for (let i = 0; i <= steps; i++) {
    const v = i / steps
    x = Math.cos(v * end - Math.PI / 2) * radius * v * t
    y = Math.sin(v * end - Math.PI / 2) * radius * v * t
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  glow(ctx, x, y, 0.37, '255,88,48', 0.62)
  ctx.fillStyle = '#fff1cc'
  circle(ctx, x, y, 0.014)
  ctx.fill()
}

const packed = new WeakMap<ArtModel, Orb[]>()
function portfolioLayout(model: ArtModel) {
  const cached = packed.get(model)
  if (cached) return cached
  const rows = model.holdings.filter(h => known(h.value) && h.value > 0)
    .sort((a, b) => b.value! - a.value!)
  const total = rows.reduce((sum, row) => sum + row.value!, 0)
  const orbs: Orb[] = []
  const phase = fraction(hash(model.address), 11) * TAU
  for (const [index, row] of rows.entries()) {
    const r = Math.sqrt(row.value! / total)
    const angle = phase + index * 2.3999632297
    const dx = Math.cos(angle), dy = Math.sin(angle)
    // Position each orb just beyond the last intersected circle along its ray.
    let distance = 0
    for (const orb of orbs) {
      const along = dx * orb.x + dy * orb.y
      const across = dx * orb.y - dy * orb.x
      const range = (r + orb.r + 0.018) ** 2 - across ** 2
      if (range >= 0) distance = Math.max(distance, along + Math.sqrt(range))
    }
    orbs.push({ x: dx * distance, y: dy * distance, r, blue: row.blue })
  }
  if (orbs.length) {
    const left = Math.min(...orbs.map(o => o.x - o.r))
    const right = Math.max(...orbs.map(o => o.x + o.r))
    const top = Math.min(...orbs.map(o => o.y - o.r))
    const bottom = Math.max(...orbs.map(o => o.y + o.r))
    const scale = 1.55 / Math.max(right - left, bottom - top)
    for (const orb of orbs) {
      orb.x = (orb.x - (left + right) / 2) * scale
      orb.y = (orb.y - (top + bottom) / 2) * scale
      orb.r *= scale
    }
  }
  packed.set(model, orbs)
  return orbs
}

function drawPortfolio(ctx: Context, model: ArtModel, t: number) {
  ctx.rotate(Math.sin(t * Math.PI - Math.PI / 2) * 0.045)
  for (const { x, y, r, blue } of portfolioLayout(model)) {
    const light = ctx.createRadialGradient(x - r * 0.42, y - r * 0.48, 0, x + r * 0.05, y + r * 0.12, r * 1.2)
    light.addColorStop(0, blue ? '#f6eede' : '#ffd2af')
    light.addColorStop(0.35, blue ? '#b7afa2' : '#ff8459')
    light.addColorStop(0.77, blue ? '#595552' : '#9c382b')
    light.addColorStop(1, blue ? '#242427' : '#371b1d')
    ctx.fillStyle = light
    circle(ctx, x, y, r)
    ctx.fill()
    // Category also has a shape cue: two arcs are engraved on each blue-chip orb.
    if (blue && r > 0.025) {
      ctx.strokeStyle = 'rgba(255,249,236,0.44)'
      ctx.lineWidth = r * 0.015
      for (const f of [0.87, 0.93]) {
        ctx.beginPath()
        ctx.arc(x, y, r * f, Math.PI * 1.04, Math.PI * 1.76)
        ctx.stroke()
      }
    }
  }
}

function drawBest(ctx: Context, model: ArtModel, t: number) {
  const m = model.bestMultiple
  if (!known(m) || m <= 0) return
  const seed = hash(model.address)
  const measure = Math.log2(1 + m)
  const size = 0.21 + 0.5 * (1 - Math.exp(-measure / 2.5))
  const reveal = 0.78 + 0.22 * Math.sin(t * Math.PI / 2)
  glow(ctx, 0, 0, size * 1.5, '255,85,47', 0.42)
  const rays = Math.min(360, 36 + Math.round(32 * measure))
  ctx.rotate(fraction(seed, 103) * TAU + 0.035 * t)
  for (let i = 0; i < rays; i++) {
    const angle = i * TAU / rays
    const weight = fraction(seed, i + 209)
    const len = size * (0.27 + weight ** 1.7 * 0.83) * reveal
    const accent = i % 5 === 0
    ctx.strokeStyle = accent ? 'rgba(255,226,185,0.88)' : 'rgba(255,107,73,' + (0.23 + weight * 0.6) + ')'
    ctx.lineWidth = accent ? 0.0045 : 0.0024
    ctx.beginPath()
    ctx.moveTo(Math.cos(angle) * 0.018, Math.sin(angle) * 0.018)
    ctx.lineTo(Math.cos(angle) * len, Math.sin(angle) * len)
    ctx.stroke()
  }
  ctx.fillStyle = '#fff3cd'
  circle(ctx, 0, 0, 0.029)
  ctx.fill()
  dashedReference(ctx, 0, 0, size * reveal)
}

function drawGraveyard(ctx: Context, model: ArtModel, t: number) {
  const affected = (model.distressed ?? model.holdings).filter(h => h.status === 'dead' || h.status === 'thin')
  const loss = known(model.loss) ? Math.abs(model.loss) : 0
  const fall = 0.1 + 0.65 * (1 - Math.exp(-Math.log1p(loss) / 6))
  const count = affected.length
  const columns = Math.ceil(Math.sqrt(count * 1.8))
  const rows = Math.ceil(count / columns)
  const seed = hash(model.address)
  affected.forEach((token, i) => {
    const x = ((i % columns) - (columns - 1) / 2) * (1.48 / columns)
    const origin = rows === 1 ? -0.32 : -0.66 + Math.floor(i / columns) / (rows - 1) * 0.66
    const y = origin + t * fall * (0.7 + 0.3 * fraction(seed, i))
    const r = Math.min(0.086, 0.41 / columns)
    const dead = token.status === 'dead'
    ctx.strokeStyle = dead ? 'rgba(255,112,78,.32)' : 'rgba(229,218,201,.30)'
    ctx.lineWidth = 0.0025
    ctx.beginPath()
    ctx.moveTo(x, origin - 0.09)
    ctx.lineTo(x, y)
    ctx.stroke()
    glow(ctx, x, y, r * 3, dead ? '255,86,48' : '195,179,156', 0.23)
    circle(ctx, x, y, r)
    ctx.fillStyle = dead ? '#78372f' : '#7c756c'
    ctx.fill()
    ctx.strokeStyle = dead ? CORAL : PEARL
    ctx.stroke()
    if (dead) {
      ctx.beginPath()
      ctx.moveTo(x - r * 0.8, y + r * 0.8)
      ctx.lineTo(x + r * 0.8, y - r * 0.8)
      ctx.stroke()
    }
  })
}

function drawPaths(ctx: Context, model: ArtModel, t: number) {
  if (!known(model.actual) || !known(model.benchmark)) return
  const min = Math.min(0, model.actual, model.benchmark)
  const max = Math.max(0, model.actual, model.benchmark)
  const range = max - min || 1
  const start = -0.67 - 1.34 * min / range
  // The two paths compare terminal valuations. Intermediate pixels
  // animate the endpoint marks and do not represent historical observations.
  for (const [i, n] of [model.benchmark, model.actual].entries()) {
    const y = i === 0 ? -0.18 : 0.18
    const end = 1.34 * n / range
    ctx.strokeStyle = i === 0 ? PEARL : CORAL
    ctx.fillStyle = ctx.strokeStyle
    ctx.lineWidth = i === 0 ? 0.0045 : 0.008
    if (i === 0) ctx.setLineDash([0.02, 0.013])
    ctx.beginPath()
    ctx.moveTo(start, 0)
    ctx.lineTo(start + end * t, y * t)
    ctx.stroke()
    ctx.setLineDash([])
    glow(ctx, start + end * t, y * t, 0.14, i === 0 ? '238,228,202' : '255,103,70', 0.42)
    ctx.fillStyle = i === 0 ? PEARL : CORAL
    circle(ctx, start + end * t, y * t, 0.018)
    ctx.fill()
  }
}

function normalized([x, y, z]: Vec): Vec {
  const length = Math.hypot(x, y, z) || 1
  return [x / length, y / length, z / length]
}
function cross(a: Vec, b: Vec): Vec {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

/** One cached, transparent sculpture per model. Playback changes only the camera. */
const sculptures = new WeakMap<ArtModel, { size: number; image: Surface }>()
function sculpture(model: ArtModel, size: number) {
  const cached = sculptures.get(model)
  if (cached && cached.size === size) return cached.image
  const image: Surface = typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(size, size) : document.createElement('canvas')
  image.width = image.height = size
  const ctx = image.getContext('2d') as Context | null
  if (!ctx) return null
  const seed = hash(model.address)
  const identity = hash(model.archetype)
  const values = model.holdings.filter(h => known(h.value) && h.value > 0)
  const total = values.reduce((s, h) => s + h.value!, 0)
  const blue = total > 0 ? values.reduce((s, h) => s + (h.blue ? h.value! : 0), 0) / total : 0
  const phase = fraction(seed, 9) * TAU
  const tilt = 0.33 + 0.44 * fraction(seed, 27)
  const yaw = -0.63 + 1.26 * fraction(seed, 18)
  const twist = 1.2 + 0.9 * fraction(identity, 31)
  const lobes = (identity % 3 === 0) ? 5 : 3
  const sx = Math.sin(tilt), cx = Math.cos(tilt), sy = Math.sin(yaw), cy = Math.cos(yaw)
  const center = (u: number): Vec => {
    const r = 0.49 + (0.18 + 0.05 * fraction(seed, 22)) * Math.cos(lobes * u + phase)
    return [r * Math.cos(2 * u), r * Math.sin(2 * u), 0.26 * Math.sin(lobes * u + phase)]
  }
  const ribs = 252 + Math.min(model.holdings.length, 60)
  const sides = 52
  const points: Vec[][] = []
  const breadth = 0.125 + 0.049 * blue
  for (let i = 0; i < ribs; i++) {
    const u = i * TAU / ribs
    const c = center(u), before = center(u - 0.001), after = center(u + 0.001)
    const tangent = normalized([after[0] - before[0], after[1] - before[1], after[2] - before[2]])
    const n = normalized(cross(tangent, [0, 0, 1]))
    const b = normalized(cross(tangent, n))
    const roll = twist * Math.sin(u * 3 + phase)
    const ring: Vec[] = []
    for (let j = 0; j < sides; j++) {
      const v = TAU * j / sides
      const wide = breadth * Math.cos(v), slim = 0.043 * Math.sin(v)
      const dn = wide * Math.cos(roll) - slim * Math.sin(roll)
      const db = wide * Math.sin(roll) + slim * Math.cos(roll)
      const x = c[0] + n[0] * dn + b[0] * db
      const y = c[1] + n[1] * dn + b[1] * db
      const z = c[2] + n[2] * dn + b[2] * db
      const px = cy * x + sy * z, pz = -sy * x + cy * z
      ring.push([px, y * cx - pz * sx, y * sx + pz * cx])
    }
    points.push(ring)
  }
  const faces: { a: Vec; b: Vec; c: Vec; d: Vec; z: number; tone: number; rib: number; track: number }[] = []
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity
  for (let i = 0; i < ribs; i++) {
    const next = points[(i + 1) % ribs]
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides
      const a = points[i][j], b = next[j], c = next[k], d = points[i][k]
      xMin = Math.min(xMin, a[0]); xMax = Math.max(xMax, a[0])
      yMin = Math.min(yMin, a[1]); yMax = Math.max(yMax, a[1])
      const u: Vec = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const v: Vec = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
      const normal = normalized(cross(v, u))
      if (normal[2] <= 0) continue
      const lambert = Math.max(0, -0.56 * normal[0] - 0.65 * normal[1] + 0.51 * normal[2])
      const highlight = Math.max(0, -0.25 * normal[0] - 0.47 * normal[1] + 0.846 * normal[2]) ** 14
      const edge = (1 - normal[2]) ** 3
      const z = (a[2] + b[2] + c[2] + d[2]) / 4
      const tone = clamp(0.025 + 0.59 * lambert + 0.39 * highlight + 0.19 * edge + 0.15 * z)
      faces.push({ a, b, c, d, z, tone, rib: i, track: j })
    }
  }
  faces.sort((a, b) => a.z - b.z)
  const scale = size * 0.89 / Math.max(xMax - xMin, yMax - yMin)
  ctx.translate(size / 2, size / 2)
  ctx.scale(scale, scale)
  ctx.translate(-(xMax + xMin) / 2, -(yMax + yMin) / 2)
  ctx.lineJoin = 'round'
  for (const face of faces) {
    const { a, b, c, d, tone: s, rib, track } = face
    const red = Math.round(35 + 217 * Math.min(1, s * 1.25))
    const green = Math.round(15 + 97 * s + 115 * s ** 4)
    const blueChannel = Math.round(18 + 48 * s + 139 * s ** 4)
    ctx.strokeStyle = ctx.fillStyle = 'rgb(' + red + ',' + green + ',' + blueChannel + ')'
    ctx.lineWidth = 0.0018
    ctx.beginPath()
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1])
    ctx.closePath(); ctx.stroke(); ctx.fill()
    // An engraved profile for each cross section follows the full folded surface.
    ctx.strokeStyle = rib % 5 === 0 ? 'rgba(255,226,192,' + (0.10 + s * 0.28) + ')' : 'rgba(45,12,10,0.28)'
    ctx.lineWidth = 0.0015
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(d[0], d[1]); ctx.stroke()
    ctx.strokeStyle = track % 2 === 0 ? 'rgba(255,212,172,' + (0.13 + s * 0.43) + ')' : 'rgba(58,17,17,0.54)'
    ctx.lineWidth = 0.0017
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke()
  }
  sculptures.set(model, { size, image })
  return image
}

function drawIdentity(ctx: Context, model: ArtModel, t: number, pixels: number) {
  const radius = 0.79
  glow(ctx, -0.05, 0.08, 1.13, '190,55,32', 0.16)
  const seed = hash(model.address)
  ctx.save()
  ctx.rotate(-0.35 + fraction(seed, 2) * 0.7)
  ctx.strokeStyle = 'rgba(224,176,144,0.17)'
  ctx.lineWidth = 0.002
  ctx.beginPath()
  ctx.ellipse(0, 0, radius * 1.13, radius * 0.60, 0, 0, TAU)
  ctx.stroke()
  // Each position contributes one mark on the portrait's registration orbit.
  for (let i = 0; i < model.holdings.length; i++) {
    const a = i * TAU / model.holdings.length
    const x = radius * 1.13 * Math.cos(a), y = radius * 0.60 * Math.sin(a)
    circle(ctx, x, y, 0.007)
    ctx.fillStyle = model.holdings[i].blue ? PEARL : CORAL
    ctx.fill()
  }
  ctx.restore()
  const image = sculpture(model, clamp(Math.ceil(pixels / 128) * 128, 384, 1408))
  if (!image) return
  ctx.rotate((t - 0.5) * 0.075)
  const zoom = 1 + 0.014 * Math.cos(Math.PI * t)
  ctx.scale(zoom, zoom)
  ctx.drawImage(image, -0.95, -0.95, 1.9, 1.9)
}

/** Paint a single independently seekable frame. Reuse the immutable model between frames. */
export function renderArt(ctx: Context, width: number, height: number, scene: number,
  progress: number, model: ArtModel, reduced: boolean) {
  if (!(width > 0 && height > 0)) return
  const t = reduced ? 1 : clamp(Number.isFinite(progress) ? progress : 0)
  const unit = Math.min(width, height) / 2
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, width, height)
  ctx.clip()
  ctx.fillStyle = INK
  ctx.fillRect(0, 0, width, height)
  ctx.translate(width / 2, height / 2)
  ctx.scale(unit, unit)
  ctx.lineCap = 'round'
  switch (scene) {
    case 0: drawBirth(ctx, model, t); break
    case 1: drawPortfolio(ctx, model, t); break
    case 2: drawBest(ctx, model, t); break
    case 3: drawGraveyard(ctx, model, t); break
    case 4: drawPaths(ctx, model, t); break
    case 5: drawIdentity(ctx, model, t, unit * 2); break
  }
  ctx.restore()
}
