import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { insights, status, usd } from '../core/insights'
import type { Language, WalletProfile } from '../core/types'
import { renderArt, type ArtModel } from './art'
import {
  CinematicLensShader,
  createCandleMaterial,
  createCloudSeaMaterial,
  createEnergyBeamMaterial,
  createNebulaDomeMaterial,
  createOceanWaveMaterial,
  createPlasmaCoreMaterial,
  createSculptureMaterial,
  createWaveformMaterial,
} from './shaders'

export const chapters = {
  en: [
    'Breakout',
    'Genesis City',
    'Candlestick Canyon',
    'Select All',
    'Thirty Steps',
    'After You Sold',
    'The Anchor',
    'The Loop',
    'One Degree',
    'You Are Here',
  ],
  tr: [
    'Kırılma',
    'Genesis Şehri',
    'Mum Kanyonu',
    'Tümünü Seç',
    'Otuz Basamak',
    'Sattıktan Sonra',
    'Çıpa',
    'Döngü',
    'Bir Derece',
    'Buradasın',
  ],
}

export const short = (address: string) => address.slice(0, 4) + '…' + address.slice(-4)

export const modelFor = (p: WalletProfile): ArtModel => {
  const i = insights(p)
  return {
    address: p.address,
    holdings: i.holdings,
    distressed: p.losses.map(l => ({ status: status(l.liquidity, l.price, l.peak) })),
    ageDays: i.ageDays,
    bestMultiple: i.bestMultiple,
    loss: i.loss,
    actual: i.benchmark === null ? null : i.total,
    benchmark: i.benchmark,
    archetype: i.type,
  }
}

export interface Parallax {
  x: number
  y: number
}

const TAU = Math.PI * 2
const SCENE_COUNT = 10
const TOTAL_DURATION = 100
const ZONE_Z = [0, -140, -280, -420, -560, -700, -840, -980, -1120, -1260] as const

const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n))
const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function hash(text: string): number {
  let value = 2166136261
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619)
  return value >>> 0
}

function fraction(seed: number, index: number): number {
  let h = Math.imul(seed ^ index, 0x45d9f3b)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? line + ' ' + word : word
    if (line && ctx.measureText(next).width > max) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

// ============================================================================
// Single Shared Studio-Lit Selective-Bloom Pipeline
// ============================================================================
interface SharedPipeline {
  renderer: THREE.WebGLRenderer
  composer: EffectComposer
  renderPass: RenderPass
  bloomPass: UnrealBloomPass
  lensPass: ShaderPass
  envTexture: THREE.Texture | null
  width: number
  height: number
}

let sharedPipeline: SharedPipeline | null | undefined

function getSharedPipeline(
  initialScene: THREE.Scene,
  initialCamera: THREE.Camera,
): SharedPipeline | null {
  if (sharedPipeline === null) return null
  if (sharedPipeline) return sharedPipeline

  try {
    const canvas = document.createElement('canvas')
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    })
    renderer.setPixelRatio(1)
    renderer.setSize(1280, 720, false)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.0

    let envTexture: THREE.Texture | null = null
    try {
      const pmrem = new THREE.PMREMGenerator(renderer)
      const envScene = new RoomEnvironment()
      envTexture = pmrem.fromScene(envScene, 0.04).texture
      envScene.dispose()
      pmrem.dispose()
    } catch {
      envTexture = null
    }

    const renderTarget = new THREE.WebGLRenderTarget(1280, 720, {
      type: THREE.HalfFloatType,
      samples: 4,
    })
    const composer = new EffectComposer(renderer, renderTarget)
    const renderPass = new RenderPass(initialScene, initialCamera)
    // Surgical selective bloom: threshold 1.0 so only true HDR flares bloom
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.28, 0.35, 1.0)
    const lensPass = new ShaderPass(CinematicLensShader)
    const outputPass = new OutputPass()

    composer.addPass(renderPass)
    composer.addPass(bloomPass)
    composer.addPass(lensPass)
    composer.addPass(outputPass)

    sharedPipeline = {
      renderer,
      composer,
      renderPass,
      bloomPass,
      lensPass,
      envTexture,
      width: 1280,
      height: 720,
    }
    return sharedPipeline
  } catch {
    sharedPipeline = null
    return null
  }
}

function createGlowSpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.28, 'rgba(200,255,235,0.65)')
  g.addColorStop(0.68, 'rgba(124,92,255,0.16)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  const tex = new THREE.CanvasTexture(c)
  tex.needsUpdate = true
  return tex
}

function createCorporateSlideTexture(
  p: WalletProfile,
  ins: ReturnType<typeof insights>,
  lang: Language,
  hide: boolean,
  logo: HTMLImageElement,
): THREE.CanvasTexture {
  const w = 1600
  const h = 900
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  const tr = lang === 'tr'
  const pad = 80

  ctx.fillStyle = '#edf0f4'
  ctx.fillRect(0, 0, w, h)

  const barH = 78
  ctx.fillStyle = '#182234'
  ctx.fillRect(0, 0, w, barH)

  ctx.fillStyle = '#f8fafc'
  ctx.font = '600 20px system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillText(tr ? 'Q4 PORTFÖY ÖZET RAPORU · SOLANA' : 'Q4 PORTFOLIO SUMMARY · SOLANA', w * 0.5, barH * 0.5)

  ctx.fillStyle = '#cbd5e1'
  ctx.font = '16px "IBM Plex Mono", monospace'
  ctx.textAlign = 'right'
  const tag = p.sample ? (tr ? 'ÖRNEK' : 'SAMPLE') : hide ? 'SOLANA' : short(p.address)
  ctx.fillText(tag, w - pad, barH * 0.5)
  ctx.textAlign = 'left'

  const topY = barH + 72
  ctx.fillStyle = '#0f172a'
  ctx.font = '700 48px system-ui, sans-serif'
  ctx.fillText(tr ? 'Beklenen Doğrusal Portföy Performansı' : 'Expected Linear Portfolio Trajectory', pad, topY)

  ctx.fillStyle = '#475569'
  ctx.font = '21px system-ui, sans-serif'
  ctx.fillText(
    tr
      ? 'Standart çeyreklik değerlendirme — geçmiş veriler gelecek performansı garanti etmez.'
      : 'Standard quarterly assessment — assuming normal market volatility and steady rebalancing.',
    pad,
    topY + 46,
  )

  // Left bullet points (classic boring slide)
  const boxY = topY + 104
  const leftW = 620
  const boxH = h - boxY - 120
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 2
  ctx.fillRect(pad, boxY, leftW, boxH)
  ctx.strokeRect(pad, boxY, leftW, boxH)

  ctx.fillStyle = '#1e293b'
  ctx.font = '600 17px "IBM Plex Mono", monospace'
  ctx.fillText(tr ? 'GÖZLENEN HESAP VERİLERİ' : 'OBSERVED ACCOUNT SUMMARY', pad + 32, boxY + 44)

  const bullets: [string, string][] = [
    [tr ? 'Blokzincir Ağı' : 'Network', 'Solana Mainnet'],
    [tr ? 'İlk İşlemden Bu Yana' : 'Observed Age', ins.ageDays !== null ? `${ins.ageDays}d` : '—'],
    [tr ? 'Toplam İmzalar' : 'Signatures', p.txCount !== null ? `${p.txCount}` : '—'],
    [tr ? 'Portföy Varlıkları' : 'Active Positions', `${ins.holdings.length}`],
    [tr ? 'Eşleşen İşlemler' : 'Matched Exits', `${p.trades.length}`],
  ]
  bullets.forEach(([k, v], idx) => {
    const ry = boxY + 114 + idx * 74
    if (ry > boxY + boxH - 26) return
    ctx.strokeStyle = '#e2e8f0'
    ctx.beginPath()
    ctx.moveTo(pad + 32, ry - 34)
    ctx.lineTo(pad + leftW - 32, ry - 34)
    ctx.stroke()
    ctx.fillStyle = '#334155'
    ctx.font = '20px system-ui, sans-serif'
    ctx.fillText(`•  ${k}`, pad + 32, ry)
    ctx.fillStyle = '#0f172a'
    ctx.textAlign = 'right'
    ctx.font = '600 20px "IBM Plex Mono", monospace'
    ctx.fillText(v, pad + leftW - 32, ry)
    ctx.textAlign = 'left'
  })

  // Right small flat chart box ("Expected linear growth")
  const chartX = pad + leftW + 44
  const chartY = boxY
  const chartW = w - pad - chartX
  const chartH = boxH
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#cbd5e1'
  ctx.fillRect(chartX, chartY, chartW, chartH)
  ctx.strokeRect(chartX, chartY, chartW, chartH)

  ctx.fillStyle = '#1e293b'
  ctx.font = '600 17px "IBM Plex Mono", monospace'
  ctx.fillText(tr ? 'BEKLENEN BÜYÜME' : 'EXPECTED LINEAR GROWTH', chartX + 32, chartY + 44)

  ctx.strokeStyle = '#e2e8f0'
  ctx.lineWidth = 2
  for (let g = 1; g <= 4; g++) {
    const gy = chartY + 86 + ((chartH - 135) * g) / 4
    ctx.beginPath()
    ctx.moveTo(chartX + 32, gy)
    ctx.lineTo(chartX + chartW - 32, gy)
    ctx.stroke()
  }

  // Boring gray bars
  const barCount = 7
  const barGap = (chartW - 96) / barCount
  ctx.fillStyle = '#94a3b8'
  for (let b = 0; b < barCount; b++) {
    const bh = 42 + b * 14
    const bx = chartX + 48 + b * barGap
    ctx.fillRect(bx, chartY + chartH - 48 - bh, barGap * 0.56, bh)
  }

  const fy = h - 50
  if (logo.complete && logo.naturalWidth) {
    ctx.drawImage(logo, pad, fy - 13, 26, 26)
  }
  ctx.fillStyle = '#475569'
  ctx.font = '16px "IBM Plex Mono", monospace'
  ctx.fillText('Data by CoinGecko API', pad + 38, fy)

  ctx.fillStyle = '#94a3b8'
  ctx.fillRect(0, h - 8, w, 8)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

function createRibbonKnotGeometry(address: string, archetype: string, blueShare: number): THREE.BufferGeometry {
  const seed = hash(address)
  const identity = hash(archetype)
  const phase = fraction(seed, 9) * TAU
  const tilt = 0.33 + 0.44 * fraction(seed, 27)
  const yaw = -0.63 + 1.26 * fraction(seed, 18)
  const twist = 1.2 + 0.9 * fraction(identity, 31)
  const lobes = identity % 3 === 0 ? 5 : 3
  const sx = Math.sin(tilt), cx = Math.cos(tilt), sy = Math.sin(yaw), cy = Math.cos(yaw)
  const breadth = 0.74 + 0.28 * blueShare
  const slimness = 0.25

  const center = (u: number): THREE.Vector3 => {
    const r = 2.95 + (1.04 + 0.28 * fraction(seed, 22)) * Math.cos(lobes * u + phase)
    return new THREE.Vector3(
      r * Math.cos(2 * u),
      r * Math.sin(2 * u),
      1.52 * Math.sin(lobes * u + phase),
    )
  }

  const ribs = 220
  const sides = 36
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const up = new THREE.Vector3(0, 0, 1)
  const tangent = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const binormal = new THREE.Vector3()

  for (let i = 0; i <= ribs; i++) {
    const u = ((i % ribs) * TAU) / ribs
    const c = center(u)
    const before = center(u - 0.002)
    const after = center(u + 0.002)
    tangent.subVectors(after, before).normalize()
    normal.crossVectors(tangent, up)
    if (normal.lengthSq() < 1e-5) normal.set(1, 0, 0)
    normal.normalize()
    binormal.crossVectors(tangent, normal).normalize()

    const roll = twist * Math.sin(u * 3 + phase)
    for (let j = 0; j <= sides; j++) {
      const v = ((j % sides) * TAU) / sides
      const wide = breadth * Math.cos(v)
      const slim = slimness * Math.sin(v)
      const dn = wide * Math.cos(roll) - slim * Math.sin(roll)
      const db = wide * Math.sin(roll) + slim * Math.cos(roll)
      const x = c.x + normal.x * dn + binormal.x * db
      const y = c.y + normal.y * dn + binormal.y * db
      const z = c.z + normal.z * dn + binormal.z * db

      const px = cy * x + sy * z
      const pz = -sy * x + cy * z
      const py = y * cx - pz * sx
      const pz2 = y * sx + pz * cx

      positions.push(px, py, pz2)
      uvs.push(i / ribs, j / sides)
    }
  }

  const stride = sides + 1
  for (let i = 0; i < ribs; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * stride + j
      const b = (i + 1) * stride + j
      const c = (i + 1) * stride + (j + 1)
      const d = i * stride + (j + 1)
      indices.push(a, b, d)
      indices.push(b, c, d)
    }
  }

  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geom.setIndex(indices)
  geom.computeVertexNormals()
  return geom
}

interface CalloutTarget {
  world: THREE.Vector3
  label: string
  color: string
  scene: number
  minT?: number
}

interface MarqueeTarget {
  world: THREE.Vector3
  color: string
  size: number
}

interface CandleRecord {
  group: THREE.Group
  delay: number
}

interface MonolithRecord {
  pillar: THREE.Mesh
  trim?: THREE.Mesh
  cap?: THREE.Mesh
  targetY: number
  trimY: number
  capBaseY: number
}

const NEBULA_PALETTES: [number, number][] = [
  [0x080a16, 0x051a14], // 0. Breakout
  [0x120928, 0x051d20], // 1. Genesis City
  [0x051b14, 0x1e0710], // 2. Candlestick Canyon
  [0x081628, 0x180a2b], // 3. Select All
  [0x051f18, 0x261806], // 4. Thirty Steps
  [0x081624, 0x160a2a], // 5. After You Sold
  [0x1f060a, 0x2e0810], // 6. The Anchor
  [0x120826, 0x061f18], // 7. The Loop
  [0x110828, 0x051e18], // 8. One Degree
  [0x100824, 0x061c16], // 9. You Are Here
]

export class CinemaEngine {
  private readonly profile: WalletProfile
  private readonly lang: Language
  private readonly hide: boolean
  private readonly model: ArtModel
  private readonly ins: ReturnType<typeof insights>
  private readonly logo: HTMLImageElement
  public readonly ready: Promise<void>

  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private zoneGroups: THREE.Group[] = []
  private bestPeakY: number

  private geometries: THREE.BufferGeometry[] = []
  private materials: THREE.Material[] = []
  private textures: THREE.Texture[] = []
  private timeUniforms: { value: number }[] = []

  private nebulaMat?: THREE.ShaderMaterial
  private nebulaDome?: THREE.Mesh
  private slideTex?: THREE.CanvasTexture
  private slideCardGroup = new THREE.Group()
  private breakoutBeamMat?: THREE.ShaderMaterial
  private breakoutBeam?: THREE.Mesh

  private genesisCoreGroup = new THREE.Group()
  private genesisCrystal?: THREE.Mesh
  private cityGridMesh?: THREE.InstancedMesh
  private heroCandles: CandleRecord[] = []
  private marqueeTargets: MarqueeTarget[] = []

  private thirtyStepsMesh?: THREE.InstancedMesh
  private thirtyStepCount = 28
  private godCandleBody?: THREE.Mesh
  private godCandleWick?: THREE.Mesh
  private apexBurstGroup = new THREE.Group()
  private apexHaloRings: THREE.Mesh[] = []
  private apexLight?: THREE.PointLight

  private ghostCandles: CandleRecord[] = []
  private monoliths: MonolithRecord[] = []
  private redCascadeCandles: CandleRecord[] = []
  private ashPoints?: THREE.Points

  private loopRings: THREE.Mesh[] = []
  private loopOrbitMesh?: THREE.InstancedMesh

  private actualBeamMat?: THREE.ShaderMaterial
  private benchBeamMat?: THREE.ShaderMaterial
  private deltaBridge?: THREE.Line
  private actualBeacon?: THREE.Mesh
  private benchBeacon?: THREE.Mesh

  private sculptureGroup = new THREE.Group()
  private astroOuter?: THREE.Mesh
  private astroInner?: THREE.Mesh

  private callouts: CalloutTarget[] = []
  private disposed = false

  constructor(p: WalletProfile, lang: Language, hide: boolean, logo: HTMLImageElement) {
    this.profile = p
    this.lang = lang
    this.hide = hide
    this.ins = insights(p)
    this.model = modelFor(p)
    this.logo = logo

    this.ready = Promise.all([
      document.fonts.load('24px "Instrument Serif"', 'İlk ışık'),
      document.fonts.load('20px "IBM Plex Mono"', 'Örnek'),
      logo.complete ? Promise.resolve() : logo.decode().catch(() => {}),
    ]).then(() => {
      if (!this.disposed && this.slideTex) {
        const fresh = createCorporateSlideTexture(this.profile, this.ins, this.lang, this.hide, this.logo)
        const old = this.slideTex
        this.slideTex = fresh
        this.textures.push(fresh)
        this.slideCardGroup.traverse(obj => {
          if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshBasicMaterial && obj.material.map) {
            obj.material.map = fresh
            obj.material.needsUpdate = true
          }
        })
        old.dispose()
      }
    })

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x050608)
    this.scene.fog = new THREE.FogExp2(0x050608, 0.0068)
    this.camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 720)

    this.bestPeakY =
      this.ins.bestMultiple && this.ins.bestMultiple > 0
        ? 8.5 + Math.min(11, Math.log2(1 + this.ins.bestMultiple) * 2.2)
        : 7.0

    for (let i = 0; i < SCENE_COUNT; i++) {
      const grp = new THREE.Group()
      grp.position.set(0, 0, ZONE_Z[i])
      this.scene.add(grp)
      this.zoneGroups.push(grp)
    }

    this.buildWorld()
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g)
    return g
  }
  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m)
    if (m instanceof THREE.ShaderMaterial && m.uniforms?.uTime) {
      this.timeUniforms.push(m.uniforms.uTime)
    }
    return m
  }
  private trackTex<T extends THREE.Texture>(t: T): T {
    this.textures.push(t)
    return t
  }

  private buildWorld(): void {
    const seed = hash(this.profile.address)
    const glowTex = this.trackTex(createGlowSpriteTexture())

    this.scene.add(new THREE.AmbientLight(0xd0dcf0, 0.42))
    const keyLight = new THREE.DirectionalLight(0xe8fff6, 1.9)
    keyLight.position.set(18, 32, 26)
    this.scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0x7c5cff, 1.4)
    rimLight.position.set(-24, 14, -28)
    this.scene.add(rimLight)

    // Atmospheric Nebula Dome (exempt from world fog)
    this.nebulaMat = this.trackMat(createNebulaDomeMaterial())
    this.nebulaDome = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(560, 32, 24)), this.nebulaMat)
    this.scene.add(this.nebulaDome)

    // Subtle deep-space stardust across all 10 zones
    const starCount = 2800
    const starPos = new Float32Array(starCount * 3)
    const starCol = new Float32Array(starCount * 3)
    const cEmerald = new THREE.Color(0x00e599)
    const cIndigo = new THREE.Color(0x7c5cff)
    const cCyan = new THREE.Color(0x38bdf8)
    const cIvory = new THREE.Color(0xe6e4de)

    for (let i = 0; i < starCount; i++) {
      const r1 = fraction(seed, i * 3 + 1)
      const r2 = fraction(seed, i * 3 + 2)
      const r3 = fraction(seed, i * 3 + 3)
      starPos[i * 3] = (r1 - 0.5) * 165
      starPos[i * 3 + 1] = (r2 - 0.45) * 86
      starPos[i * 3 + 2] = -30 - r3 * 1290
      const pick = r1 < 0.2 ? cEmerald : r1 < 0.4 ? cIndigo : r1 < 0.58 ? cCyan : cIvory
      starCol[i * 3] = pick.r
      starCol[i * 3 + 1] = pick.g
      starCol[i * 3 + 2] = pick.b
    }
    const starGeo = this.trackGeo(new THREE.BufferGeometry())
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3))
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3))
    this.scene.add(
      new THREE.Points(
        starGeo,
        this.trackMat(
          new THREE.PointsMaterial({
            size: 0.68,
            map: glowTex,
            vertexColors: true,
            transparent: true,
            opacity: 0.62,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
        ),
      ),
    )

    const titaniumMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x161924, metalness: 0.88, roughness: 0.24 }),
    )
    const darkGlassFloorMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x06070c, metalness: 0.72, roughness: 0.38, envMapIntensity: 0.25 }),
    )

    // =========================================================================
    // ACT 0 (z = 0): THE LAST BORING SLIDE -> EXPONENTIAL CHART BREAKOUT & 100x PULLBACK
    // =========================================================================
    const z0 = this.zoneGroups[0]
    this.slideTex = this.trackTex(
      createCorporateSlideTexture(this.profile, this.ins, this.lang, this.hide, this.logo),
    )
    this.slideCardGroup.position.set(0, 1.5, 0)
    const slidePlane = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(16, 9)),
      this.trackMat(
        new THREE.MeshBasicMaterial({
          map: this.slideTex,
          color: 0x828894,
          side: THREE.DoubleSide,
        }),
      ),
    )
    this.slideCardGroup.add(slidePlane)
    const slideBorder = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(16.25, 9.25, 0.12)),
      titaniumMat,
    )
    slideBorder.position.z = -0.09
    this.slideCardGroup.add(slideBorder)
    z0.add(this.slideCardGroup)

    // Blazing 3D Emerald Breakout Trajectory: starts inside chart box -> leaves slide -> towers skyward!
    const breakoutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.1, -1.6, 0.14),
      new THREE.Vector3(2.8, -1.3, 0.16),
      new THREE.Vector3(4.6, -0.4, 0.2),
      new THREE.Vector3(6.2, 2.2, 0.45),
      new THREE.Vector3(8.5, 8.5, 0.8),
      new THREE.Vector3(13.5, 22.0, 1.2),
    ])
    this.breakoutBeamMat = this.trackMat(createEnergyBeamMaterial(0x00e599, 0x38bdf8))
    this.breakoutBeam = new THREE.Mesh(
      this.trackGeo(new THREE.TubeGeometry(breakoutCurve, 96, 0.12, 10, false)),
      this.breakoutBeamMat,
    )
    z0.add(this.breakoutBeam)

    // Architectural height markers floating in pitch-black space above the slide
    ;[
      [7.5, '2×'],
      [14.0, '4×'],
      [21.0, '8×'],
    ].forEach(([hy, lbl]) => {
      const ruleGeo = this.trackGeo(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-12, Number(hy), 0),
          new THREE.Vector3(16, Number(hy), 0),
        ]),
      )
      z0.add(
        new THREE.Line(
          ruleGeo,
          this.trackMat(new THREE.LineBasicMaterial({ color: 0x00e599, transparent: true, opacity: 0.24 })),
        ),
      )
      this.callouts.push({
        world: new THREE.Vector3(13.5, Number(hy), ZONE_Z[0]),
        label: String(lbl),
        color: '#00e599',
        scene: 0,
        minT: 0.52,
      })
    })

    // =========================================================================
    // ACT 1 (z = -140): GENESIS CITY ("A COUNTRY OF THEM" — 1 BLOCK -> 2,500 BLOCKS)
    // =========================================================================
    const z1 = this.zoneGroups[1]
    this.genesisCoreGroup.position.set(0, 1.5, 0)
    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf5c76b, metalness: 0.9, roughness: 0.2 }),
    )
    ;[2.4, 1.8].forEach((gr, idx) => {
      const r = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(gr, 0.05, 10, 64)), idx === 0 ? titaniumMat : goldMat)
      r.rotation.set(idx * 0.9, idx * 1.1, 0)
      this.genesisCoreGroup.add(r)
    })
    this.genesisCrystal = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.4, 1.4, 1.4)),
      this.trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x00e599,
          emissive: 0x054a34,
          emissiveIntensity: 0.85,
          metalness: 0.2,
          roughness: 0.12,
          clearcoat: 1.0,
        }),
      ),
    )
    this.genesisCoreGroup.add(this.genesisCrystal)
    z1.add(this.genesisCoreGroup)

    // 2,500 InstancedMesh Solana Validator Block Pillars (50 x 50 grid!)
    const gridN = 50
    const totalBlocks = gridN * gridN
    const blockGeo = this.trackGeo(new THREE.BoxGeometry(0.95, 1, 0.95))
    const blockMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        metalness: 0.72,
        roughness: 0.28,
      }),
    )
    this.cityGridMesh = new THREE.InstancedMesh(blockGeo, blockMat, totalBlocks)
    const dummy = new THREE.Object3D()
    const colObj = new THREE.Color()
    let bIdx = 0
    for (let gx = 0; gx < gridN; gx++) {
      for (let gz = 0; gz < gridN; gz++) {
        const px = (gx - gridN * 0.5) * 2.4
        const pz = (gz - gridN * 0.5) * 2.4
        const dist = Math.hypot(px, pz)
        const h = dist < 3.5 ? 0.2 : 0.6 + fraction(seed, bIdx + 1000) * (3.5 + Math.min(8, dist * 0.12))
        dummy.position.set(px, -3 + h * 0.5, pz)
        dummy.scale.set(1, h, 1)
        dummy.updateMatrix()
        this.cityGridMesh.setMatrixAt(bIdx, dummy.matrix)

        const pick = fraction(seed, bIdx + 4000)
        if (pick < 0.18) colObj.setHex(0x00e599)
        else if (pick < 0.34) colObj.setHex(0x7c5cff)
        else if (pick < 0.42) colObj.setHex(0x38bdf8)
        else colObj.setHex(0x161c2c)
        this.cityGridMesh.setColorAt(bIdx, colObj)
        bIdx++
      }
    }
    this.cityGridMesh.instanceMatrix.needsUpdate = true
    if (this.cityGridMesh.instanceColor) this.cityGridMesh.instanceColor.needsUpdate = true
    z1.add(this.cityGridMesh)

    const genLight = new THREE.PointLight(0x00e599, 20, 60, 1.4)
    genLight.position.set(0, 6, 0)
    z1.add(genLight)

    if (this.profile.firstActivityAt !== null) {
      const date = new Date(this.profile.firstActivityAt * 1000).toISOString().slice(0, 10)
      this.callouts.push({
        world: new THREE.Vector3(0, 4.2, ZONE_Z[1]),
        label: `GENESIS · ${date}`,
        color: '#00e599',
        scene: 1,
        minT: 0.15,
      })
    }
    if (this.profile.txCount !== null) {
      this.callouts.push({
        world: new THREE.Vector3(-8, 3.0, ZONE_Z[1] - 6),
        label: `${this.profile.txCount}${this.profile.txCapped ? '+' : ''} TXS`,
        color: '#a78bfa',
        scene: 1,
        minT: 0.35,
      })
    }

    // =========================================================================
    // ACT 2 (z = -280): CANDLESTICK CANYON (180+ INSTANCED GREEN/RED SKYSCRAPER CANDLES)
    // =========================================================================
    const z2 = this.zoneGroups[2]
    const canyonFloor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(90, 96)), darkGlassFloorMat)
    canyonFloor.rotation.x = -Math.PI / 2
    canyonFloor.position.y = -8
    z2.add(canyonFloor)

    const greenCandleMat = this.trackMat(createCandleMaterial(0x00e599, false))
    const redCandleMat = this.trackMat(createCandleMaterial(0xff3b30, false))
    const greenWickMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x00e599, transparent: true, opacity: 0.85 }))
    const redWickMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.85 }))

    const unitBox = this.trackGeo(new THREE.BoxGeometry(1, 1, 1))
    const unitWick = this.trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 1, 6))

    // 90 Instanced Green Candles + 90 Instanced Red Candles framing the canyon
    const bgGreen = new THREE.InstancedMesh(unitBox, greenCandleMat, 90)
    const bgRed = new THREE.InstancedMesh(unitBox, redCandleMat, 90)
    let ig = 0
    let ir = 0
    for (let k = 0; k < 180; k++) {
      const side = k % 2 === 0 ? -1 : 1
      const lane = Math.floor(k / 2)
      const x = side * (7.5 + (lane % 4) * 3.6 + fraction(seed, k + 7000) * 1.4)
      const pz = 22 - Math.floor(lane / 4) * 3.1
      const h = 3.0 + fraction(seed, k + 7200) * 15.0
      dummy.position.set(x, -8 + h * 0.5, pz)
      dummy.scale.set(1.05, h, 1.05)
      dummy.updateMatrix()
      if (fraction(seed, k + 7400) > 0.45 && ig < 90) {
        bgGreen.setMatrixAt(ig++, dummy.matrix)
      } else if (ir < 90) {
        bgRed.setMatrixAt(ir++, dummy.matrix)
      } else {
        bgGreen.setMatrixAt(ig++, dummy.matrix)
      }
    }
    bgGreen.count = ig
    bgRed.count = ir
    bgGreen.instanceMatrix.needsUpdate = true
    bgRed.instanceMatrix.needsUpdate = true
    z2.add(bgGreen, bgRed)

    // Hero boulevard candles driven by actual wallet trades
    const realTrades = this.profile.trades.filter(t => t.entryPrice > 0 && t.amount > 0).slice(0, 16)
    const heroCount = Math.max(8, realTrades.length)
    const scoredTrades: { label: string; color: string; pos: THREE.Vector3; score: number }[] = []

    for (let idx = 0; idx < heroCount; idx++) {
      const trade = realTrades[idx]
      const isGreen = trade ? trade.exitPrice >= trade.entryPrice : idx % 3 !== 2
      const mult = trade
        ? isGreen
          ? trade.exitPrice / trade.entryPrice
          : trade.entryPrice / Math.max(1e-9, trade.exitPrice)
        : 1.8 + fraction(seed, idx + 7600) * 3.2
      const height = 3.2 + Math.min(13.5, Math.log2(1 + mult) * 3.1)
      const wickH = height * 1.25
      const x = (idx % 2 === 0 ? -1 : 1) * (2.6 + (idx % 3) * 1.4)
      const pz = 14 - idx * 3.2

      const grp = new THREE.Group()
      grp.position.set(x, -8, pz)

      const body = new THREE.Mesh(unitBox, isGreen ? greenCandleMat : redCandleMat)
      body.scale.set(1.2, height, 1.2)
      body.position.y = height * 0.5
      grp.add(body)

      const wick = new THREE.Mesh(unitWick, isGreen ? greenWickMat : redWickMat)
      wick.scale.set(1, wickH, 1)
      wick.position.y = wickH * 0.5
      grp.add(wick)

      z2.add(grp)
      this.heroCandles.push({ group: grp, delay: idx * 0.025 })

      if (trade) {
        const pct = ((trade.exitPrice - trade.entryPrice) / trade.entryPrice) * 100
        const sign = pct >= 0 ? '+' : ''
        const score = Math.abs(pct) + Math.abs((trade.exitPrice - trade.entryPrice) * trade.amount) * 0.1
        scoredTrades.push({
          label: `${trade.symbol} ${sign}${Math.round(pct)}%`,
          color: isGreen ? '#00e599' : '#ff4d42',
          pos: new THREE.Vector3(x, -8 + wickH + 0.9, ZONE_Z[2] + pz),
          score,
        })
      }
    }
    scoredTrades
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .forEach(st => this.callouts.push({ world: st.pos, label: st.label, color: st.color, scene: 2, minT: 0.14 }))

    const cLight1 = new THREE.PointLight(0x00e599, 18, 52, 1.4)
    cLight1.position.set(-6, 5, 4)
    z2.add(cLight1)
    const cLight2 = new THREE.PointLight(0xff3b30, 16, 52, 1.4)
    cLight2.position.set(6, 4, -8)
    z2.add(cLight2)

    // =========================================================================
    // ACT 3 (z = -420): "SELECT ALL" CAPITAL VAULT MATRIX
    // =========================================================================
    const z3 = this.zoneGroups[3]
    const vaultFloor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(80, 80)), darkGlassFloorMat)
    vaultFloor.rotation.x = -Math.PI / 2
    vaultFloor.position.y = -4.5
    z3.add(vaultFloor)

    // 400 Instanced micro-liquidity plinth cubes
    const microGeo = this.trackGeo(new THREE.BoxGeometry(0.65, 0.35, 0.65))
    const microMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x161b2a, metalness: 0.8, roughness: 0.3 }))
    const microMesh = new THREE.InstancedMesh(microGeo, microMat, 400)
    for (let i = 0; i < 400; i++) {
      const mx = (i % 20 - 9.5) * 2.2
      const mz = (Math.floor(i / 20) - 9.5) * 2.2
      dummy.position.set(mx, -4.3, mz)
      dummy.scale.set(1, 0.5 + fraction(seed, i + 8000) * 1.4, 1)
      dummy.updateMatrix()
      microMesh.setMatrixAt(i, dummy.matrix)
    }
    microMesh.instanceMatrix.needsUpdate = true
    z3.add(microMesh)

    const pricedHoldings = this.ins.holdings
      .filter(h => h.value !== null && h.value > 0)
      .sort((a, b) => b.value! - a.value!)
      .slice(0, 25)
    const totalVal = pricedHoldings.reduce((s, h) => s + h.value!, 0)
    const blueShare = totalVal > 0 ? pricedHoldings.reduce((s, h) => s + (h.blue ? h.value! : 0), 0) / totalVal : 0

    const vaultCyanMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({ color: 0x10283d, emissive: 0x0a385c, emissiveIntensity: 0.75, metalness: 0.3, roughness: 0.14, clearcoat: 1.0 }),
    )
    const vaultEmeraldMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({ color: 0x0b2b22, emissive: 0x064f38, emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.14, clearcoat: 1.0 }),
    )
    const capCyanMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }))
    const capEmeraldMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x00e599 }))

    const vCols = Math.max(1, Math.ceil(Math.sqrt(pricedHoldings.length)))
    const vRows = Math.max(1, Math.ceil(pricedHoldings.length / vCols))

    pricedHoldings.forEach((h, idx) => {
      const share = totalVal > 0 ? h.value! / totalVal : 0.05
      const vh = 1.6 + Math.sqrt(share) * 11.5
      const vw = 1.4 + Math.sqrt(share) * 1.8
      const vc = idx % vCols
      const vr = Math.floor(idx / vCols)
      const vx = (vc - (vCols - 1) * 0.5) * 4.4
      const vz = (vr - (vRows - 1) * 0.5) * 4.4

      const vMesh = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(vw, vh, vw)), h.blue ? vaultCyanMat : vaultEmeraldMat)
      vMesh.position.set(vx, -4.5 + vh * 0.5, vz)
      z3.add(vMesh)

      const cap = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(vw + 0.08, 0.12, vw + 0.08)), h.blue ? capCyanMat : capEmeraldMat)
      cap.position.set(vx, -4.5 + vh + 0.06, vz)
      z3.add(cap)

      if (idx < 6) {
        this.marqueeTargets.push({
          world: new THREE.Vector3(vx, -4.5 + vh * 0.65, ZONE_Z[3] + vz),
          color: h.blue ? '#38bdf8' : '#00e599',
          size: vw,
        })
      }
      if (idx < 5) {
        const pct = totalVal > 0 ? Math.round((h.value! / totalVal) * 100) : 0
        this.callouts.push({
          world: new THREE.Vector3(vx, -4.5 + vh + 0.8, ZONE_Z[3] + vz),
          label: `${h.symbol} · ${usd(h.value!)} · ${pct}%`,
          color: h.blue ? '#38bdf8' : '#00e599',
          scene: 3,
          minT: 0.25,
        })
      }
    })

    // =========================================================================
    // ACT 4 (z = -560): "THIRTY STEPS" — EXPONENTIAL GOD CANDLE ABOVE THE CLOUDS
    // =========================================================================
    const z4 = this.zoneGroups[4]
    ;[-4.5, -2.5, -0.5, 1.4, 3.2].forEach((cy, idx) => {
      const cloudGeo = this.trackGeo(new THREE.PlaneGeometry(92, 74))
      cloudGeo.rotateX(-Math.PI / 2)
      const cloudMat = this.trackMat(createCloudSeaMaterial())
      cloudMat.uniforms.uOpacity.value = 0.86 - idx * 0.08
      cloudMat.uniforms.uMid.value.setHex(0x1a4d5c)
      cloudMat.uniforms.uHighlight.value.setHex(idx >= 3 ? 0xf5c76b : 0x00e599)
      const cloud = new THREE.Mesh(cloudGeo, cloudMat)
      cloud.position.set(0, cy, -2)
      z4.add(cloud)
    })

    // 28 exponentially scaling cascading steps along an ascending arc
    const stepGeo = this.trackGeo(new THREE.BoxGeometry(0.95, 1, 0.95))
    const stepMat = this.trackMat(createCandleMaterial(0x00e599, false))
    this.thirtyStepsMesh = new THREE.InstancedMesh(stepGeo, stepMat, this.thirtyStepCount)
    for (let k = 0; k < this.thirtyStepCount; k++) {
      const f = k / (this.thirtyStepCount - 1)
      const sx = -11 + f * 17
      const sz = 7 - f * 13
      const sh = 0.6 + Math.pow(f, 1.75) * (this.bestPeakY + 6.0)
      dummy.position.set(sx, -6.5 + sh * 0.5, sz)
      dummy.scale.set(1.05 + f * 0.65, sh, 1.05 + f * 0.65)
      dummy.updateMatrix()
      this.thirtyStepsMesh.setMatrixAt(k, dummy.matrix)
    }
    this.thirtyStepsMesh.instanceMatrix.needsUpdate = true
    z4.add(this.thirtyStepsMesh)

    const best = this.ins.best
    if (best) {
      const entryPos = new THREE.Vector3(-10, -6.0, 6)
      const exitPos = new THREE.Vector3(5, this.bestPeakY, -6)

      const dir = new THREE.Vector3().subVectors(exitPos, entryPos)
      const len = dir.length()
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())

      const godPivot = new THREE.Group()
      godPivot.position.copy(entryPos)
      godPivot.quaternion.copy(quat)

      const bodyGeo = this.trackGeo(new THREE.BoxGeometry(1.1, len * 0.9, 1.1))
      bodyGeo.translate(0, len * 0.5, 0)
      this.godCandleBody = new THREE.Mesh(bodyGeo, this.trackMat(createCandleMaterial(0x00e599, false)))
      godPivot.add(this.godCandleBody)

      const wickGeo = this.trackGeo(new THREE.CylinderGeometry(0.06, 0.06, len * 1.04, 8))
      wickGeo.translate(0, len * 0.5, 0)
      this.godCandleWick = new THREE.Mesh(wickGeo, this.trackMat(new THREE.MeshBasicMaterial({ color: 0xa7f3d0 })))
      godPivot.add(this.godCandleWick)
      z4.add(godPivot)

      this.apexBurstGroup.position.copy(exitPos)
      ;[2.2, 3.4].forEach((hr, idx) => {
        const halo = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(hr, 0.045, 10, 64)),
          this.trackMat(new THREE.MeshBasicMaterial({ color: idx === 0 ? 0x00e599 : 0xf5c76b, transparent: true, opacity: 0.75 })),
        )
        halo.rotation.set(idx === 0 ? 0.5 : -0.6, idx * 0.7, 0)
        this.apexBurstGroup.add(halo)
        this.apexHaloRings.push(halo)
      })
      z4.add(this.apexBurstGroup)

      this.apexLight = new THREE.PointLight(0x00e599, 20, 54, 1.4)
      this.apexLight.position.copy(exitPos)
      z4.add(this.apexLight)

      const fmtPrice = (v: number) => '$' + v.toLocaleString('en-US', { maximumSignificantDigits: 4 })
      this.callouts.push(
        { world: new THREE.Vector3(entryPos.x, entryPos.y + 1.5, ZONE_Z[4] + entryPos.z), label: `${this.lang === 'tr' ? 'GİRİŞ' : 'ENTRY'} · ${fmtPrice(best.entryPrice)}`, color: '#38bdf8', scene: 4, minT: 0.08 },
        { world: new THREE.Vector3(exitPos.x, exitPos.y + 2.0, ZONE_Z[4] + exitPos.z), label: `${best.symbol} ${this.lang === 'tr' ? 'ÇIKIŞ' : 'EXIT'} · ${fmtPrice(best.exitPrice)}`, color: '#00e599', scene: 4, minT: 0.45 },
      )
    }

    // =========================================================================
    // ACT 5 (z = -700): AFTER YOU SOLD — GHOST CANDLES ABOVE "YOU SOLD HERE"
    // =========================================================================
    const z5 = this.zoneGroups[5]
    const stage5 = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(36, 0.25, 18)), darkGlassFloorMat)
    stage5.position.set(0, -4.3, -2)
    z5.add(stage5)

    const ghostMat = this.trackMat(createCandleMaterial(0x00e599, true))
    const solidSoldMat = this.trackMat(createCandleMaterial(0xf5c76b, false))
    const soldLineMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf5c76b, side: THREE.DoubleSide, transparent: true, opacity: 0.34 }))

    const postTrades = this.profile.trades
      .filter(t => t.exitPrice > 0 && t.laterHigh !== null && t.laterHigh > t.exitPrice)
      .sort((a, b) => b.laterHigh! / b.exitPrice - a.laterHigh! / a.exitPrice)
      .slice(0, 8)

    const ghostCount = Math.max(5, postTrades.length)
    for (let idx = 0; idx < ghostCount; idx++) {
      const tr = postTrades[idx]
      const x = (idx - (ghostCount - 1) * 0.5) * 3.8
      const pz = -2 + Math.sin(idx * 0.8) * 2.5
      const baseH = 2.6
      const pumpRatio = tr ? Math.min(12, tr.laterHigh! / tr.exitPrice) : 2.0 + fraction(seed, idx + 4100) * 3.5
      const ghostH = 2.2 + Math.log2(1 + pumpRatio) * 3.1

      const soldMesh = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.25, baseH, 1.25)), solidSoldMat)
      soldMesh.position.set(x, -4.2 + baseH * 0.5, pz)
      z5.add(soldMesh)

      const cutPlane = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(2.4, 2.4)), soldLineMat)
      cutPlane.rotation.x = -Math.PI / 2
      cutPlane.position.set(x, -4.2 + baseH, pz)
      z5.add(cutPlane)

      const ghostGrp = new THREE.Group()
      ghostGrp.position.set(x, -4.2 + baseH, pz)
      const gBody = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.3, ghostH, 1.3)), ghostMat)
      gBody.position.y = ghostH * 0.5
      ghostGrp.add(gBody)

      const echoRing = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(1.05, 0.035, 8, 40)),
        this.trackMat(new THREE.MeshBasicMaterial({ color: 0x00e599, transparent: true, opacity: 0.62 })),
      )
      echoRing.rotation.x = Math.PI / 2
      echoRing.position.y = ghostH
      ghostGrp.add(echoRing)

      z5.add(ghostGrp)
      this.ghostCandles.push({ group: ghostGrp, delay: idx * 0.04 })

      if (tr && idx < 4) {
        const mult = (tr.laterHigh! / tr.exitPrice).toFixed(1)
        const fmtP = (v: number) => '$' + v.toLocaleString('en-US', { maximumSignificantDigits: 3 })
        this.callouts.push({
          world: new THREE.Vector3(x, -4.2 + baseH + ghostH + 1.0, ZONE_Z[5] + pz),
          label: `${tr.symbol} ${fmtP(tr.exitPrice)} → ${fmtP(tr.laterHigh!)} (${mult}×)`,
          color: '#00e599',
          scene: 5,
          minT: 0.16,
        })
      }
    }

    // =========================================================================
    // ACT 6 (z = -840): "THE ANCHOR" — 3D WAVE OCEAN + SUBMERGING INTO RUGPULL ABYSS
    // =========================================================================
    const z6 = this.zoneGroups[6]
    const oceanGeo = this.trackGeo(new THREE.PlaneGeometry(110, 110, 54, 54))
    oceanGeo.rotateX(-Math.PI / 2)
    const oceanMesh = new THREE.Mesh(oceanGeo, this.trackMat(createOceanWaveMaterial(0x3a0b18, 0xff453a)))
    oceanMesh.position.set(0, 2.2, 0)
    z6.add(oceanMesh)

    const distressed = this.profile.losses.length
      ? this.profile.losses.map(l => ({ symbol: l.symbol, pnl: l.pnl, status: status(l.liquidity, l.price, l.peak) }))
      : this.ins.holdings
          .filter(h => h.status === 'dead' || h.status === 'thin')
          .map(h => ({ symbol: h.symbol, pnl: h.value ? -h.value : null, status: h.status }))

    const items = distressed.slice(0, 20)
    const abyssBoxGeo = this.trackGeo(new THREE.BoxGeometry(1.5, 1, 1.5))
    const trimGeo = this.trackGeo(new THREE.BoxGeometry(1.56, 0.09, 1.56))
    const capGeo = this.trackGeo(new THREE.BoxGeometry(1.6, 0.26, 1.6))

    for (let k = 0; k < 12; k++) {
      const side = k % 2 === 0 ? -1 : 1
      const x = side * (9.5 + (k % 3) * 3.0)
      const pz = 8 - k * 2.4
      const h = 6.0 + fraction(seed, k + 5100) * 7.5
      const rcGrp = new THREE.Group()
      rcGrp.position.set(x, 1.8, pz)
      const rcBody = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.3, h, 1.3)), redCandleMat)
      rcBody.position.y = -h * 0.5
      rcGrp.add(rcBody)
      z6.add(rcGrp)
      this.redCascadeCandles.push({ group: rcGrp, delay: k * 0.03 })
    }

    if (items.length > 0) {
      const cols6 = Math.ceil(Math.sqrt(items.length * 1.6))
      const rows6 = Math.ceil(items.length / cols6)
      items.forEach((item, idx) => {
        const c = idx % cols6
        const r = Math.floor(idx / cols6)
        const x = (c - (cols6 - 1) / 2) * 3.8
        const pz = (r - (rows6 - 1) / 2) * 3.8
        const mag = item.pnl !== null ? Math.abs(item.pnl) : 200
        const height = 3.2 + Math.min(8.2, Math.log1p(mag) * 0.95)
        const dead = item.status === 'dead'

        const pillar = new THREE.Mesh(
          abyssBoxGeo,
          this.trackMat(
            new THREE.MeshStandardMaterial({
              color: dead ? 0x1a0a0e : 0x1a1920,
              emissive: dead ? 0x520c1a : 0x1f1c24,
              emissiveIntensity: 0.65,
              roughness: 0.28,
              metalness: 0.72,
            }),
          ),
        )
        pillar.scale.set(1, height, 1)
        const targetY = -12 + height * 0.5
        pillar.position.set(x, targetY, pz)
        z6.add(pillar)

        const trimY = -12 + height
        const trim = new THREE.Mesh(
          trimGeo,
          this.trackMat(new THREE.MeshBasicMaterial({ color: dead ? 0xff3b30 : 0xb8aba0, transparent: true, opacity: 0.9 })),
        )
        trim.position.set(x, trimY, pz)
        z6.add(trim)

        // Vertical anchor chain rising from submerged monolith to the wave surface above!
        z6.add(
          new THREE.Line(
            this.trackGeo(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, 2.2, pz), new THREE.Vector3(x, trimY, pz)])),
            this.trackMat(new THREE.LineBasicMaterial({ color: dead ? 0xff3b30 : 0xa89b90, transparent: true, opacity: 0.72 })),
          ),
        )

        let cap: THREE.Mesh | undefined
        const capBaseY = -11.0 + height
        if (dead) {
          cap = new THREE.Mesh(
            capGeo,
            this.trackMat(new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xa8132d, emissiveIntensity: 1.1 })),
          )
          cap.position.set(x, capBaseY, pz)
          cap.rotation.set(0.2, idx * 0.6, -0.15)
          z6.add(cap)
        }
        this.monoliths.push({ pillar, trim, cap, targetY, trimY, capBaseY })

        if (idx < 5) {
          this.callouts.push({
            world: new THREE.Vector3(x, trimY + 1.2, ZONE_Z[6] + pz),
            label: item.pnl !== null ? `${item.symbol} · ${usd(item.pnl)}` : item.symbol,
            color: dead ? '#ff554d' : '#d5cfc6',
            scene: 6,
            minT: 0.35,
          })
        }
      })

      const ashCount = 420
      const ashPos = new Float32Array(ashCount * 3)
      for (let i = 0; i < ashCount; i++) {
        ashPos[i * 3] = (fraction(seed, i + 2100) - 0.5) * 28
        ashPos[i * 3 + 1] = -13 + fraction(seed, i + 2200) * 16
        ashPos[i * 3 + 2] = (fraction(seed, i + 2300) - 0.5) * 26
      }
      const ashGeo = this.trackGeo(new THREE.BufferGeometry())
      ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPos, 3))
      this.ashPoints = new THREE.Points(
        ashGeo,
        this.trackMat(new THREE.PointsMaterial({ size: 0.5, map: glowTex, color: 0xff3b30, transparent: true, opacity: 0.78, depthWrite: false, blending: THREE.AdditiveBlending })),
      )
      z6.add(this.ashPoints)
    }

    const graveLight = new THREE.PointLight(0xff3b30, 28, 58, 1.4)
    graveLight.position.set(0, -3, 0)
    z6.add(graveLight)
    const abyssRimLight = new THREE.PointLight(0xff3b30, 14, 42, 1.4)
    abyssRimLight.position.set(0, -9, 6)
    z6.add(abyssRimLight)

    // =========================================================================
    // ACT 7 (z = -980): "THE LOOP" — RECURSIVE FLYWHEEL & ON-CHAIN ECG
    // =========================================================================
    const z7 = this.zoneGroups[7]
    const pulsePts: THREE.Vector3[] = []
    const samples = 112
    const tradeCountForPulse = Math.max(5, this.profile.trades.length)
    for (let k = 0; k <= samples; k++) {
      const u = k / samples
      const x = (u - 0.5) * 24
      const phase = u * tradeCountForPulse * Math.PI
      const ecg =
        Math.exp(-Math.pow(Math.sin(phase), 2) * 14) *
        Math.sin(phase * 2.2) *
        (2.4 + 2.8 * fraction(seed, k + 6000))
      pulsePts.push(new THREE.Vector3(x, ecg, Math.sin(u * Math.PI) * 2.2))
    }
    z7.add(
      new THREE.Mesh(
        this.trackGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pulsePts), 128, 0.16, 10, false)),
        this.trackMat(createWaveformMaterial(0x7c5cff, 0x00e599)),
      ),
    )

    ;[4.2, 6.8, 9.6, 12.2].forEach((pr, idx) => {
      const ring = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(pr, idx % 2 === 0 ? 0.06 : 0.04, 10, 72)),
        idx === 1 ? titaniumMat : this.trackMat(new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? 0x00e599 : 0x7c5cff, transparent: true, opacity: 0.6 })),
      )
      ring.rotation.set(idx * 0.45, idx * 0.65, 0)
      z7.add(ring)
      this.loopRings.push(ring)
    })

    // 600 Instanced orbiting light packets
    const packetGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.14, 0.42))
    const packetMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x00e599 }))
    this.loopOrbitMesh = new THREE.InstancedMesh(packetGeo, packetMat, 600)
    for (let i = 0; i < 600; i++) {
      const a = (i / 600) * TAU
      const rad = 4.2 + (i % 4) * 2.6 + (fraction(seed, i + 9000) - 0.5) * 0.4
      dummy.position.set(Math.cos(a) * rad, Math.sin(a) * rad, (fraction(seed, i + 9600) - 0.5) * 3.0)
      dummy.rotation.set(0, 0, a)
      dummy.scale.setScalar(1)
      dummy.updateMatrix()
      this.loopOrbitMesh.setMatrixAt(i, dummy.matrix)
    }
    this.loopOrbitMesh.instanceMatrix.needsUpdate = true
    z7.add(this.loopOrbitMesh)

    // =========================================================================
    // ACT 8 (z = -1120): "ONE DEGREE" — DIVERGING SOL vs WALLET TRAJECTORIES
    // =========================================================================
    const z8 = this.zoneGroups[8]
    const forkGate = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(2.8, 0.12, 12, 72)), titaniumMat)
    forkGate.position.set(0, 0, 14)
    z8.add(forkGate)
    const forkGateLight = new THREE.PointLight(0x7c5cff, 12, 36, 1.4)
    forkGateLight.position.set(0, 3, 12)
    z8.add(forkGateLight)
    ;[8, 0, -8, -16].forEach(mz => {
      z8.add(
        new THREE.Line(
          this.trackGeo(
            new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(-12, -3.2, mz),
              new THREE.Vector3(12, -3.2, mz),
            ]),
          ),
          this.trackMat(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.16 })),
        ),
      )
    })

    const bench = this.ins.benchmark
    const actual = this.ins.total
    const maxVal = Math.max(1, actual, bench ?? 0)
    const actualY = bench === null ? 2.5 : -1.5 + 8.5 * (actual / maxVal)
    const benchY = bench === null ? 2.5 : -1.5 + 8.5 * (bench / maxVal)
    const beatingSol = bench !== null && actual >= bench

    const actualCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 14),
      new THREE.Vector3(4.2, actualY * 0.45, 0),
      new THREE.Vector3(8.2, actualY, -16),
    ])
    this.actualBeamMat = this.trackMat(
      createEnergyBeamMaterial(beatingSol ? 0x00e599 : 0xff3b30, beatingSol ? 0x38bdf8 : 0xf5c76b),
    )
    z8.add(new THREE.Mesh(this.trackGeo(new THREE.TubeGeometry(actualCurve, 56, 0.26, 12, false)), this.actualBeamMat))

    this.actualBeacon = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.92, 24, 18)),
      this.trackMat(createPlasmaCoreMaterial(beatingSol ? 0x00e599 : 0xff3b30, 0xf5c76b, 1.05)),
    )
    this.actualBeacon.position.set(8.2, actualY, -16)
    z8.add(this.actualBeacon)

    if (bench !== null) {
      const benchCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 14),
        new THREE.Vector3(-4.2, benchY * 0.45, 0),
        new THREE.Vector3(-8.2, benchY, -16),
      ])
      this.benchBeamMat = this.trackMat(createEnergyBeamMaterial(0x7c5cff, 0x38bdf8))
      z8.add(new THREE.Mesh(this.trackGeo(new THREE.TubeGeometry(benchCurve, 56, 0.22, 12, false)), this.benchBeamMat))

      this.benchBeacon = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(0.86, 24, 18)),
        this.trackMat(createPlasmaCoreMaterial(0x38bdf8, 0x7c5cff, 1.0)),
      )
      this.benchBeacon.position.set(-8.2, benchY, -16)
      z8.add(this.benchBeacon)

      const bridgeGeo = this.trackGeo(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-8.2, benchY, -16),
          new THREE.Vector3(8.2, actualY, -16),
        ]),
      )
      this.deltaBridge = new THREE.Line(
        bridgeGeo,
        this.trackMat(new THREE.LineBasicMaterial({ color: beatingSol ? 0x00e599 : 0xff4d42, transparent: true, opacity: 0.92 })),
      )
      z8.add(this.deltaBridge)

      this.callouts.push(
        { world: new THREE.Vector3(-8.2, benchY + 1.6, ZONE_Z[8] - 16), label: `SOL · ${usd(bench)}`, color: '#38bdf8', scene: 8, minT: 0.22 },
        { world: new THREE.Vector3(8.2, actualY + 1.6, ZONE_Z[8] - 16), label: `${this.lang === 'tr' ? 'CÜZDAN' : 'WALLET'} · ${usd(actual)}`, color: beatingSol ? '#00e599' : '#ff4d42', scene: 8, minT: 0.22 },
      )
    } else {
      const rail = new THREE.Line(
        this.trackGeo(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 14), new THREE.Vector3(-8.2, 0, -16)])),
        this.trackMat(new THREE.LineDashedMaterial({ color: 0x6b7280, dashSize: 0.8, gapSize: 0.6, transparent: true, opacity: 0.48 })),
      )
      rail.computeLineDistances()
      z8.add(rail)
    }

    // =========================================================================
    // ACT 9 (z = -1260): "YOU ARE HERE" — PURE STARFIELD + SOLANA TOTEM
    // =========================================================================
    const z9 = this.zoneGroups[9]
    this.sculptureGroup.position.set(0, 3.2, 0)
    z9.add(this.sculptureGroup)

    const knotGeo = this.trackGeo(createRibbonKnotGeometry(this.profile.address, this.ins.type, blueShare))
    this.sculptureGroup.add(new THREE.Mesh(knotGeo, this.trackMat(createSculptureMaterial())))

    this.astroOuter = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(6.8, 0.05, 10, 96)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0x00e599, transparent: true, opacity: 0.52 })),
    )
    this.astroOuter.rotation.set(0.35, 0.2, -0.3 + fraction(seed, 2) * 0.6)
    this.sculptureGroup.add(this.astroOuter)

    this.astroInner = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(5.5, 0.04, 10, 96)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0x7c5cff, transparent: true, opacity: 0.48 })),
    )
    this.astroInner.rotation.set(-0.42, 0.3, 0.4)
    this.sculptureGroup.add(this.astroInner)

    const jewelGeo = this.trackGeo(new THREE.SphereGeometry(0.16, 12, 10))
    const jewelBlueMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }))
    const jewelEmeraldMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x00e599 }))
    const jewelCount = Math.min(40, this.ins.holdings.length)
    for (let k = 0; k < jewelCount; k++) {
      const a = (k / jewelCount) * TAU
      const jewel = new THREE.Mesh(jewelGeo, this.ins.holdings[k].blue ? jewelBlueMat : jewelEmeraldMat)
      jewel.position.set(Math.cos(a) * 6.8, Math.sin(a) * 6.8, 0)
      this.astroOuter.add(jewel)
    }

    const idLight1 = new THREE.PointLight(0x00e599, 20, 48, 1.4)
    idLight1.position.set(7, 7, 8)
    z9.add(idLight1)
    const idLight2 = new THREE.PointLight(0x7c5cff, 16, 44, 1.5)
    idLight2.position.set(-7, -3, 6)
    z9.add(idLight2)
  }

  private rawCameraFor(
    scene: number,
    t: number,
    aspect: number,
    reduced: boolean,
  ): { pos: THREE.Vector3; look: THREE.Vector3; fov: number } {
    const z = ZONE_Z[scene] ?? 0
    const portraitBoost = aspect < 0.9 ? 10 : 0

    switch (scene) {
      case 0: {
        // Boring slide wall -> exponential curve breakout -> iconic 100x scale pullback!
        const fov = 44
        const halfV = Math.tan(THREE.MathUtils.degToRad(fov * 0.5))
        const fitScale = Math.max(1, 16 / 9 / Math.max(0.4, aspect))
        const slideCamZ = (4.7 / halfV) * fitScale
        if (reduced || t <= 0.36) {
          return {
            pos: new THREE.Vector3(0, 1.5, slideCamZ),
            look: new THREE.Vector3(0, 1.5, 0),
            fov,
          }
        }
        const pull = smoothstep(0.36, 0.95, t)
        return {
          pos: new THREE.Vector3(pull * 11, 1.5 + pull * 16, slideCamZ + pull * 30),
          look: new THREE.Vector3(pull * 4, 1.5 + pull * 8.5, 0),
          fov: fov + pull * 10 + portraitBoost,
        }
      }
      case 1: {
        // Genesis City: tight on 1 single block -> cranes high up over 2,500 instanced blocks!
        const pull = smoothstep(0.08, 0.9, t)
        return {
          pos: new THREE.Vector3(Math.sin(pull * 0.6) * 10, 2.2 + pull * 22, z + 7.5 + pull * 38),
          look: new THREE.Vector3(0, 1.4 - pull * 1.4, z - pull * 10),
          fov: (46 + pull * 10) + portraitBoost,
        }
      }
      case 2: {
        // Candlestick Canyon flight down central boulevard
        return {
          pos: new THREE.Vector3(-4 + t * 8, 2.0 + Math.sin(t * Math.PI) * 2.5, z + 26 - t * 24),
          look: new THREE.Vector3(0, -1.5, z - 12),
          fov: 52 + portraitBoost,
        }
      }
      case 3: {
        // Select All Vault Matrix
        return {
          pos: new THREE.Vector3(14 - t * 28, 11.5 - t * 2.5, z + 18),
          look: new THREE.Vector3(0, -1.0, z),
          fov: 48 + portraitBoost,
        }
      }
      case 4: {
        // Thirty Steps + God Candle piercing volumetric cloud sea
        const climb = smoothstep(0.05, 0.85, t)
        return {
          pos: new THREE.Vector3(-11 + climb * 21, -2.5 + climb * (this.bestPeakY + 5.2), z + 19 - climb * 4),
          look: new THREE.Vector3(-1.5 + climb * 4.5, -0.5 + climb * (this.bestPeakY + 0.5), z - 2),
          fov: (54 - climb * 4) + portraitBoost,
        }
      }
      case 5: {
        // After You Sold Ghost-Candle Stage
        return {
          pos: new THREE.Vector3(-10 + t * 20, 4.8 + Math.sin(t * Math.PI) * 1.2, z + 18),
          look: new THREE.Vector3(0, 2.2, z - 2),
          fov: 48 + portraitBoost,
        }
      }
      case 6: {
        // The Anchor: starts above rolling 3D crimson wireframe ocean -> submerges smoothly underwater!
        const dive = smoothstep(0.18, 0.82, t)
        return {
          pos: new THREE.Vector3(Math.sin(t * 2.0) * 6, 5.2 - dive * 10.8, z + 22 - dive * 4),
          look: new THREE.Vector3(0, 0.8 - dive * 8.2, z - 2),
          fov: 52 + portraitBoost,
        }
      }
      case 7: {
        // The Loop recursive flywheel + ECG
        return {
          pos: new THREE.Vector3(-10 + t * 20, 4.2 + Math.sin(t * Math.PI) * 1.5, z + 20),
          look: new THREE.Vector3(0, 0.5, z),
          fov: 48 + portraitBoost,
        }
      }
      case 8: {
        // One Degree diverging highways
        return {
          pos: new THREE.Vector3(-5 + t * 10, 4.4 + Math.sin(t * Math.PI) * 0.9, z + 17 - t * 5),
          look: new THREE.Vector3(0, 1.8, z - 8),
          fov: 52 + portraitBoost,
        }
      }
      default: {
        // Scene 9: You Are Here telephoto hero orbit
        const angle = -0.58 + t * 1.18
        const rad = 16.0
        return {
          pos: new THREE.Vector3(Math.sin(angle) * rad, 4.0 + Math.cos(t * Math.PI) * 0.9, z + Math.cos(angle) * rad),
          look: new THREE.Vector3(0, 2.6, z),
          fov: (42 - smoothstep(0, 0.7, t) * 4) + portraitBoost,
        }
      }
    }
  }

  private updateSceneState(
    globalProgress: number,
    scene: number,
    t: number,
    parallax: Parallax,
    aspect: number,
    reduced: boolean,
  ): void {
    const p = clamp(globalProgress)
    const clockTime = p * TOTAL_DURATION
    for (const u of this.timeUniforms) u.value = clockTime

    for (let i = 0; i < SCENE_COUNT; i++) {
      this.zoneGroups[i].visible =
        i === scene || (i === scene + 1 && t > 0.84) || (i === scene - 1 && t < 0.12)
    }
    const preBreakout = !reduced && scene === 0 && t < 0.36
    if (preBreakout) this.zoneGroups[1].visible = false

    const curCam = this.rawCameraFor(scene, t, aspect, reduced)
    const camPos = curCam.pos.clone()
    const lookPos = curCam.look.clone()
    let targetFov = curCam.fov

    if (!reduced && scene < SCENE_COUNT - 1 && t > 0.88) {
      const nextCam = this.rawCameraFor(scene + 1, 0, aspect, reduced)
      const bridge = smoothstep(0.88, 1.0, t)
      camPos.lerp(nextCam.pos, bridge)
      lookPos.lerp(nextCam.look, bridge)
      targetFov = THREE.MathUtils.lerp(curCam.fov, nextCam.fov, bridge)
    }

    this.camera.fov = targetFov
    this.camera.updateProjectionMatrix()

    if (!preBreakout) {
      camPos.x += parallax.x * 2.0
      camPos.y += parallax.y * 1.3
    }
    this.camera.position.copy(camPos)
    this.camera.lookAt(lookPos)

    if (this.nebulaDome && this.nebulaMat) {
      this.nebulaDome.position.copy(camPos)
      const palA = NEBULA_PALETTES[scene]
      const palB = NEBULA_PALETTES[Math.min(SCENE_COUNT - 1, scene + 1)]
      const blend = t > 0.75 ? (t - 0.75) / 0.25 : 0
      this.nebulaMat.uniforms.uPaletteA.value.setHex(palA[0]).lerp(new THREE.Color(palB[0]), blend)
      this.nebulaMat.uniforms.uPaletteB.value.setHex(palA[1]).lerp(new THREE.Color(palB[1]), blend)
      this.nebulaMat.uniforms.uIntensity.value = preBreakout ? 0.02 : 0.38
    }

    // Act 0: Breakout curve shoots out at t=0.16..0.58; slide tilts slightly during 100x pullback
    if (this.breakoutBeam && this.breakoutBeamMat) {
      this.breakoutBeam.visible = scene === 0 && (reduced || t >= 0.14)
      this.breakoutBeamMat.uniforms.uProgress.value = reduced ? 1 : smoothstep(0.14, 0.56, t)
    }
    if (!reduced && scene === 0 && t > 0.36) {
      const tilt = smoothstep(0.36, 0.75, t)
      this.slideCardGroup.rotation.x = -tilt * 0.18
      this.slideCardGroup.rotation.y = tilt * 0.14
    } else {
      this.slideCardGroup.rotation.set(0, 0, 0)
    }

    // Act 1: Genesis crystal rotation
    this.genesisCoreGroup.children.forEach((child, idx) => {
      if (idx < 2) {
        child.rotation.x = idx * 0.9 + clockTime * (idx === 0 ? 0.45 : -0.35)
        child.rotation.y = idx * 1.1 + clockTime * 0.35
      }
    })
    if (this.genesisCrystal) {
      this.genesisCrystal.rotation.y = clockTime * 0.65
      this.genesisCrystal.rotation.x = Math.sin(clockTime * 0.5) * 0.2
    }

    // Act 2: Hero boulevard candles growth
    this.heroCandles.forEach(c => {
      const localReveal = scene < 2 ? 0.25 : scene > 2 ? 1 : reduced ? 1 : smoothstep(c.delay, Math.min(0.95, c.delay + 0.36), t)
      c.group.scale.y = Math.max(0.08, localReveal)
    })

    // Act 4: Thirty Steps progressive reveal & God Candle climb
    if (this.thirtyStepsMesh) {
      const visCount = scene < 4 ? 4 : scene > 4 ? this.thirtyStepCount : reduced ? this.thirtyStepCount : Math.max(2, Math.round(smoothstep(0.02, 0.58, t) * this.thirtyStepCount))
      this.thirtyStepsMesh.count = visCount
    }
    const godReach = scene < 4 ? 0.05 : scene > 4 ? 1 : reduced ? 1 : smoothstep(0.05, 0.76, t)
    if (this.godCandleBody) this.godCandleBody.scale.set(1, Math.max(0.06, godReach), 1)
    if (this.godCandleWick) this.godCandleWick.scale.set(1, Math.max(0.06, godReach), 1)
    const apexScale = scene < 4 ? 0.05 : scene > 4 ? 1 : reduced ? 1 : smoothstep(0.6, 0.9, t)
    this.apexBurstGroup.scale.setScalar(Math.max(0.05, apexScale))
    this.apexBurstGroup.rotation.y = p * 6
    this.apexHaloRings.forEach((r, idx) => {
      r.rotation.z = p * (idx === 0 ? 7 : -6)
    })
    if (this.apexLight) this.apexLight.intensity = 6 + 20 * apexScale

    // Act 5: Ghost candles
    this.ghostCandles.forEach(gc => {
      const reveal = scene < 5 ? 0.05 : scene > 5 ? 1 : reduced ? 1 : smoothstep(gc.delay, Math.min(0.92, gc.delay + 0.44), t)
      gc.group.scale.y = Math.max(0.04, reveal)
    })

    // Act 6: Anchor abyss
    const graveReveal = scene < 6 ? 0.35 : scene > 6 ? 1 : reduced ? 1 : smoothstep(0.15, 0.65, t)
    this.monoliths.forEach((m, idx) => {
      const dy = (1 - graveReveal) * 2.2
      m.pillar.position.y = m.targetY - dy
      if (m.trim) m.trim.position.y = m.trimY - dy
      if (m.cap) {
        m.cap.position.y = m.capBaseY - dy * 0.5 + Math.sin(clockTime * 1.1 + idx) * 0.22
        m.cap.rotation.y = idx * 0.6 + p * 3
      }
    })
    this.redCascadeCandles.forEach(rc => {
      const rReveal = scene < 6 ? 0.1 : scene > 6 ? 1 : reduced ? 1 : smoothstep(rc.delay, Math.min(0.9, rc.delay + 0.42), t)
      rc.group.scale.y = Math.max(0.05, rReveal)
    })
    if (this.ashPoints) this.ashPoints.rotation.y = p * 1.6

    // Act 7: The Loop recursive flywheel acceleration
    this.loopRings.forEach((ring, idx) => {
      ring.rotation.z = clockTime * (idx % 2 === 0 ? 0.55 : -0.45)
      ring.rotation.y = idx * 0.65 + clockTime * 0.25
    })
    if (this.loopOrbitMesh) this.loopOrbitMesh.rotation.z = clockTime * 0.65

    // Act 8: One Degree
    const pathReach = scene < 8 ? 0.1 : scene > 8 ? 1 : reduced ? 1 : smoothstep(0.05, 0.8, t)
    if (this.actualBeamMat) this.actualBeamMat.uniforms.uProgress.value = pathReach
    if (this.benchBeamMat) this.benchBeamMat.uniforms.uProgress.value = pathReach
    const bridgeAlpha = scene < 8 ? 0 : scene > 8 ? 1 : reduced ? 1 : smoothstep(0.4, 0.88, t)
    if (this.deltaBridge) {
      ;(this.deltaBridge.material as THREE.LineBasicMaterial).opacity = 0.92 * bridgeAlpha
    }
    if (this.actualBeacon) this.actualBeacon.scale.setScalar(0.55 + 0.55 * bridgeAlpha)
    if (this.benchBeacon) this.benchBeacon.scale.setScalar(0.55 + 0.55 * bridgeAlpha)

    // Act 9: You Are Here
    this.sculptureGroup.rotation.y = p * 6.0 + parallax.x * 0.4
    this.sculptureGroup.rotation.x = Math.sin(p * 8) * 0.14 + parallax.y * 0.22
    if (this.astroOuter) this.astroOuter.rotation.z = p * 4.5
    if (this.astroInner) this.astroInner.rotation.z = -p * 5.6
  }

  private drawSelectAllMarquee(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    scale: number,
    tr: boolean,
  ): void {
    if (t < 0.16 || t > 0.92) return
    const sweep = smoothstep(0.18, 0.54, t)
    const fade = t > 0.78 ? 1 - smoothstep(0.78, 0.92, t) : 1
    ctx.save()
    ctx.globalAlpha = fade

    const mx = w * 0.16
    const my = h * 0.16
    const mw = w * 0.68 * sweep
    const mh = h * 0.6 * sweep
    if (mw > 10 && mh > 10) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.06)'
      ctx.fillRect(mx, my, mw, mh)
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)'
      ctx.lineWidth = Math.max(1, 1.5 * scale)
      ctx.setLineDash([6 * scale, 4 * scale])
      ctx.strokeRect(mx, my, mw, mh)
      ctx.setLineDash([])

      ctx.fillStyle = '#38bdf8'
      ctx.font = `600 ${Math.round(11 * scale)}px "IBM Plex Mono", monospace`
      ctx.fillText(
        tr ? `TÜMÜNÜ SEÇ · ${this.ins.holdings.length} VARLIK` : `SELECT ALL · ${this.ins.holdings.length} ASSETS`,
        mx + 8 * scale,
        my - 10 * scale,
      )
    }

    // Snap corner brackets onto projected vault targets
    if (t > 0.38) {
      const vec = new THREE.Vector3()
      const br = 12 * scale
      for (const mt of this.marqueeTargets) {
        vec.copy(mt.world).project(this.camera)
        if (vec.z > 1 || vec.z < -1) continue
        const sx = (vec.x * 0.5 + 0.5) * w
        const sy = (-vec.y * 0.5 + 0.5) * h
        if (sx < 40 || sx > w - 40 || sy < 40 || sy > h - 120) continue
        ctx.strokeStyle = mt.color
        ctx.lineWidth = Math.max(1.2, 1.8 * scale)
        // Four corner brackets
        const r = (18 + mt.size * 5) * scale
        ctx.beginPath()
        ctx.moveTo(sx - r, sy - r + br); ctx.lineTo(sx - r, sy - r); ctx.lineTo(sx - r + br, sy - r)
        ctx.moveTo(sx + r - br, sy - r); ctx.lineTo(sx + r, sy - r); ctx.lineTo(sx + r, sy - r + br)
        ctx.moveTo(sx - r, sy + r - br); ctx.lineTo(sx - r, sy + r); ctx.lineTo(sx - r + br, sy + r)
        ctx.moveTo(sx + r - br, sy + r); ctx.lineTo(sx + r, sy + r); ctx.lineTo(sx + r, sy + r - br)
        ctx.stroke()
      }
    }
    ctx.restore()
  }

  private drawElbowCallouts(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    scene: number,
    t: number,
    scale: number,
    portrait: boolean,
  ): void {
    const active = this.callouts.filter(c => c.scene === scene && t >= (c.minT ?? 0.1))
    if (active.length === 0) return

    const placed: { x: number; y: number; w: number; h: number }[] = []
    const pad = Math.min(w * 0.04, 34 * scale)
    const bottomReserved = portrait ? 195 * scale : 148 * scale

    ctx.save()
    ctx.font = `${Math.round((portrait ? 14 : 11) * scale)}px "IBM Plex Mono", monospace`
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'

    const vec = new THREE.Vector3()
    for (const c of active) {
      vec.copy(c.world).project(this.camera)
      if (vec.z > 1 || vec.z < -1) continue
      const nodeX = (vec.x * 0.5 + 0.5) * w
      const nodeY = (-vec.y * 0.5 + 0.5) * h
      if (nodeX < pad || nodeX > w - pad || nodeY < 52 * scale || nodeY > h - bottomReserved) continue

      const tw = ctx.measureText(c.label).width
      const pw = tw + 18 * scale
      const ph = 22 * scale

      let sx = clamp(nodeX + 20 * scale, pad, w - pw - pad)
      if (nodeX > w * 0.64) {
        sx = clamp(nodeX - pw - 20 * scale, pad, w - pw - pad)
      }
      let sy = clamp(nodeY - 22 * scale - ph * 0.5, 56 * scale, h - ph - bottomReserved)

      for (let attempt = 0; attempt < 5; attempt++) {
        const overlaps = placed.some(
          p => sx < p.x + p.w + 8 && sx + pw + 8 > p.x && sy < p.y + p.h + 8 && sy + ph + 8 > p.y,
        )
        if (!overlaps) break
        sy += ph + 8 * scale
      }
      if (sy + ph > h - bottomReserved) continue

      placed.push({ x: sx, y: sy, w: pw, h: ph })

      const onLeft = sx + pw < nodeX
      const edgeX = onLeft ? sx + pw : sx
      const midX = onLeft ? edgeX + 10 * scale : edgeX - 10 * scale
      const midY = sy + ph * 0.5

      ctx.strokeStyle = c.color
      ctx.lineWidth = Math.max(1, 1.1 * scale)
      ctx.beginPath()
      ctx.moveTo(nodeX, nodeY)
      ctx.lineTo(midX, midY)
      ctx.lineTo(edgeX, midY)
      ctx.stroke()

      ctx.fillStyle = c.color
      ctx.beginPath()
      ctx.arc(nodeX, nodeY, 2.8 * scale, 0, TAU)
      ctx.fill()

      ctx.fillStyle = 'rgba(5, 6, 8, 0.88)'
      ctx.beginPath()
      ctx.roundRect(sx, sy, pw, ph, 4 * scale)
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = c.color
      ctx.fillText(c.label, sx + 9 * scale, midY + 0.5)
    }
    ctx.restore()
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    scene: number,
    t: number,
    reduced = false,
    parallax: Parallax = { x: 0, y: 0 },
  ): void {
    if (!(w > 0 && h > 0) || this.disposed) return

    const pipeline = getSharedPipeline(this.scene, this.camera)
    if (!pipeline) {
      ctx.save()
      ctx.fillStyle = '#050608'
      ctx.fillRect(0, 0, w, h)
      renderArt(ctx, w, h, Math.min(5, scene), t, this.model, reduced)
      ctx.restore()
      return
    }

    if (pipeline.envTexture && this.scene.environment !== pipeline.envTexture) {
      this.scene.environment = pipeline.envTexture
      this.scene.environmentIntensity = 0.65
    }

    const effectiveT = reduced ? 1 : clamp(Number.isFinite(t) ? t : 0)
    const globalProgress = clamp((scene + effectiveT) / SCENE_COUNT, 0, 0.9999)
    const portrait = h > w * 1.06

    const targetW = Math.max(1, Math.round(w))
    const targetH = Math.max(1, Math.round(h))
    if (pipeline.width !== targetW || pipeline.height !== targetH) {
      pipeline.renderer.setSize(targetW, targetH, false)
      pipeline.composer.setSize(targetW, targetH)
      pipeline.bloomPass.resolution.set(targetW, targetH)
      pipeline.width = targetW
      pipeline.height = targetH
    }

    this.camera.aspect = targetW / targetH
    this.updateSceneState(
      globalProgress,
      scene,
      effectiveT,
      reduced ? { x: 0, y: 0 } : parallax,
      this.camera.aspect,
      reduced,
    )

    const preBreakout = !reduced && scene === 0 && effectiveT < 0.36
    let shock = 0
    if (!reduced && scene === 4 && effectiveT >= 0.68 && effectiveT < 0.88) {
      shock = Math.sin(clamp((effectiveT - 0.68) / 0.2) * Math.PI) * 0.45
    }

    pipeline.bloomPass.strength = preBreakout ? 0.0 : 0.28 + shock * 0.45
    pipeline.bloomPass.threshold = 1.0
    pipeline.lensPass.uniforms.uTime.value = globalProgress * TOTAL_DURATION
    pipeline.lensPass.uniforms.uShock.value = shock
    pipeline.lensPass.uniforms.uVignette.value = preBreakout ? 0.0 : 0.36
    pipeline.renderPass.scene = this.scene
    pipeline.renderPass.camera = this.camera
    pipeline.composer.render()

    ctx.save()
    ctx.drawImage(pipeline.renderer.domElement, 0, 0, w, h)

    const scale = Math.min(w / 1000, h / 620)
    if (preBreakout && effectiveT < 0.16) {
      ctx.fillStyle = '#00e599'
      ctx.fillRect(0, h - 3 * scale, w * ((scene + effectiveT) / SCENE_COUNT), 3 * scale)
      ctx.restore()
      return
    }

    const pad = Math.min(w * 0.05, 42 * scale)
    const tr = this.lang === 'tr'

    if (scene === 3 && !reduced) {
      this.drawSelectAllMarquee(ctx, w, h, effectiveT, scale, tr)
    }

    this.drawElbowCallouts(ctx, w, h, scene, effectiveT, scale, portrait)

    // Bottom edge gradient leaving 84%+ of viewport untouched
    const grad = ctx.createLinearGradient(0, h * 0.74, 0, h)
    grad.addColorStop(0, 'rgba(5,6,8,0)')
    grad.addColorStop(1, 'rgba(5,6,8,0.82)')
    ctx.fillStyle = grad
    ctx.fillRect(0, h * 0.74, w, h * 0.26)

    const i = this.ins
    const mono = (n: number) => `${n * scale}px "IBM Plex Mono", monospace`

    if (!preBreakout) {
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.fillStyle = 'rgba(245,245,247,0.36)'
      ctx.font = mono(portrait ? 13 : 10)
      ctx.fillText('WALLET PORTRAIT', w * 0.5, 24 * scale)
      ctx.textAlign = 'left'
    }

    // Punchy narrative story-beat captions inspired by "The Last Boring Slide"
    const days = this.profile.trades.map(trd => (trd.exitAt - trd.entryAt) / 86400).filter(d => d >= 0)
    const beat2 = reduced || effectiveT >= 0.45

    const storyHeads: string[] = [
      beat2
        ? (tr ? 'Grafik slaytı terk edene kadar.' : 'Until the chart left the slide.')
        : (tr ? 'Herhangi bir cüzdan gibi başladı.' : 'It started like any other wallet.'),
      beat2
        ? i.ageDays !== null
          ? tr ? `Solana üzerinde ${i.ageDays} gün.` : `${i.ageDays} days on Solana.`
          : tr ? 'Zincir üstü ilk iz.' : 'First mark on-chain.'
        : tr ? 'Tek bir ilk imza.' : 'One first signature.',
      beat2
        ? tr ? 'Kırmızı mumlar sabrı sınadı.' : 'Red candles tested it.'
        : tr ? 'Yeşil mumlar inancı büyüttü.' : 'Green candles built conviction.',
      beat2
        ? i.mix !== null
          ? tr ? `%${Math.round(100 - i.mix)} haritanın dışına çıktı.` : `${Math.round(100 - i.mix)}% went off the map.`
          : tr ? 'Her pozisyon bir seçim yaptı.' : 'Every asset picked a side.'
        : tr ? 'Her dolar bir yön seçti.' : 'Every dollar had to pick a side.',
      beat2
        ? i.bestMultiple !== null
          ? `${i.bestMultiple.toFixed(2)}× · ${i.best?.symbol ?? ''}`
          : tr ? 'Bulutların ötesinde.' : 'Beyond the clouds.'
        : tr ? 'Sonra hatırladığın o işlem geldi.' : 'Then came the trade you remember.',
      beat2
        ? tr ? 'Grafik ise durmadı.' : "The chart didn't stop."
        : tr ? 'Sen çıkışını aldın.' : 'You took the exit.',
      beat2
        ? i.loss !== null
          ? tr ? `${usd(i.loss)} derinliğe çekildi.` : `${usd(i.loss)} pulled into the deep.`
          : tr ? 'Hiçbir çanta batmadı.' : 'No distressed losses found.'
        : tr ? 'Bazı varlıklar geri dönmedi.' : 'Some bags never came back.',
      beat2
        ? i.behavior.value !== null
          ? tr ? `Ortalama ${Number(i.behavior.value).toFixed(1)} gün tutma.` : `${Number(i.behavior.value).toFixed(1)}d median between entry & exit.`
          : tr ? 'Kendi işlem ritmin.' : 'Your on-chain tempo.'
        : tr ? 'Al. Bekle. Döndür. Tekrarla.' : 'Buy. Wait. Rotate. Repeat.',
      beat2
        ? i.paths.value !== null
          ? tr
            ? `SOL tutmaya göre ${Number(i.paths.value) >= 0 ? '+' : ''}${usd(Number(i.paths.value))}.`
            : `${Number(i.paths.value) >= 0 ? '+' : ''}${usd(Number(i.paths.value))} vs holding SOL.`
          : tr ? 'Ayrışan iki kader.' : 'Two diverging realities.'
        : tr ? 'Aynı sermaye. Aynı başlangıç günü.' : 'Same capital. Same starting day.',
      tr ? i.nameTR : i.type,
    ]

    const storySubs: string[] = [
      i.age[this.lang],
      this.profile.txCount !== null
        ? (tr ? `${this.profile.txCount}${this.profile.txCapped ? '+' : ''} kesinleşmiş işlem.` : `${this.profile.txCount}${this.profile.txCapped ? '+' : ''} finalized signatures observed.`)
        : i.age[this.lang],
      tr ? `${this.profile.trades.length} eşleşen al-sat döngüsü.` : `${this.profile.trades.length} matched on-chain trade cycles.`,
      i.portfolio[this.lang],
      i.moment[this.lang],
      i.timing[this.lang],
      i.grave[this.lang],
      i.behavior[this.lang],
      i.paths[this.lang],
      i.identity[this.lang],
    ]

    const reveal = reduced
      ? 1
      : scene === 0
        ? smoothstep(0.16, 0.3, effectiveT)
        : smoothstep(0.02, 0.16, effectiveT)
    const rise = (1 - reveal) * 10 * scale

    ctx.save()
    ctx.globalAlpha = reveal

    const heroSize = (portrait ? 44 : 35) * scale
    const maxHeroW = portrait ? w - 2 * pad : w * 0.56
    ctx.font = `${heroSize}px "Instrument Serif", Georgia`
    let adjSize = heroSize
    const hw = ctx.measureText(storyHeads[scene]).width
    if (hw > maxHeroW) {
      adjSize *= maxHeroW / hw
      ctx.font = `${adjSize}px "Instrument Serif", Georgia`
    }

    const subFontSize = (portrait ? 15.5 : 12.5) * scale
    ctx.font = `${subFontSize}px system-ui`
    const wrappedSub = wrap(ctx, storySubs[scene], portrait ? w - 2 * pad : w * 0.52).slice(0, 2)

    const baseBottom = h - (portrait ? 114 : 94) * scale + rise
    const subLineStep = subFontSize * 1.32
    const firstSubY = baseBottom - (wrappedSub.length - 1) * subLineStep
    const heroY = firstSubY - adjSize * 0.72

    if (scene === 9) {
      ctx.textAlign = 'center'
      const cx = w * 0.5
      ctx.font = mono(portrait ? 12 : 9.5)
      ctx.fillStyle = '#00e599'
      ctx.fillText(tr ? 'ZİNCİR ÜSTÜ ARKETİP' : 'ON-CHAIN ARCHETYPE', cx, heroY - adjSize * 0.75)

      ctx.font = `${adjSize * 1.25}px "Instrument Serif", Georgia`
      ctx.fillStyle = '#f5f5f7'
      ctx.fillText(storyHeads[9], cx, heroY - 6 * scale)

      ctx.font = `${subFontSize}px system-ui`
      ctx.fillStyle = 'rgba(229,229,234,0.86)'
      ctx.fillText(wrappedSub[0] ?? '', cx, firstSubY - 6 * scale)

      const dossier = [
        i.ageDays !== null ? `${i.ageDays}d on Solana` : '—',
        days.length ? `${days.length} ${tr ? 'işlem' : 'exits'}` : '—',
        i.bestMultiple !== null ? `${i.bestMultiple.toFixed(1)}× peak` : '—',
        i.paths.value !== null ? `${Number(i.paths.value) >= 0 ? '+' : ''}${usd(Number(i.paths.value))} vs SOL` : '—',
      ].join('  ·  ')
      ctx.font = mono(portrait ? 13.5 : 10.5)
      ctx.fillStyle = '#00e599'
      ctx.fillText(dossier, cx, firstSubY + 14 * scale)
      ctx.textAlign = 'left'
    } else if (!preBreakout) {
      ctx.font = `${adjSize}px "Instrument Serif", Georgia`
      ctx.fillStyle = '#f5f5f7'
      ctx.fillText(storyHeads[scene], pad, heroY)

      ctx.font = `${subFontSize}px system-ui`
      ctx.fillStyle = 'rgba(229,229,234,0.82)'
      wrappedSub.forEach((line, idx) => {
        ctx.fillText(line, pad, firstSubY + idx * subLineStep)
      })
    }
    ctx.restore()

    if (!preBreakout) {
      const fy = h - (portrait ? 114 : 94) * scale
      const icon = (portrait ? 18 : 14) * scale
      ctx.font = mono(portrait ? 13 : 10)
      const cgLabel = 'Data by CoinGecko API'
      const cgW = ctx.measureText(cgLabel).width
      ctx.fillStyle = 'rgba(229,229,234,0.65)'
      ctx.fillText(cgLabel, w - pad - cgW, fy)
      if (this.logo.complete && this.logo.naturalWidth) {
        ctx.drawImage(this.logo, w - pad - cgW - icon * 1.45, fy - icon / 2, icon, icon)
      }
    }

    const pGrad = ctx.createLinearGradient(0, 0, w, 0)
    pGrad.addColorStop(0, '#7c5cff')
    pGrad.addColorStop(1, '#00e599')
    ctx.fillStyle = pGrad
    ctx.fillRect(0, h - 3 * scale, w * ((scene + effectiveT) / SCENE_COUNT), 3 * scale)
    ctx.restore()
  }

  public renderThumb(ctx: CanvasRenderingContext2D, w: number, h: number, scene: number): void {
    if (!(w > 0 && h > 0) || this.disposed) return
    const pipeline = getSharedPipeline(this.scene, this.camera)
    if (!pipeline) {
      renderArt(ctx, w, h, Math.min(5, scene), 0.88, this.model, true)
      return
    }
    const thumbT = scene === 0 ? 0.78 : scene === 4 ? 0.82 : 0.65
    const globalProgress = clamp((scene + thumbT) / SCENE_COUNT, 0, 0.9999)
    const targetW = Math.max(1, Math.round(w))
    const targetH = Math.max(1, Math.round(h))
    if (pipeline.width !== targetW || pipeline.height !== targetH) {
      pipeline.renderer.setSize(targetW, targetH, false)
      pipeline.composer.setSize(targetW, targetH)
      pipeline.bloomPass.resolution.set(targetW, targetH)
      pipeline.width = targetW
      pipeline.height = targetH
    }
    this.camera.aspect = targetW / targetH
    this.updateSceneState(globalProgress, scene, thumbT, { x: 0, y: 0 }, this.camera.aspect, false)
    pipeline.bloomPass.strength = 0.28
    pipeline.bloomPass.threshold = 1.0
    pipeline.lensPass.uniforms.uTime.value = globalProgress * TOTAL_DURATION
    pipeline.lensPass.uniforms.uShock.value = 0
    pipeline.lensPass.uniforms.uVignette.value = 0.36
    pipeline.renderPass.scene = this.scene
    pipeline.renderPass.camera = this.camera
    pipeline.composer.render()
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(pipeline.renderer.domElement, 0, 0, w, h)
  }

  public dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const g of this.geometries) g.dispose()
    for (const m of this.materials) m.dispose()
    for (const t of this.textures) t.dispose()
    this.geometries = []
    this.materials = []
    this.textures = []
    this.timeUniforms = []
  }
}
