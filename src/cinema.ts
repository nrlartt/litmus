import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { insights, status } from '../core/insights'
import type { Language, WalletProfile } from '../core/types'
import { renderArt, type ArtModel } from './art'
import {
  drawAct0ExtrudedOverlay,
  drawAct8SelectAllOverlay,
  drawAct9NoUndoOverlay,
  drawAct10SplitEdge,
  drawSceneEditorialText,
  renderAct0Opening,
  renderAct6WarpingCalendar,
  renderAct11ClosingSlide,
} from './film-editorial'
import {
  createCandleMaterial,
  createCoronaRaysMaterial,
  createDaylightCityBuildingMaterial,
  createDaylightSkyMaterial,
  createDofBokehMaterial,
  createEnergyBeamMaterial,
  createLushCanopyMaterial,
  createNebulaDomeMaterial,
  createOasisSkyMaterial,
  createOrbitalEarthBackdropMaterial,
  createOrigamiPaperMaterial,
  createRidgedMountainMaterial,
  createSculptureMaterial,
  createSolarStarMaterial,
  createSplitWaterlineMaterial,
  createSunlitMeadowMaterial,
  createValidatorTowerMaterial,
  createWaveformMaterial,
  createWetStreetMaterial,
} from './shaders'
import { DURATION_SEC, SCENE_COUNT, HALF_OVERLAP_SEC, continuousActTime } from './timeline'
import { TransitionCompositor, TransitionKind } from './transitions'
import {plateMaterial} from './film-plates'

export const chapters = {
  en: [
    'The Opening',
    'Into Orbit',
    'Candlesticks',
    'The Anchor',
    'The High Point',
    'Signatures',
    'Your Rhythm',
    'The Loop',
    'Gravity',
    'After the Exit',
    'Another Path',
    'Your Signature',
  ],
  tr: [
    'Slayt',
    'Yörünge',
    'Mum Şehri',
    'Çıpa',
    'Otuz Basamak',
    'İmzalar',
    'Zaman Bükümü',
    'Döngü',
    'Tümünü Seç',
    'Geri Al Yok',
    'İki Gelecek',
    'Sonraki Blok',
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

// ============================================================================
// Single Shared Native-MSAA Shadow-Mapped WebGL2 Pipeline
// ============================================================================
interface SharedRenderer {
  renderer: THREE.WebGLRenderer
  transitions: TransitionCompositor
  envTexture: THREE.Texture | null
  width: number
  height: number
}

const ACT_TRANSITIONS: TransitionKind[] = [
  TransitionKind.PORTAL_ZOOM,    // 0 -> 1: Orange 3D Studio -> Earth Orbit
  TransitionKind.PORTAL_ZOOM,   // 1 -> 2: Earth Orbit -> Candlestick Metropolis
  TransitionKind.ORIGAMI_FOLD,   // 2 -> 3: Chart folds into the paper boat
  TransitionKind.DAYBREAK_BOKEH, // 3 -> 4: Freed Boat -> Golden-Hour Daylight 30-Step City
  TransitionKind.SOLARI_FLAPS,   // 4 -> 5: Daylight City -> 14x8 Mechanical Flip into Signatures
  TransitionKind.PAPER_SLAM,     // 5 -> 6: Signatures -> Letterpress Slam into Warping Calendar
  TransitionKind.PLASMA_THREAD,  // 6 -> 7: Warping Calendar -> Oscilloscope Laser Thread into Loop
  TransitionKind.PORTAL_ZOOM,    // 7 -> 8: Recursive Loop -> Hyper-Zoom into Solana Star & Dyson Swarm
  TransitionKind.SLIDE_SNAP,     // 8 -> 9: Selected Sun -> PowerPoint Snap into One-Degree No Undo
  TransitionKind.PAPER_TEAR,     // 9 -> 10: No Undo -> 3D Fibrous Paper Tear into Two Futures Oasis!
  TransitionKind.DAYBREAK_BOKEH, // 10 -> 11: Sunlit Oasis -> Celestial Bokeh into Archetype Monument
]

let sharedRenderer: SharedRenderer | null | undefined

function getSharedRenderer(): SharedRenderer | null {
  if (sharedRenderer === null) return null
  if (sharedRenderer) return sharedRenderer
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
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05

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

    sharedRenderer = {
      renderer,
      transitions: new TransitionCompositor(),
      envTexture,
      width: 1280,
      height: 720,
    }
    return sharedRenderer
  } catch {
    sharedRenderer = null
    return null
  }
}

// ============================================================================
// Crisp Procedural Textures (Paper Chart Strip, Apartment Facades, Monolith #30, Word Extrusion)
// ============================================================================

/**
 * Creates a 3D multi-layered extruded word mesh by stacking tightly spaced crisp alpha-tested planes
 * (warm cream front face + deep burnt-sienna extruded depth layers that cast real directional shadows!).
 */
function createExtrudedStudioWordGroup(
  word: string,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackTex: <T extends THREE.Texture>(t: T) => T,
): THREE.Group {
  const cw = 1536
  const ch = 512
  const makeCanvas = (fill: string) => {
    const c = document.createElement('canvas')
    c.width = cw
    c.height = ch
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, cw, ch)
    ctx.fillStyle = fill
    ctx.font = '900 250px "Segoe UI", "Inter", "Arial Black", Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(word, cw * 0.46, ch * 0.54)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    tex.needsUpdate = true
    return trackTex(tex)
  }

  const frontTex = makeCanvas('#fff9ef')
  const sideTex = makeCanvas('#78290f')

  const grp = new THREE.Group()
  const planeGeo = trackGeo(new THREE.PlaneGeometry(13.8, 4.6))
  const sideMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sideTex,
      alphaTest: 0.42,
      roughness: 0.55,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
  )
  const frontMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: frontTex,
      alphaTest: 0.42,
      roughness: 0.32,
      metalness: 0.04,
      emissive: 0x2b1406,
      emissiveIntensity: 0.15,
    }),
  )

  const slices = 22
  const totalDepth = 0.95
  for (let i = 0; i < slices; i++) {
    const isFront = i === slices - 1
    const m = new THREE.Mesh(planeGeo, isFront ? frontMat : sideMat)
    m.position.z = (i / (slices - 1)) * totalDepth
    m.castShadow = i % 3 === 0 || isFront
    m.receiveShadow = isFront
    grp.add(m)
  }
  return grp
}

/**
 * ACT 1: High-res white paper chart strip texture printed with horizontal scale lines & multipliers
 * (matching 03-orbit-200h.jpg).
 */
function createOrbitalPaperStripTexture(
  ins: ReturnType<typeof insights>,
  lang: Language,
  trackTex: <T extends THREE.Texture>(t: T) => T,
): THREE.CanvasTexture {
  const w = 1024
  const h = 2048
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!

  // Crisp sunlit paper gradient with subtle fiber shading
  const grad = ctx.createLinearGradient(0, 0, w, h)
  grad.addColorStop(0, '#f8fafc')
  grad.addColorStop(0.5, '#eef2f6')
  grad.addColorStop(1, '#dde4ec')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  const peak = ins.bestMultiple ?? 0
  const steps = 16
  for (let i = 1; i <= steps; i++) {
    const frac = i / (steps + 0.6)
    const y = h - frac * (h - 90)
    const val = ((peak * i) / steps).toFixed(peak >= 10 ? 0 : 1)

    ctx.strokeStyle = i % 2 === 0 ? '#94a3b8' : '#cbd5e1'
    ctx.lineWidth = i === steps ? 3.5 : 2
    ctx.beginPath()
    ctx.moveTo(64, y)
    ctx.lineTo(w - 64, y)
    ctx.stroke()

    if (i % 2 === 0 || i === steps) {
      ctx.fillStyle = '#64748b'
      ctx.font = `400 ${i === steps ? 46 : 32}px "Segoe UI", Inter, Arial, sans-serif`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'bottom'
      const unit = lang === 'tr' ? 'kat' : '×'
      if(peak>0)ctx.fillText(`${val} ${unit}`, 72, y - 10)
    }
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return trackTex(tex)
}

/**
 * ACT 4: Crisp architectural apartment window grid texture for the 650 daylight city blocks.
 */
function createApartmentFacadeTexture(trackTex: <T extends THREE.Texture>(t: T) => T): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#f2ede4'
  ctx.fillRect(0, 0, 256, 256)

  ctx.fillStyle = '#9aa0a6'
  for (let r = 0; r < 7; r++) {
    for (let col = 0; col < 6; col++) {
      ctx.fillRect(18 + col * 38, 18 + r * 34, 18, 16)
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 4
  tex.needsUpdate = true
  return trackTex(tex)
}

/**
 * ACT 4: Sunlit monolith front face texture with giant crisp printed number (matching '30' in 05-domino-30.jpg).
 */
function createMonolithFaceTexture(
  label: string,
  trackTex: <T extends THREE.Texture>(t: T) => T,
): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 1024
  const ctx = c.getContext('2d')!

  const g = ctx.createLinearGradient(0, 0, 512, 1024)
  g.addColorStop(0, '#f5f2ed')
  g.addColorStop(1, '#ded8cf')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 1024)

  // Subtle architectural concrete panel gridlines
  ctx.strokeStyle = 'rgba(120, 113, 108, 0.14)'
  ctx.lineWidth = 1.5
  for (let x = 64; x < 512; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1024); ctx.stroke()
  }
  for (let y = 64; y < 1024; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke()
  }

  ctx.fillStyle = '#272422'
  ctx.font = '400 170px "Segoe UI", Inter, Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 256, 170)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return trackTex(tex)
}

/**
 * ACT 3: Folded 3D White Origami Paper Boat Geometry (matching 04-cognitive-anchor.jpg!).
 */
function createOrigamiPaperBoatGeometry(): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry()
  // Classic origami paper boat vertices: bow, stern, port/starboard gunwales, keel, and tall central peak sail!
  const bow = [2.65, 0.92, 0.0]
  const stern = [-2.55, 0.78, 0.0]
  const keelF = [1.45, -0.18, 0.0]
  const keelB = [-1.45, -0.18, 0.0]
  const gunFL = [0.95, 0.42, 0.78]
  const gunFR = [0.95, 0.42, -0.78]
  const gunBL = [-0.95, 0.38, 0.78]
  const gunBR = [-0.95, 0.38, -0.78]
  const sailPeak = [-0.15, 1.85, 0.0]
  const sailBaseF = [0.78, 0.25, 0.0]
  const sailBaseB = [-0.92, 0.25, 0.0]
  const sailMidL = [-0.08, 0.35, 0.42]
  const sailMidR = [-0.08, 0.35, -0.42]

  const tris: number[][] = [
    // Starboard outer hull
    bow, keelF, gunFR,
    keelF, keelB, gunFR,
    keelB, gunBR, gunFR,
    stern, gunBR, keelB,
    // Port outer hull
    bow, gunFL, keelF,
    keelF, gunFL, keelB,
    keelB, gunFL, gunBL,
    stern, keelB, gunBL,
    // Inner folded deck flaps
    bow, gunFR, sailBaseF,
    bow, sailBaseF, gunFL,
    stern, sailBaseB, gunBR,
    stern, gunBL, sailBaseB,
    // Tall central origami triangle peak!
    sailPeak, sailBaseF, sailMidR,
    sailPeak, sailMidR, sailBaseB,
    sailPeak, sailMidL, sailBaseF,
    sailPeak, sailBaseB, sailMidL,
  ]

  const pos: number[] = []
  for (const v of tris) pos.push(v[0], v[1], v[2])
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geom.computeVertexNormals()
  return geom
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
    return new THREE.Vector3(r * Math.cos(2 * u), r * Math.sin(2 * u), 1.52 * Math.sin(lobes * u + phase))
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
    tangent.subVectors(center(u + 0.002), center(u - 0.002)).normalize()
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
      indices.push(a, b, d, b, c, d)
    }
  }

  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geom.setIndex(indices)
  geom.computeVertexNormals()
  return geom
}

// ============================================================================
// 12-Act Multi-Biome CinemaEngine
// ============================================================================
export class CinemaEngine {
  private readonly profile: WalletProfile
  private readonly lang: Language
  private readonly hide: boolean
  private readonly model: ArtModel
  private readonly ins: ReturnType<typeof insights>
  private readonly logo: HTMLImageElement
  public readonly ready: Promise<void>

  private camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 600)
  private geometries: THREE.BufferGeometry[] = []
  private materials: THREE.Material[] = []
  private textures: THREE.Texture[] = []
  private timeUniforms: { value: number }[] = []
  private aspectUniforms: { value: number }[] = []

  // Isolated per-biome scenes (zero fog/light/shadow cross-contamination!)
  private s0Studio = new THREE.Scene()
  private s1Orbit = new THREE.Scene()
  private s2Canyon = new THREE.Scene()
  private s3Anchor = new THREE.Scene()
  private s4Daylight = new THREE.Scene()
  private s5Swarm = new THREE.Scene()
  private s7Loop = new THREE.Scene()
  private s8Solar = new THREE.Scene()
  private s9NoUndo = new THREE.Scene()
  private s10Ruins = new THREE.Scene()
  private s10Oasis = new THREE.Scene()
  private s11Monument = new THREE.Scene()

  // Animated handles
  private extrudedWordGrp?: THREE.Group
  private studioOrb?: THREE.Mesh
  private orbitalBackdropMat?: THREE.ShaderMaterial
  private canyonCandles: { grp: THREE.Group; delay: number }[] = []
  private waterlineMat?: THREE.ShaderMaterial
  private boatGroup = new THREE.Group()
  private upperChainGroup = new THREE.Group()
  private lowerAnchorGroup = new THREE.Group()
  private brokenLinks: THREE.Mesh[] = []
  private dominoSteps: THREE.Mesh[] = []
  private genesisCrystal?: THREE.Mesh
  private loopRings: THREE.Mesh[] = []
  private loopOrbitMesh?: THREE.InstancedMesh
  private solarSwarmGroup = new THREE.Group()
  private solarStar?: THREE.Mesh
  private aimBeamA?: THREE.ShaderMaterial
  private aimBeamB?: THREE.ShaderMaterial
  private oasisSailboats: { grp: THREE.Group; baseX: number; baseZ: number; speed: number }[] = []
  private monumentGroup = new THREE.Group()
  private astroOuter?: THREE.Mesh
  private astroInner?: THREE.Mesh

  private disposed = false
  private signatureExtent=10
  private splitOverride: number | null = null
  public setSplitOverride(value:number|null){this.splitOverride=value===null?null:clamp(value,.02,.98)}

  constructor(p: WalletProfile, lang: Language, hide: boolean, logo: HTMLImageElement) {
    this.profile = p
    this.lang = lang
    this.hide = hide
    this.ins = insights(p)
    this.model = modelFor(p)
    this.logo = logo

    this.buildAllWorlds()
    this.ready = Promise.all([
      document.fonts.load('24px "Instrument Serif"', 'İlk ışık'),
      document.fonts.load('20px "IBM Plex Mono"', 'Örnek'),
      logo.complete ? Promise.resolve() : logo.decode().catch(() => {}),
      this.loadPlates(),
    ]).then(async () => {
      // Compile and upload every chapter before playback to avoid first-transition stalls.
      const scratch=document.createElement('canvas');scratch.width=480;scratch.height=270
      const context=scratch.getContext('2d')!
      for(let scene=0;scene<SCENE_COUNT;scene++){
        if(this.disposed)return
        this.renderSingleAct(context,480,270,scene,.5,false,{x:0,y:0})
        await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
      }
    })
  }

  private async loadPlates(){
    const loader=new THREE.TextureLoader()
    await Promise.all([
      loader.loadAsync('/film/ocean-dawn.webp').then(texture=>{
        if(this.disposed){texture.dispose();return}texture.colorSpace=THREE.SRGBColorSpace;this.trackTex(texture)
        this.s3Anchor.children.filter(x=>x instanceof THREE.Mesh&&x.material===this.waterlineMat).forEach(x=>this.s3Anchor.remove(x))
        this.s3Anchor.add(this.makeFullScreenQuad(this.trackMat(plateMaterial(texture,'ocean'))))
      }).catch(()=>{}),
      loader.loadAsync('/film/coastal-futures.webp').then(texture=>{
        if(this.disposed){texture.dispose();return}texture.colorSpace=THREE.SRGBColorSpace;this.trackTex(texture)
        this.s10Oasis.clear();this.s10Ruins.clear()
        this.s10Oasis.add(this.makeFullScreenQuad(this.trackMat(plateMaterial(texture,'bay'))))
        this.s10Ruins.add(this.makeFullScreenQuad(this.trackMat(plateMaterial(texture,'bay',true))))
      }).catch(()=>{}),
    ])
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g)
    return g
  }
  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m)
    if (m instanceof THREE.ShaderMaterial) {
      if (m.uniforms?.uTime) this.timeUniforms.push(m.uniforms.uTime)
      if (m.uniforms?.uAspect) this.aspectUniforms.push(m.uniforms.uAspect)
    }
    return m
  }
  private trackTex<T extends THREE.Texture>(t: T): T {
    this.textures.push(t)
    return t
  }

  private makeFullScreenQuad(mat: THREE.ShaderMaterial): THREE.Mesh {
    const q = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(2, 2)), mat)
    q.frustumCulled = false
    q.renderOrder = -100
    return q
  }

  private buildStarfield(count: number, radiusSpread: number): THREE.Points {
    const seed = hash(this.profile.address)
    const pos = new Float32Array(count * 3)
    const col = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (fraction(seed, i * 3 + 11) - 0.5) * radiusSpread
      pos[i * 3 + 1] = (fraction(seed, i * 3 + 12) - 0.5) * (radiusSpread * 0.65)
      pos[i * 3 + 2] = -12 - fraction(seed, i * 3 + 13) * 140
      const warm = fraction(seed, i + 99) > 0.5
      col[i * 3] = warm ? 1.0 : 0.75
      col[i * 3 + 1] = warm ? 0.93 : 0.88
      col[i * 3 + 2] = warm ? 0.82 : 1.0
    }
    const geo = this.trackGeo(new THREE.BufferGeometry())
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return new THREE.Points(
      geo,
      this.trackMat(
        new THREE.PointsMaterial({
          size: 0.28,
          vertexColors: true,
          transparent: true,
          opacity: 0.82,
        }),
      ),
    )
  }

  private buildAllWorlds(): void {
    const seed = hash(this.profile.address)
    const dummy = new THREE.Object3D()

    // =========================================================================
    // ACT 0 (0.82..1.00): WARM ORANGE STUDIO 3D EXTRUDED WORD (02-better-3d.jpg)
    // =========================================================================
    this.s0Studio.background = new THREE.Color(0xf39237)
    this.s0Studio.add(new THREE.AmbientLight(0xffe2c4, 1.35))
    const studioSun = new THREE.DirectionalLight(0xfff7ed, 2.5)
    studioSun.position.set(-7, 9, 11)
    studioSun.castShadow = true
    studioSun.shadow.mapSize.set(2048, 2048)
    studioSun.shadow.camera.left = -12
    studioSun.shadow.camera.right = 12
    studioSun.shadow.camera.top = 8
    studioSun.shadow.camera.bottom = -8
    studioSun.shadow.bias = -0.0005
    this.s0Studio.add(studioSun)

    const studioBackdrop = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(44, 28)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf39237, roughness: 0.88, metalness: 0.0 })),
    )
    studioBackdrop.position.z = -0.15
    studioBackdrop.receiveShadow = true
    this.s0Studio.add(studioBackdrop)

    this.extrudedWordGrp = createExtrudedStudioWordGroup(
      this.lang === 'tr' ? 'DAHA İYİ.' : 'BETTER.',
      g => this.trackGeo(g),
      m => this.trackMat(m),
      t => this.trackTex(t),
    )
    this.extrudedWordGrp.rotation.z = -0.045
    this.s0Studio.add(this.extrudedWordGrp)

    // Floating cerulean gradient circle in top-right of selection box (matching 02-better-3d.jpg!)
    const orbCanvas = document.createElement('canvas')
    orbCanvas.width = 128
    orbCanvas.height = 128
    const octx = orbCanvas.getContext('2d')!
    const og = octx.createLinearGradient(0, 0, 100, 128)
    og.addColorStop(0, '#5a9be8')
    og.addColorStop(1, '#98bcf2')
    octx.fillStyle = og
    octx.fillRect(0, 0, 128, 128)
    const orbTex = this.trackTex(new THREE.CanvasTexture(orbCanvas))
    orbTex.colorSpace = THREE.SRGBColorSpace
    this.studioOrb = new THREE.Mesh(
      this.trackGeo(new THREE.CircleGeometry(1.18, 64)),
      this.trackMat(new THREE.MeshBasicMaterial({ map: orbTex, transparent: true, opacity: 0.94 })),
    )
    this.studioOrb.position.set(3.85, 1.05, 1.05)
    this.s0Studio.add(this.studioOrb)

    // =========================================================================
    // ACT 1: ORBITAL CANDLESTICK PAPER TOWER ABOVE EARTH (03-orbit-200h.jpg)
    // =========================================================================
    this.orbitalBackdropMat = this.trackMat(createOrbitalEarthBackdropMaterial())
    this.s1Orbit.add(this.makeFullScreenQuad(this.orbitalBackdropMat))
    this.s1Orbit.add(new THREE.AmbientLight(0xdbeafe, 1.15))
    const orbitSun = new THREE.DirectionalLight(0xfffbeb, 2.4)
    orbitSun.position.set(-10, 18, 14)
    orbitSun.castShadow = true
    orbitSun.shadow.mapSize.set(2048, 2048)
    orbitSun.shadow.camera.left = -15
    orbitSun.shadow.camera.right = 15
    orbitSun.shadow.camera.top = 35
    orbitSun.shadow.camera.bottom = -35
    this.s1Orbit.add(orbitSun)

    // Colossal foreshortened white paper chart strip rising from Earth into orbit!
    // Camera sits right near its upper edge looking down so perspective flares the top wide & tapers the base to a point!
    const paperTex = createOrbitalPaperStripTexture(this.ins, this.lang, t => this.trackTex(t))
    const paperGroup = new THREE.Group()
    paperGroup.position.set(5.5, 0.0, 0.0)
    paperGroup.rotation.x = -0.92
    paperGroup.rotation.z = -0.14

    const paperStrip = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(10.6, 56, 0.08)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          map: paperTex,
          roughness: 0.62,
          metalness: 0.02,
        }),
      ),
    )
    paperStrip.receiveShadow = true
    paperGroup.add(paperStrip)

    // Crisp 3D scarlet/emerald candlestick segments climbing the right edge of the paper monolith!
    const barRedMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3, emissive: 0x450a0a, emissiveIntensity: 0.25 }))
    const barGreenMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.3, emissive: 0x064e3b, emissiveIntensity: 0.25 }))
    for (let b = 0; b < Math.min(18,this.profile.trades.length); b++) {
      const bf = b / 17
      const by = -26 + Math.pow(bf, 1.25) * 51.0
      const bh = 0.45 + Math.min(2.35,Math.abs(Math.log2(Math.max(.01,this.profile.trades[b].exitPrice/Math.max(1e-12,this.profile.trades[b].entryPrice)))))
      const bx = 4.45 - (1 - bf) * 0.45
      const isUp = this.profile.trades[b].exitPrice >= this.profile.trades[b].entryPrice
      const seg = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.12, 0.12, bh, 12)),
        isUp ? barGreenMat : barRedMat,
      )
      seg.position.set(bx, by, 0.14)
      seg.rotation.z = -0.14
      seg.castShadow = true
      paperGroup.add(seg)

      if (b === 17) {
        const tip = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.26, 16, 14)), barRedMat)
        tip.position.set(bx + 0.15, by + bh * 0.5, 0.16)
        tip.castShadow = true
        paperGroup.add(tip)
      }
    }
    this.s1Orbit.add(paperGroup)

    // =========================================================================
    // ACT 2: CANDLESTICK METROPOLIS (SOLANA GREEN & RED SKYSCRAPER CANYON)
    // =========================================================================
    this.s2Canyon.background = new THREE.Color(0x060913)
    this.s2Canyon.fog = new THREE.FogExp2(0x060913, 0.014)
    this.s2Canyon.add(this.buildStarfield(900, 120))
    this.s2Canyon.add(new THREE.AmbientLight(0x94a3b8, 0.7))
    const canyonKey = new THREE.DirectionalLight(0xe2e8f0, 1.8)
    canyonKey.position.set(14, 28, 18)
    this.s2Canyon.add(canyonKey)

    const canyonFloor = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(110, 130)),
      this.trackMat(createWetStreetMaterial()),
    )
    canyonFloor.rotation.x = -Math.PI / 2
    canyonFloor.position.y = -7.5
    this.s2Canyon.add(canyonFloor)

    // Floating optical DoF bokeh embers drifting up between the candlestick skyscrapers!
    const emberPos = new Float32Array(280 * 3)
    for (let e = 0; e < 280; e++) {
      emberPos[e * 3] = (fraction(seed, e * 3 + 910) - 0.5) * 34
      emberPos[e * 3 + 1] = -6.5 + fraction(seed, e * 3 + 911) * 20
      emberPos[e * 3 + 2] = 24 - fraction(seed, e * 3 + 912) * 58
    }
    const emberGeo = this.trackGeo(new THREE.BufferGeometry())
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3))
    this.s2Canyon.add(new THREE.Points(emberGeo, this.trackMat(createDofBokehMaterial(0x34d399, 26.0))))

    const greenMat = this.trackMat(new THREE.MeshPhysicalMaterial({color:0x4d9d89,roughness:.24,metalness:.45,clearcoat:.8}))
    const redMat = this.trackMat(new THREE.MeshPhysicalMaterial({color:0xc47763,roughness:.24,metalness:.45,clearcoat:.8}))
    const unitBox = this.trackGeo(new THREE.BoxGeometry(1, 1, 1))
    const unitWick = this.trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 1, 6))
    const greenWick = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399 }))
    const redWick = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf87171 }))

    const backdropMat=this.trackMat(new THREE.MeshStandardMaterial({color:0x263e43,roughness:.42,metalness:.38}))
    const instGreen = new THREE.InstancedMesh(unitBox, backdropMat, 96)
    const instRed = new THREE.InstancedMesh(unitBox, backdropMat, 96)
    let ig = 0, ir = 0
    for (let k = 0; k < 192; k++) {
      const side = k % 2 === 0 ? -1 : 1
      const lane = Math.floor(k / 2)
      const x = side * (6.8 + (lane % 4) * 3.5 + fraction(seed, k + 7000) * 1.2)
      const pz = 24 - Math.floor(lane / 4) * 3.0
      const h = 3.2 + fraction(seed, k + 7200) * 15.5
      dummy.position.set(x, -7.5 + h * 0.5, pz)
      dummy.scale.set(1.15, h, 1.15)
      dummy.updateMatrix()
      if (fraction(seed, k + 7400) > 0.44 && ig < 96) instGreen.setMatrixAt(ig++, dummy.matrix)
      else if (ir < 96) instRed.setMatrixAt(ir++, dummy.matrix)
      else instGreen.setMatrixAt(ig++, dummy.matrix)
    }
    instGreen.count = ig; instRed.count = ir
    instGreen.instanceMatrix.needsUpdate = true
    instRed.instanceMatrix.needsUpdate = true
    this.s2Canyon.add(instGreen, instRed)

    const realTrades = this.profile.trades.filter(t => t.entryPrice > 0 && t.amount > 0).slice(0, 14)
    const heroTotal = realTrades.length
    for (let idx = 0; idx < heroTotal; idx++) {
      const trd = realTrades[idx]
      const isG = trd ? trd.exitPrice >= trd.entryPrice : idx % 3 !== 2
      const mult = trd
        ? isG ? trd.exitPrice / trd.entryPrice : trd.entryPrice / Math.max(1e-9, trd.exitPrice)
        : 2.0 + fraction(seed, idx + 7600) * 3.4
      const height = 3.8 + Math.min(13.5, Math.log2(1 + mult) * 3.2)
      const wickH = height * 1.26
      const x = (idx % 2 === 0 ? -1 : 1) * (2.6 + (idx % 3) * 1.3)
      const pz = 16 - idx * 3.4

      const grp = new THREE.Group()
      grp.position.set(x, -7.5, pz)
      const body = new THREE.Mesh(unitBox, isG ? greenMat : redMat)
      body.scale.set(1.3, height, 1.3)
      body.position.y = height * 0.5
      grp.add(body)
      const wick = new THREE.Mesh(unitWick, isG ? greenWick : redWick)
      wick.scale.set(1, wickH, 1)
      wick.position.y = wickH * 0.5
      grp.add(wick)
      this.s2Canyon.add(grp)
      this.canyonCandles.push({ grp, delay: idx * 0.025 })
    }

    // =========================================================================
    // ACT 3: SPLIT-WATERLINE ORIGAMI PAPER BOAT & IRON ANCHOR (04-cognitive-anchor.jpg)
    // =========================================================================
    this.waterlineMat = this.trackMat(createSplitWaterlineMaterial())
    this.s3Anchor.add(this.makeFullScreenQuad(this.waterlineMat))
    this.s3Anchor.add(new THREE.AmbientLight(0x88c9bf, 1.15))
    const boatSun = new THREE.DirectionalLight(0xfff1d0, 2.2)
    boatSun.position.set(-6, 8, 6)
    this.s3Anchor.add(boatSun)
    const underwaterFill = new THREE.PointLight(0x2dd4bf, 12, 28, 1.2)
    underwaterFill.position.set(1.5, 0.5, 4)
    this.s3Anchor.add(underwaterFill)

    const boatGeo = this.trackGeo(createOrigamiPaperBoatGeometry())
    const paperBoatMat = this.trackMat(createOrigamiPaperMaterial())
    const paperBoatMesh = new THREE.Mesh(boatGeo, paperBoatMat)
    paperBoatMesh.scale.setScalar(0.92)
    this.boatGroup.add(paperBoatMesh)
    // Positioned naturally IN the 0.615 waterline swell with generous sunset sky headroom above its peak!
    this.boatGroup.position.set(2.45, 1.18, 0)
    this.boatGroup.rotation.y = 0.24
    this.s3Anchor.add(this.boatGroup)

    // Mathematically Interlocked Catenary 3D Iron Chain + Admiralty Ship's Anchor!
    const ironMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x163836,
        roughness: 0.42,
        metalness: 0.82,
      }),
    )
    const linkGeo = this.trackGeo(new THREE.TorusGeometry(0.195, 0.052, 14, 28))
    const chainCount = 17
    const catenaryPoint = (u: number): THREE.Vector3 => {
      // Smooth hanging catenary from boat submerged keel (1.92, 1.05) to anchor shackle (0.52, -2.75)
      // Keeps the entire Admiralty anchor fluke & crown 100% visible above the bottom frame!
      const x = 1.92 + (0.52 - 1.92) * Math.pow(u, 0.85)
      const y = 1.05 - 3.80 * u - 0.28 * Math.sin(u * Math.PI)
      return new THREE.Vector3(x, y, 0)
    }

    const upVec = new THREE.Vector3(0, 1, 0)
    for (let lk = 0; lk < chainCount; lk++) {
      const u = lk / (chainCount - 1)
      const p0 = catenaryPoint(u)
      const pPrev = catenaryPoint(Math.max(0, u - 0.02))
      const pNext = catenaryPoint(Math.min(1, u + 0.02))
      const tangent = pNext.clone().sub(pPrev).normalize()

      const link = new THREE.Mesh(linkGeo, ironMat)
      link.scale.set(0.90, 1.42, 0.90)
      link.position.copy(p0)

      // Align torus major axis with local chain tangent and alternate 90° twist so every link interlocks!
      const qAlign = new THREE.Quaternion().setFromUnitVectors(upVec, tangent)
      const qTwist = new THREE.Quaternion().setFromAxisAngle(tangent, lk % 2 === 0 ? 0.25 : Math.PI * 0.5 + 0.25)
      link.quaternion.multiplyQuaternions(qTwist, qAlign)

      if (lk < 6) {
        link.position.sub(new THREE.Vector3(1.92, 1.05, 0))
        this.upperChainGroup.add(link)
      } else if (lk === 6) {
        link.userData.restPos = p0.clone()
        link.userData.restQuat = link.quaternion.clone()
        this.s3Anchor.add(link)
        this.brokenLinks.push(link)
      } else {
        this.lowerAnchorGroup.add(link)
      }
    }
    this.upperChainGroup.position.set(1.92, 1.05, 0)

    // Sculpted 3D Admiralty Anchor interlocked cleanly onto link #16 and 100% visible in frame!
    const anchorRig = new THREE.Group()
    anchorRig.position.set(0.38, -3.55, 0)
    anchorRig.rotation.z = -0.26
    // Shank
    const shank = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.10, 0.13, 2.5, 12)), ironMat)
    anchorRig.add(shank)
    // Cross stock bar near top
    const stock = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 1.85, 10)), ironMat)
    stock.rotation.z = Math.PI * 0.5
    stock.position.y = 0.78
    anchorRig.add(stock)
    for (const sx of [-0.95, 0.95]) {
      const ball = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.13, 12, 10)), ironMat)
      ball.position.set(sx, 0.78, 0)
      anchorRig.add(ball)
    }
    // Curved bottom fluke arm (half torus)
    const armArc = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.95, 0.11, 10, 28, Math.PI)), ironMat)
    armArc.rotation.z = Math.PI
    armArc.position.y = -0.45
    anchorRig.add(armArc)
    // Pointed fluke blades
    for (const fx of [-0.95, 0.95]) {
      const blade = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.28, 0.58, 4)), ironMat)
      blade.position.set(fx, -0.32, 0)
      blade.rotation.z = fx < 0 ? 0.35 : -0.35
      anchorRig.add(blade)
    }
    this.lowerAnchorGroup.add(anchorRig)
    this.s3Anchor.add(this.upperChainGroup, this.lowerAnchorGroup)

    // Underwater drifting turquoise bioluminescent / plankton bokeh motes
    const plankPos = new Float32Array(220 * 3)
    for (let k = 0; k < 220; k++) {
      plankPos[k * 3] = (fraction(seed, k * 3 + 1700) - 0.5) * 18
      plankPos[k * 3 + 1] = -5.5 + fraction(seed, k * 3 + 1701) * 6.8
      plankPos[k * 3 + 2] = (fraction(seed, k * 3 + 1702) - 0.5) * 8
    }
    const plankGeo = this.trackGeo(new THREE.BufferGeometry())
    plankGeo.setAttribute('position', new THREE.BufferAttribute(plankPos, 3))
    this.s3Anchor.add(new THREE.Points(plankGeo, this.trackMat(createDofBokehMaterial(0x5eead4, 20.0))))

    // =========================================================================
    // ACT 4: THIRTY STEPS — GOLDEN-HOUR DAYLIGHT CITY & MONOLITH (05-domino-30.jpg)
    // =========================================================================
    this.s4Daylight.add(this.makeFullScreenQuad(this.trackMat(createDaylightSkyMaterial())))
    this.s4Daylight.fog = new THREE.Fog(0xe4d7c4, 48, 175)
    this.s4Daylight.add(new THREE.HemisphereLight(0xdce8f5, 0xc7b299, 1.05))

    const daySun = new THREE.DirectionalLight(0xfff3dc, 2.35)
    daySun.position.set(-28, 36, 24)
    daySun.castShadow = true
    daySun.shadow.mapSize.set(2048, 2048)
    daySun.shadow.camera.near = 5
    daySun.shadow.camera.far = 150
    daySun.shadow.camera.left = -45
    daySun.shadow.camera.right = 45
    daySun.shadow.camera.top = 45
    daySun.shadow.camera.bottom = -25
    daySun.shadow.bias = -0.0004
    this.s4Daylight.add(daySun)

    // Sunlit ground plane
    const cityGround = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(280, 240)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0xcfc7bc, roughness: 0.92 })),
    )
    cityGround.rotation.x = -Math.PI / 2
    cityGround.position.y = 0
    cityGround.receiveShadow = true
    this.s4Daylight.add(cityGround)

    // 8-Octave Ridged FBM Displaced Mountain Range along the horizon (NO low-poly pyramid cones!)
    const mtnGeo = this.trackGeo(new THREE.PlaneGeometry(240, 56, 192, 64))
    mtnGeo.rotateX(-Math.PI / 2)
    const mtnMesh = new THREE.Mesh(mtnGeo, this.trackMat(createRidgedMountainMaterial()))
    mtnMesh.position.set(0, -0.2, -70)
    this.s4Daylight.add(mtnMesh)

    // 620 Instanced sunlit white & terracotta buildings with world-space fwidth() windows (ZERO UV stretch, ZERO roof windows!)
    const aptGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1))
    const aptMat = this.trackMat(createDaylightCityBuildingMaterial())
    const aptMesh = new THREE.InstancedMesh(aptGeo, aptMat, 620)
    const cCol = new THREE.Color()
    let ai = 0
    for (let gx = 0; gx < 28; gx++) {
      for (let gz = 0; gz < 22; gz++) {
        if (ai >= 620) break
        const px = -36 + gx * 2.7 + (fraction(seed, ai + 4100) - 0.5) * 0.6
        const pz = 22 - gz * 2.8
        // Leave clear central avenue & foreground for the domino cascade & Monolith #30!
        if (px > -12 && px < 11 && pz > -24 && pz < 6) continue
        if (pz > 13.5 && px < 8) continue
        const isSkyscraperCluster = px > 13.5 && pz < -5 && pz > -32
        const bh = isSkyscraperCluster
          ? 4.2 + fraction(seed, ai + 4300) * 14.5
          : 0.9 + fraction(seed, ai + 4300) * 2.1
        const bw = 1.3 + fraction(seed, ai + 4500) * 0.85
        const bd = 1.3 + fraction(seed, ai + 4600) * 0.85
        dummy.position.set(px, bh * 0.5, pz)
        dummy.scale.set(bw, bh, bd)
        dummy.updateMatrix()
        aptMesh.setMatrixAt(ai, dummy.matrix)

        // Occasional warm terracotta accent apartment blocks (matching 05-domino-30.jpg!)
        const pick = fraction(seed, ai + 4800)
        if (!isSkyscraperCluster && pick > 0.95) cCol.setHex(0xd9481c)
        else if (isSkyscraperCluster) cCol.setHex(0xe4e2dc)
        else cCol.setHex(0xf4f0e8)
        aptMesh.setColorAt(ai, cCol)
        ai++
      }
    }
    aptMesh.count = ai
    aptMesh.instanceMatrix.needsUpdate = true
    if (aptMesh.instanceColor) aptMesh.instanceColor.needsUpdate = true
    this.s4Daylight.add(aptMesh)

    // Tall Burj-like tiered spire on the right skyline for scale contrast
    const spireMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xd8dde4, roughness: 0.6 }))
    for (let tier = 0; tier < 5; tier++) {
      const th = 20.5 - tier * 3.3
      const tw = 0.35 + tier * 0.42
      const sPart = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(tw, th, tw)), spireMat)
      sPart.position.set(22.5, th * 0.5, -18)
      this.s4Daylight.add(sPart)
    }

    // 18 Distinct Non-Overlapping Exponential Domino Slabs leaning cleanly toward Monolith #30!
    const slabMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xebe5dc, roughness: 0.65 }))
    let curDomX = -13.5
    let curDomZ = 1.8
    for (let d = 0; d < 18; d++) {
      const f = d / 17
      const sh = 0.42 * Math.pow(1.23, d)
      const sw = 0.38 + Math.pow(f, 1.65) * 4.4
      const st = 0.08 + Math.pow(f, 1.7) * 0.55
      const stepDist = 0.36 + sh * 0.115
      curDomX += stepDist * 0.78
      curDomZ -= stepDist * 0.84

      const slab = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(st, sh, sw).translate(0,sh/2,0)), slabMat)
      slab.position.set(curDomX, st*.16, curDomZ)
      slab.rotation.z = -0.32 * (1 - f * 0.12)
      slab.rotation.y = 0.38
      slab.castShadow = true
      this.s4Daylight.add(slab)
      this.dominoSteps.push(slab)
    }

    // Colossal Upright Hero Monolith #30 (receiveShadow = false prevents sawtooth shadow pixels across '8.0×'!)
    const monoText = this.ins.bestMultiple !== null ? `${this.ins.bestMultiple.toFixed(1)}×` : '—'
    const monoFrontTex = createMonolithFaceTexture(monoText, t => this.trackTex(t))
    const monoSideMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xfbf9f5, roughness: 0.58 }))
    const monoFaceMat = this.trackMat(new THREE.MeshStandardMaterial({ map: monoFrontTex, roughness: 0.58 }))
    const heroMonolith = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(6.8, 17.8, 2.2)),
      [monoSideMat, monoSideMat, monoSideMat, monoSideMat, monoFaceMat, monoSideMat],
    )
    heroMonolith.position.set(4.5, 8.9, -12.8)
    heroMonolith.rotation.y = -0.34
    heroMonolith.castShadow = true
    heroMonolith.receiveShadow = false
    this.s4Daylight.add(heroMonolith)

    // =========================================================================
    // ACT 5: A COUNTRY OF SIGNATURES (1 GENESIS BLOCK -> 2,500 VALIDATOR CITY)
    // =========================================================================
    this.s5Swarm.background = new THREE.Color(0x060812)
    this.s5Swarm.fog = new THREE.FogExp2(0x060812, 0.011)
    this.s5Swarm.add(this.buildStarfield(900, 140))
    this.s5Swarm.add(new THREE.AmbientLight(0x94a3b8, 0.7))
    const swarmSun = new THREE.DirectionalLight(0xe2e8f0, 2.1)
    swarmSun.position.set(16, 30, 20)
    this.s5Swarm.add(swarmSun)

    this.genesisCrystal = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.5, 1.5, 1.5)),
      this.trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x10b981,
          emissive: 0x065f46,
          emissiveIntensity: 0.9,
          roughness: 0.14,
          metalness: 0.25,
          clearcoat: 1.0,
        }),
      ),
    )
    this.genesisCrystal.position.set(0, -.5, 0)
    this.s5Swarm.add(this.genesisCrystal)

    const signatureCount=Math.min(2500,Math.max(0,this.profile.txCount??0))
    const gridN = Math.max(1,Math.ceil(Math.sqrt(signatureCount)))
    this.signatureExtent=Math.max(8,gridN*1.45)
    const blockGeo = this.trackGeo(new THREE.BoxGeometry(0.95, 1, 0.95))
    const blockMat = this.trackMat(new THREE.MeshStandardMaterial({color:0xd8e8db,roughness:.28,metalness:.25,emissive:0x234e45,emissiveIntensity:.28}))
    const cityBlocks = new THREE.InstancedMesh(blockGeo, blockMat, gridN * gridN)
    let bi = 0
    for (let gx = 0; gx < gridN; gx++) {
      for (let gz = 0; gz < gridN; gz++) {
        if(bi>=signatureCount)continue
        const px = (gx - gridN * 0.5) * 2.35
        const pz = (gz - gridN * 0.5) * 2.35
        const dist = Math.hypot(px, pz)
        const bh = dist < 3.2 ? 1.2 : 1.6
        dummy.position.set(px, -3 + bh * 0.5, pz)
        dummy.scale.set(1, bh, 1)
        dummy.updateMatrix()
        cityBlocks.setMatrixAt(bi, dummy.matrix)
        const pk = fraction(seed, bi + 4000)
        if (pk < 0.2) cCol.setHex(0x6c9f8e)
        else if (pk < 0.36) cCol.setHex(0xb8a58d)
        else if (pk < 0.46) cCol.setHex(0x8aacc3)
        else cCol.setHex(0xbdcfc4)
        cityBlocks.setColorAt(bi, cCol)
        bi++
      }
    }
    cityBlocks.instanceMatrix.needsUpdate = true
    cityBlocks.count=Math.max(0,signatureCount-1)
    this.genesisCrystal.visible=signatureCount>0
    if (cityBlocks.instanceColor) cityBlocks.instanceColor.needsUpdate = true
    this.s5Swarm.add(cityBlocks)
    const signatureFloor=new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(this.signatureExtent*1.15,this.signatureExtent*1.15,.3,96)),this.trackMat(new THREE.MeshStandardMaterial({color:0x102c2d,roughness:.25,metalness:.5})))
    signatureFloor.position.set(-1,-3.2,-1);this.s5Swarm.add(signatureFloor)

    // =========================================================================
    // ACT 7: THE RECURSIVE LOOP (FLYWHEEL RINGS + ON-CHAIN WAVEFORM)
    // =========================================================================
    this.s7Loop.background = new THREE.Color(0x06080f)
    this.s7Loop.add(this.buildStarfield(800, 120))
    this.s7Loop.add(new THREE.AmbientLight(0xcbd5e1, 0.8))

    const pulsePts: THREE.Vector3[] = []
    const durations=this.profile.trades.map(t=>Math.max(0,(t.exitAt-t.entryAt)/86400))
    const maxHold=Math.max(1,...durations)
    durations.forEach((hold,index)=>pulsePts.push(new THREE.Vector3((index/Math.max(1,durations.length-1)-.5)*22,hold/maxHold*5-2,0)))
    if(pulsePts.length>1)this.s7Loop.add(new THREE.Mesh(
      this.trackGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pulsePts),128,.07,10,false)),
      this.trackMat(new THREE.MeshStandardMaterial({color:0xdfd2b3,emissive:0x9e7c40,emissiveIntensity:.25,metalness:.65,roughness:.25}))))
    const loopKey=new THREE.DirectionalLight(0xf5e3b9,3);loopKey.position.set(8,12,18);this.s7Loop.add(loopKey)
    const titaniumMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xc5b894, metalness: 0.72, roughness: 0.26 }))
    ;[4.2, 6.8, 9.5, 12.0].forEach((pr, idx) => {
      const ring = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(pr, idx % 2 === 0 ? 0.11 : 0.085, 12, 80)),
        titaniumMat,
      )
      ring.rotation.set(idx * 0.45, idx * 0.65, 0)
      this.s7Loop.add(ring)
      this.loopRings.push(ring)
    })

    const pktGeo = this.trackGeo(new THREE.BoxGeometry(0.15, 0.15, 0.44))
    const pktMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399 }))
    this.loopOrbitMesh = new THREE.InstancedMesh(pktGeo, pktMat, 600)
    for (let i = 0; i < 600; i++) {
      const a = (i / 600) * TAU
      const rad = 4.2 + (i % 4) * 2.6 + (fraction(seed, i + 9000) - 0.5) * 0.4
      dummy.position.set(Math.cos(a) * rad, Math.sin(a) * rad, (fraction(seed, i + 9600) - 0.5) * 2.8)
      dummy.rotation.set(0, 0, a)
      dummy.scale.setScalar(1)
      dummy.updateMatrix()
      this.loopOrbitMesh.setMatrixAt(i, dummy.matrix)
    }
    this.loopOrbitMesh.instanceMatrix.needsUpdate = true
    this.loopOrbitMesh.visible=false
    this.s7Loop.add(this.loopOrbitMesh)

    // =========================================================================
    // ACT 8: SELECT ALL — BLAZING SOLAR STAR & DYSON SWARM (06-select-all-sun.jpg)
    // =========================================================================
    this.s8Solar.background = new THREE.Color(0x060504)
    this.s8Solar.add(this.buildStarfield(950, 140))
    this.s8Solar.add(new THREE.AmbientLight(0xffedd5, 0.45))

    const starPos = new THREE.Vector3(3.9, -0.1, 0)
    const starLight = new THREE.PointLight(0xffb74d, 48, 80, 1.1)
    starLight.position.copy(starPos)
    this.s8Solar.add(starLight)

    // Volumetric radial corona god-rays quad behind star
    const coronaQuad = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(24, 24)),
      this.trackMat(createCoronaRaysMaterial()),
    )
    coronaQuad.position.set(starPos.x, starPos.y, -2.5)
    this.s8Solar.add(coronaQuad)

    this.solarStar = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(3.25, 64, 48)),
      this.trackMat(createSolarStarMaterial()),
    )
    this.solarStar.position.copy(starPos)
    this.s8Solar.add(this.solarStar)

    // 3,200 Instanced Dyson-Swarm Collector Tiles spiraling in sweeping ribbons around the star!
    const tileGeo = this.trackGeo(new THREE.BoxGeometry(0.16, 0.12, 0.03))
    const tileMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.25,
        metalness: 0.85,
      }),
    )
    const swarmMesh = new THREE.InstancedMesh(tileGeo, tileMat, 3200)
    for (let i = 0; i < 3200; i++) {
      const band = i % 5
      const u = (i / 3200) * TAU * 1.35 - 1.1
      const rad = 4.2 + band * 0.55 + (fraction(seed, i + 12000) - 0.5) * 0.42
      const tiltA = 0.26 + band * 0.11
      const lx = Math.cos(u) * rad * 1.18
      const lz = Math.sin(u) * rad
      const ly = Math.sin(u * 1.05 + band * 0.45) * (1.05 + band * 0.30) + lx * Math.sin(tiltA) * 0.52

      dummy.position.set(starPos.x + lx, starPos.y + ly, starPos.z + lz)
      dummy.lookAt(starPos)
      const sc = 0.65 + fraction(seed, i + 15000) * 0.85
      dummy.scale.set(sc, sc, 1)
      dummy.updateMatrix()
      swarmMesh.setMatrixAt(i, dummy.matrix)

      const cp = fraction(seed, i + 18000)
      if (cp < 0.35) cCol.setHex(0xfef3c7)
      else if (cp < 0.72) cCol.setHex(0xb45309)
      else cCol.setHex(0xd6d3d1)
      swarmMesh.setColorAt(i, cCol)
    }
    swarmMesh.instanceMatrix.needsUpdate = true
    if (swarmMesh.instanceColor) swarmMesh.instanceColor.needsUpdate = true
    this.solarSwarmGroup.add(swarmMesh)
    this.s8Solar.add(this.solarSwarmGroup)

    // =========================================================================
    // ACT 9: ONE DEGREE & NO UNDO — DIVERGING SPACE BEAMS (07-no-undo-menu.jpg)
    // =========================================================================
    this.s9NoUndo.background = new THREE.Color(0x050507)
    this.s9NoUndo.add(this.buildStarfield(1400, 150))

    this.s9NoUndo.add(new THREE.HemisphereLight(0xd8e5dd,0x122329,2))
    const exitKey=new THREE.DirectionalLight(0xffe6b6,3);exitKey.position.set(-5,12,14);this.s9NoUndo.add(exitKey)
    const exits=this.profile.trades.filter(t=>t.laterHigh!==null&&t.exitPrice>0).slice(0,12)
    const pathBase=new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(15,.3,16)),this.trackMat(new THREE.MeshStandardMaterial({color:0x14282e,metalness:.6,roughness:.25})))
    pathBase.position.set(7,-3.25,-3);this.s9NoUndo.add(pathBase)
    exits.forEach((trade,index)=>{
      const x=1+index*1.05,ratio=Math.max(.01,trade.laterHigh!/trade.exitPrice),rise=Math.min(10,Math.max(-1,Math.log2(ratio)*2.2)),color=ratio>=2?0x83c6ad:0xcdb794
      const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(x,-2.5,3),new THREE.Vector3(x,-2.5+rise*.3,-1),new THREE.Vector3(x,-2.5+rise,-9)])
      const material=this.trackMat(new THREE.MeshStandardMaterial({color,roughness:.27,metalness:.65,emissive:color,emissiveIntensity:.13}))
      this.s9NoUndo.add(new THREE.Mesh(this.trackGeo(new THREE.TubeGeometry(curve,64,.075,10,false)),material))
      const tip=new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(.17,18,12)),material);tip.position.copy(curve.getPoint(1));this.s9NoUndo.add(tip)
    })

    // =========================================================================
    // ACT 10A: REKT CONCRETE WASTELAND (BEFORE SPLIT WIPE)
    // =========================================================================
    this.s10Ruins.background = new THREE.Color(0x3f4650)
    this.s10Ruins.fog = new THREE.Fog(0x3f4650, 14, 68)
    this.s10Ruins.add(new THREE.AmbientLight(0x94a3b8, 0.9))
    const ruinDir = new THREE.DirectionalLight(0xcbd5e1, 1.3)
    ruinDir.position.set(-10, 18, 10)
    this.s10Ruins.add(ruinDir)

    const ruinGround = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(120, 120)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0x2d3238, roughness: 0.95 })),
    )
    ruinGround.rotation.x = -Math.PI / 2
    ruinGround.position.y = -3.5
    this.s10Ruins.add(ruinGround)

    const concreteMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x525860, roughness: 0.88 }))
    const brokenRedMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0x450a0a, roughness: 0.5 }))
    for (let r = 0; r < 42; r++) {
      const rx = (fraction(seed, r + 21000) - 0.5) * 44
      const rz = -4 - fraction(seed, r + 21200) * 46
      const rh = 1.8 + fraction(seed, r + 21400) * 9.5
      const slab = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(1.6, rh, 1.6)),
        r % 5 === 0 ? brokenRedMat : concreteMat,
      )
      slab.position.set(rx, -3.5 + rh * 0.42, rz)
      slab.rotation.z = (fraction(seed, r + 21600) - 0.5) * 0.45
      slab.rotation.x = (fraction(seed, r + 21800) - 0.5) * 0.25
      this.s10Ruins.add(slab)
    }

    // =========================================================================
    // ACT 10B: SUNLIT SOLANA RING-WORLD OASIS (08-not-decided-yet.jpg!)
    // Panoramic FBM Valley/Village/Bay/Bridge Shader + Crisp Foreground 3D Meadow, Oak Tree & Sailboats!
    // =========================================================================
    this.s10Oasis.add(this.makeFullScreenQuad(this.trackMat(createOasisSkyMaterial())))
    this.s10Oasis.add(new THREE.HemisphereLight(0xbae6fd, 0x4d7c0f, 1.18))
    const oasisSun = new THREE.DirectionalLight(0xfffbeb, 2.45)
    oasisSun.position.set(-2, 18, -12)
    oasisSun.castShadow = true
    oasisSun.shadow.mapSize.set(2048, 2048)
    oasisSun.shadow.camera.left = -22
    oasisSun.shadow.camera.right = 22
    oasisSun.shadow.camera.top = 22
    oasisSun.shadow.camera.bottom = -22
    oasisSun.shadow.bias = -0.0004
    this.s10Oasis.add(oasisSun)

    // Foreground sunlit green meadow sloping down to the bay shoreline (leaves 100% of bay unobstructed!)
    const hillGeo = this.trackGeo(new THREE.PlaneGeometry(38, 16, 48, 28))
    hillGeo.rotateX(-Math.PI / 2)
    const hPos = hillGeo.attributes.position
    for (let k = 0; k < hPos.count; k++) {
      const hx = hPos.getX(k)
      const hz = hPos.getZ(k)
      const slope = -hx * 0.085 + hz * 0.14 + Math.sin(hx * 0.25) * 0.25
      hPos.setY(k, slope)
    }
    hillGeo.computeVertexNormals()
    const hillMesh = new THREE.Mesh(
      hillGeo,
      this.trackMat(createSunlitMeadowMaterial()),
    )
    hillMesh.position.set(-3.5, -2.55, 5.2)
    hillMesh.receiveShadow = true
    this.s10Oasis.add(hillMesh)

    // Winding white garden footpath curving down the meadow!
    const pathPts = [
      new THREE.Vector3(-1.4, -2.25, 3.0),
      new THREE.Vector3(0.4, -2.05, 5.2),
      new THREE.Vector3(-0.3, -1.75, 7.6),
      new THREE.Vector3(2.2, -1.45, 10.6),
    ]
    const pathTube = new THREE.Mesh(
      this.trackGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pathPts), 36, 0.24, 8, false)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf5f2eb, roughness: 0.82 })),
    )
    pathTube.visible=false
    pathTube.receiveShadow = true
    this.s10Oasis.add(pathTube)

    // Tiny colorful strolling figures on the meadow & footpath (matching 08-not-decided-yet.jpg!)
    const personColors = [0x38bdf8, 0xfbbf24, 0xf472b6, 0xffffff, 0x34d399]
    for (let pf = 0; pf < 12; pf++) {
      const px = -4.5 + pf * 0.85 + (fraction(seed, pf + 35000) - 0.5) * 0.6
      const pz = 4.2 + (pf % 4) * 1.4
      const py = -2.55 - (px + 3.5) * 0.085 + (pz - 5.2) * 0.14 + 0.16
      const fig = new THREE.Mesh(
        this.trackGeo(new THREE.CapsuleGeometry(0.06, 0.18, 4, 8)),
        this.trackMat(new THREE.MeshStandardMaterial({ color: personColors[pf % personColors.length], roughness: 0.6 })),
      )
      fig.position.set(px, py, pz)
      fig.castShadow = true
      this.s10Oasis.add(fig)
    }

    // Finely Sculpted 160-Leaf-Cluster Mediterranean Tree casting dappled shadow across the meadow!
    const treeGroup = new THREE.Group()
    treeGroup.position.set(-2.35, -2.80, 4.2)
    const barkMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.92 }))
    const trunk = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.18, 0.38, 1.85, 10)), barkMat)
    trunk.position.y = 0.85
    trunk.castShadow = true
    treeGroup.add(trunk)

    ;[[-0.5, 0.3], [0.55, 0.25], [-0.25, -0.45], [0.4, -0.35], [0.0, 0.45]].forEach(([bx, bz]) => {
      const br = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.06, 0.13, 1.55, 8)), barkMat)
      br.position.set(bx * 0.6, 1.85, bz * 0.6)
      br.rotation.set(bz * 0.72, 0, -bx * 0.72)
      br.castShadow = true
      treeGroup.add(br)
    })

    // 180 smooth subsurface-scattered translucent foliage clusters (zero blocky low-poly facets!)
    const fineLeafGeo = this.trackGeo(new THREE.SphereGeometry(0.36, 12, 10))
    const fineLeafMat = this.trackMat(createLushCanopyMaterial())
    const canopyInst = new THREE.InstancedMesh(fineLeafGeo, fineLeafMat, 180)
    for (let lf = 0; lf < 180; lf++) {
      const a = fraction(seed, lf + 30000) * TAU
      const r = Math.pow(fraction(seed, lf + 30100), 0.62) * 2.25
      const archDome = Math.cos((r / 2.4) * Math.PI * 0.5) * 1.52
      const ly = 2.02 + archDome * (0.55 + fraction(seed, lf + 30200) * 0.65)
      dummy.position.set(Math.cos(a) * r * 1.18, ly, Math.sin(a) * r * 0.90)
      dummy.rotation.set(lf * 0.4, lf * 0.7, lf * 0.3)
      const ls = 0.72 + fraction(seed, lf + 30300) * 0.85
      dummy.scale.set(ls * 1.25, ls * 0.88, ls)
      dummy.updateMatrix()
      canopyInst.setMatrixAt(lf, dummy.matrix)
    }
    canopyInst.instanceMatrix.needsUpdate = true
    treeGroup.add(canopyInst)
    this.s10Oasis.add(treeGroup)

    // 8 Crisp 3D Sailboats positioned across the sparkling bay!
    const sailWhite = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, side: THREE.DoubleSide }))
    const sailGold = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35, side: THREE.DoubleSide }))
    const hullMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 }))
    for (let sb = 0; sb < 8; sb++) {
      const sbGrp = new THREE.Group()
      const hull = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.65, 0.12, 0.22)), hullMat)
      sbGrp.add(hull)
      const sail = new THREE.Mesh(
        this.trackGeo(new THREE.ConeGeometry(0.28, 0.92, 3)),
        sb % 3 === 0 ? sailGold : sailWhite,
      )
      sail.scale.set(1.0, 1.0, 0.08)
      sail.position.y = 0.50
      sbGrp.add(sail)
      const bx = -3.8 + sb * 1.65
      const bz = -3.5 - (sb % 3) * 3.2
      sbGrp.position.set(bx, -2.55 - sb * 0.12, bz)
      this.s10Oasis.add(sbGrp)
      this.oasisSailboats.push({ grp: sbGrp, baseX: bx, baseZ: bz, speed: 0.25 + (sb % 3) * 0.12 })
    }

    // =========================================================================
    // ACT 11 (0.00..0.48): YOU ARE HERE — SOLANA RIBBON MONUMENT
    // =========================================================================
    this.s11Monument.background = new THREE.Color(0x05060b)
    this.s11Monument.add(this.makeFullScreenQuad(this.trackMat(createNebulaDomeMaterial())))
    this.s11Monument.add(this.buildStarfield(1100, 140))

    const priced = this.ins.holdings.filter(h => h.value !== null && h.value > 0)
    const totVal = priced.reduce((s, h) => s + h.value!, 0)
    const blueShare = totVal > 0 ? priced.reduce((s, h) => s + (h.blue ? h.value! : 0), 0) / totVal : 0.35

    this.monumentGroup.position.set(3.2, 0.2, 0)
    this.monumentGroup.add(
      new THREE.Mesh(
        this.trackGeo(createRibbonKnotGeometry(this.profile.address, this.ins.type, blueShare)),
        this.trackMat(createSculptureMaterial()),
      ),
    )

    this.astroOuter = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(6.2, 0.05, 10, 96)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.62 })),
    )
    this.astroOuter.rotation.set(0.35, 0.2, -0.3)
    this.monumentGroup.add(this.astroOuter)

    this.astroInner = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(5.0, 0.04, 10, 96)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0x818cf8, transparent: true, opacity: 0.56 })),
    )
    this.astroInner.rotation.set(-0.42, 0.3, 0.4)
    this.monumentGroup.add(this.astroInner)
    this.s11Monument.add(this.monumentGroup)
  }

  private setupActCameraAndMotion(
    scene: number,
    t: number,
    clockTime: number,
    aspect: number,
    parallax: Parallax,
    reduced: boolean,
  ): THREE.Scene | null {
    // Portrait uses a composed wider lens, never a cropped landscape camera.
    const portrait=aspect<.9
    const pBoost = portrait ? 18 : 0
    const setRoll = (rad: number) => {
      this.camera.up.set(Math.sin(rad), Math.cos(rad), 0).normalize()
    }
    setRoll(0)

    switch (scene) {
      case 0: {
        // 3D studio extruded word renders for t >= 0.72
        if (t < 0.60) return null
        const lt = clamp((t - 0.60) / 0.40)
        const pop = 1 - Math.pow(1 - clamp(lt * 2.2), 4)
        this.camera.fov = 38 + pBoost
        this.camera.position.set(parallax.x * 0.6, parallax.y * 0.4, (portrait?23:15.2) - pop * 1.8)
        this.camera.lookAt(0, 0, 0)
        if (this.extrudedWordGrp) {
          this.extrudedWordGrp.rotation.y = -0.22 + lt * 0.28 + parallax.x * 0.12
          this.extrudedWordGrp.rotation.x = 0.12 - lt * 0.10
        }
        if (this.studioOrb) {
          this.studioOrb.position.y = 1.05 + Math.sin(clockTime * 2.2) * 0.12
        }
        this.camera.updateProjectionMatrix()
        return this.s0Studio
      }

      case 1: {
        // ACT 1: Starts close inside cloud tops with banking roll -> crests high into Earth Orbit!
        const climb = reduced ? 1 : smoothstep(0.0, 0.82, t)
        if (this.orbitalBackdropMat) this.orbitalBackdropMat.uniforms.uClimb.value = climb
        setRoll((1 - climb) * -0.025)
        this.camera.fov = 44 + pBoost
        this.camera.position.set(
          -5 + climb * 2 + parallax.x * 0.3,
          14 + climb * 5 + parallax.y * 0.3,
          43 - climb * 3,
        )
        this.camera.lookAt(0, 2, 0)
        this.camera.updateProjectionMatrix()
        return this.s1Orbit
      }

      case 2: {
        // ACT 2: FPV banking low-street drone looking UP at towering 60m Candlestick Skyscrapers!
        this.canyonCandles.forEach(c => {
          const rev = reduced ? 1 : smoothstep(c.delay, Math.min(0.86, c.delay + 0.32), t)
          c.grp.scale.y = Math.max(0.08, rev)
        })
        const sweep = smoothstep(0.0, 1.0, t)
        setRoll(Math.sin(t * Math.PI) * 0.018)
        this.camera.fov = 48 + pBoost
        this.camera.position.set(
          Math.sin(t * Math.PI) * .35 + parallax.x * .22,
          -2.8 + sweep * 3.5 + parallax.y * .2,
          28 - sweep * 19,
        )
        this.camera.lookAt(0, 1, -24)
        this.camera.updateProjectionMatrix()
        return this.s2Canyon
      }

      case 3: {
        // ACT 3: Split-waterline Origami Paper Boat & Interlocked Catenary Chain + Damped Pendulum Snap!
        const snap = reduced ? 0 : smoothstep(0.56, 0.84, t)
        if (this.waterlineMat) this.waterlineMat.uniforms.uSnap.value = snap

        const snapAge = Math.max(0, t - 0.56)
        const impactShake = 0
        const sx = Math.sin(clockTime * 48.0) * impactShake
        const sy = Math.cos(clockTime * 56.0) * impactShake

        const bob = Math.sin(clockTime * 1.35) * 0.06
        const sailAway = snap * snap * 2.4
        this.boatGroup.position.set(2.45 - sailAway * 0.85, 1.18 + bob, -sailAway * 0.30)
        this.boatGroup.rotation.z = Math.sin(clockTime * 1.25) * 0.035 + snap * 0.03

        // Upper chain swings smoothly around the boat's submerged keel pivot like a real pendulum!
        const pendulum = snap > 0 ? Math.sin(snapAge * 14.0) * Math.exp(-snapAge * 4.5) * 0.42 + snap * 0.28 : 0
        this.upperChainGroup.position.set(1.92 - sailAway * 0.85, 1.05 + bob, -sailAway * 0.30)
        this.upperChainGroup.rotation.z = pendulum

        // Lower chain + Admiralty anchor sink smoothly with gravity acceleration
        this.lowerAnchorGroup.position.set(snap * 0.25, -snap * snap * 8.2, 0)
        this.lowerAnchorGroup.rotation.z = -snap * 0.38

        this.brokenLinks.forEach(bl => {
          const rp = bl.userData.restPos as THREE.Vector3
          const rq = bl.userData.restQuat as THREE.Quaternion
          bl.visible = snap < 0.92
          if (snap <= 0.001) {
            bl.position.copy(rp)
            bl.quaternion.copy(rq)
          } else {
            bl.position.set(rp.x - snap * 1.8, rp.y + bob * 0.5 - snap * snap * 4.5, 0)
            bl.rotation.z = snap * 5.2
            bl.rotation.x = snap * 4.1
          }
        })

        setRoll(Math.sin(clockTime * .25) * 0.004)
        const pushIn = smoothstep(0.0, 0.52, t) * (1 - snap)
        this.camera.fov = 43 + pBoost
        this.camera.position.set(sx + parallax.x * 0.2, sy + parallax.y * 0.2, 16 - pushIn * .6)
        this.camera.lookAt(0, -.65, 0)
        this.camera.updateProjectionMatrix()
        return this.s3Anchor
      }

      case 4: {
        // ACT 4: Smooth quintic crane from street-level dominoes up to the Golden-Hour Monolith #30 vista!
        const rev = reduced ? 1 : smoothstep(0.04, 0.56, t)
        this.dominoSteps.forEach((s, idx) => {
          const stepT = clamp((rev * 20.5 - idx) / 2.2)
          s.scale.y = Math.max(0.05, stepT)
        })
        const crane = reduced ? 1 : smoothstep(0.06, 0.70, t)
        setRoll(0)
        this.camera.fov = 44 + pBoost
        this.camera.position.set(
          -10 + crane * 5 + parallax.x * .3,
          8 + crane * 2 + parallax.y * .25,
          28 - crane * 2,
        )
        this.camera.lookAt(0,6,-10)
        this.camera.updateProjectionMatrix()
        return this.s4Daylight
      }

      case 5: {
        // ACT 5: Macro 2.8m close-up on '1 signature' -> stratospheric banking ascent over 2,700 PoH towers!
        const pull = reduced ? 0.85 : Math.pow(smoothstep(0.08, 0.86, t), 1.45)
        if (this.genesisCrystal) {
          this.genesisCrystal.rotation.y = clockTime * 0.16
          this.genesisCrystal.rotation.x = Math.sin(clockTime * 0.55) * 0.22
        }
        setRoll(Math.sin(pull * Math.PI) * .025)
        this.camera.fov = 44 + pBoost
        this.camera.position.set(
          -3+pull*this.signatureExtent*.25 + parallax.x * .3,
          3+pull*this.signatureExtent*.9 + parallax.y * .2,
          (portrait?18:10)+pull*this.signatureExtent*(portrait?2:1.5),
        )
        this.camera.lookAt(portrait?-1:-3,0,-2)
        this.camera.updateProjectionMatrix()
        return this.s5Swarm
      }

      case 6:
        return null

      case 7: {
        // ACT 7: Corkscrew flight straight through the spinning gyroscopic flywheel!
        this.loopRings.forEach((ring, idx) => {
          ring.rotation.z = clockTime * (idx % 2 === 0 ? 0.11 : -0.09)
          ring.rotation.y = idx * 0.65 + clockTime * 0.045
        })
        if (this.loopOrbitMesh) this.loopOrbitMesh.rotation.z = clockTime * 0.12
        const fly = smoothstep(0.0, 0.9, t)
        setRoll(Math.sin(t * Math.PI) * 0.025)
        this.camera.fov = 44 + pBoost
        this.camera.position.set(
          -9+fly*3 + parallax.x * .3,
          4-fly*1 + parallax.y * .2,
          36-fly*4,
        )
        this.camera.lookAt(portrait?0:-5, 0.1, -2)
        this.camera.updateProjectionMatrix()
        return this.s7Loop
      }

      case 8: {
        // ACT 8: Close-up on boiling solar surface -> pulls back to full Dyson Swarm for 'Select all.'!
        if (this.solarStar) this.solarStar.rotation.y = clockTime * 0.09
        this.solarSwarmGroup.rotation.y = clockTime * 0.11
        const dolly = reduced ? 1 : smoothstep(0.0, 0.44, t)
        setRoll((1 - dolly) * 0.09)
        this.camera.fov = 44 + pBoost
        this.camera.position.set(
          -1+dolly*2+parallax.x*.25,
          .6+parallax.y*.2,
          (portrait?29:21)-dolly*1.5,
        )
        this.camera.lookAt(portrait?3.9:0, 0, 0)
        this.camera.updateProjectionMatrix()
        return this.s8Solar
      }

      case 9: {
        // ACT 9: One Degree & No Undo diverging relativistic space highways
        const reach = reduced ? 1 : smoothstep(0.02, 0.44, t)
        if (this.aimBeamA) this.aimBeamA.uniforms.uProgress.value = reach
        if (this.aimBeamB) this.aimBeamB.uniforms.uProgress.value = reach
        setRoll(-0.03 * (1 - smoothstep(0.35, 0.55, t)))
        this.camera.fov = 44 + pBoost
        this.camera.position.set(-5+reach*2+parallax.x*.3,8+parallax.y*.3,29-reach*2)
        this.camera.lookAt(1,0,-4)
        this.camera.updateProjectionMatrix()
        return this.s9NoUndo
      }

      case 10: {
        // ACT 10: Dual-world scissor split-wipe gliding gently across the sunlit Ring-World bay!
        this.oasisSailboats.forEach((b, idx) => {
          b.grp.position.x = b.baseX + Math.sin(clockTime * b.speed + idx) * 1.2
          b.grp.rotation.z = Math.sin(clockTime * 1.5 + idx) * 0.05
        })
        this.camera.fov = 42 + pBoost
        this.camera.position.set(
          1.1 - t * 1.4 + parallax.x * 0.9,
          1.42 - t * 0.12 + parallax.y * 0.5,
          13.8 - t * 1.1,
        )
        this.camera.lookAt(0.4, -0.52, -8)
        this.camera.updateProjectionMatrix()
        return this.s10Oasis
      }

      default: {
        // ACT 11: Smooth overlap (0.00..0.56 Monument, crossfading 0.46..0.56 into Pure #FFFFFF 1°-tilted slide!)

        const lt = clamp(t / 0.94)
        this.monumentGroup.rotation.y = clockTime * 0.12 + parallax.x * 0.35
        this.monumentGroup.rotation.x = Math.sin(clockTime * 0.5) * 0.14
        if (this.astroOuter) this.astroOuter.rotation.z = clockTime * 0.07
        if (this.astroInner) this.astroInner.rotation.z = -clockTime * 0.09

        this.camera.fov = 42 + pBoost
        this.camera.position.set(-1.6 + lt * 2.8 + parallax.x * 1.0, 1.2 + parallax.y * 0.8, (portrait?23:17) - lt * 1.6)
        this.camera.lookAt(portrait?3.2:1.4, 0.2, 0)
        this.camera.updateProjectionMatrix()
        return this.s11Monument
      }
    }
  }

  private renderSingleAct(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    scene: number,
    effectiveT: number,
    reduced: boolean,
    parallax: Parallax,
  ): void {
    const s = Math.min(w / 1920, h / 1080)

    if (scene === 0 && effectiveT < 0.60) {
      renderAct0Opening(ctx, w, h, effectiveT, this.profile, this.ins, this.lang, this.hide, this.logo)
      return
    }
    if (scene === 6) {
      renderAct6WarpingCalendar(ctx, w, h, effectiveT, this.profile, this.ins, this.lang, this.logo)
      return
    }
    if (scene === 11 && effectiveT >= 0.94) {
      renderAct11ClosingSlide(ctx, w, h, effectiveT, this.profile, this.ins, this.lang, this.hide, this.logo)
      return
    }

    const pipe = getSharedRenderer()
    if (!pipe) {
      ctx.save()
      ctx.fillStyle = '#050608'
      ctx.fillRect(0, 0, w, h)
      renderArt(ctx, w, h, Math.min(5, scene), effectiveT, this.model, reduced)
      ctx.restore()
      return
    }

    const targetW = Math.max(1, Math.round(w))
    const targetH = Math.max(1, Math.round(h))
    if (pipe.width !== targetW || pipe.height !== targetH) {
      pipe.renderer.setSize(targetW, targetH, false)
      pipe.width = targetW
      pipe.height = targetH
    }

    const aspect = targetW / targetH
    this.camera.aspect = aspect
    const clockTime = ((scene + effectiveT) / SCENE_COUNT) * DURATION_SEC
    for (const u of this.timeUniforms) u.value = clockTime
    for (const a of this.aspectUniforms) a.value = aspect

    const activeScene = this.setupActCameraAndMotion(
      scene,
      effectiveT,
      clockTime,
      aspect,
      reduced ? { x: 0, y: 0 } : parallax,
      reduced,
    )

    if (scene === 10) {
      // DUAL-WORLD SCISSOR SPLIT-WIPE: Rekt Concrete Ruins (left) -> Sunlit Solana Oasis (right)!
      const wipe = reduced ? 0.985 : smoothstep(0.14, 0.76, effectiveT) * 0.985
      const splitX = Math.round(targetW * (this.splitOverride ?? (1 - wipe)))

      pipe.renderer.setScissorTest(true)
      if (splitX > 0) {
        pipe.renderer.setScissor(0, 0, splitX, targetH)
        pipe.renderer.render(this.s10Ruins, this.camera)
      }
      if (splitX < targetW) {
        pipe.renderer.setScissor(splitX, 0, targetW - splitX, targetH)
        pipe.renderer.render(this.s10Oasis, this.camera)
      }
      pipe.renderer.setScissorTest(false)

      ctx.save()
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(pipe.renderer.domElement, 0, 0, w, h)
      drawAct10SplitEdge(ctx, (splitX / targetW) * w, h, s)
      drawSceneEditorialText(ctx, w, h, scene, effectiveT, this.profile, this.ins, this.lang, this.logo)
      ctx.restore()
      return
    }

    if (activeScene) {
      if (pipe.envTexture && activeScene.environment !== pipe.envTexture && scene !== 0 && scene !== 4 && scene !== 10) {
        activeScene.environment = pipe.envTexture
        activeScene.environmentIntensity = 0.55
      }
      pipe.renderer.setScissorTest(false)
      pipe.renderer.render(activeScene, this.camera)
    }

    ctx.save()
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(pipe.renderer.domElement, 0, 0, w, h)

    if (scene === 0 && effectiveT >= 0.60) {
      drawAct0ExtrudedOverlay(ctx, w, h, s)
      if(effectiveT<.79){ctx.save();ctx.globalAlpha=1-smoothstep(.60,.79,effectiveT);renderAct0Opening(ctx,w,h,effectiveT,this.profile,this.ins,this.lang,this.hide,this.logo);ctx.restore()}
    } else {
      if (scene === 8) drawAct8SelectAllOverlay(ctx, w, h, effectiveT, s)
      if (scene === 9) drawAct9NoUndoOverlay(ctx, w, h, effectiveT, this.lang, s)
      drawSceneEditorialText(ctx, w, h, scene, effectiveT, this.profile, this.ins, this.lang, this.logo)

      // Smooth luminous white dissolve from 3D Monument into the Closing #FFFFFF Slide (0.46 .. 0.56, ZERO cut!)
      if (scene === 11 && effectiveT > 0.78) {
        const dissolve = smoothstep(0.78, 0.94, effectiveT)
        ctx.save()
        ctx.globalAlpha = dissolve
        renderAct11ClosingSlide(ctx, w, h, effectiveT, this.profile, this.ins, this.lang, this.hide, this.logo)
        ctx.restore()
      }
    }

    ctx.restore()
  }

  private computeContinuousActTime(actIdx: number, globalSec: number, halfOverlap: number): number {
    return continuousActTime(actIdx,globalSec,halfOverlap)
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
    const rawT = clamp(Number.isFinite(t) ? t : 0)

    if (reduced) {
      const staticT = scene === 11 ? 0.28 : 0.72
      this.renderSingleAct(ctx, w, h, scene, staticT, true, { x: 0, y: 0 })
      return
    }

    // A shared clock advances both scenes through each overlap.
    // Every scene boundary (10s, 20s, ... 110s) has a symmetric 2.2-second overlap window [B - 1.1, B + 1.1].
    // Both cameras continue moving while the compositor blends their frames.
    const actDur = DURATION_SEC / SCENE_COUNT
    const globalSec = clamp((scene + rawT) * actDur, 0, DURATION_SEC)
    const halfOverlap = HALF_OVERLAP_SEC

    const nearestBoundaryIdx = Math.round(globalSec / actDur)
    if (nearestBoundaryIdx >= 1 && nearestBoundaryIdx <= SCENE_COUNT - 1) {
      const boundarySec = nearestBoundaryIdx * actDur
      const dist = globalSec - boundarySec
      if (Math.abs(dist) < halfOverlap) {
        const pipe = getSharedRenderer()
        if (pipe) {
          const actA = nearestBoundaryIdx - 1
          const actB = nearestBoundaryIdx
          const transP = clamp((dist + halfOverlap) / (halfOverlap * 2))
          const uA = this.computeContinuousActTime(actA, globalSec, halfOverlap)
          const uB = this.computeContinuousActTime(actB, globalSec, halfOverlap)

          const targetW = Math.max(1, Math.round(w))
          const targetH = Math.max(1, Math.round(h))
          if (pipe.width !== targetW || pipe.height !== targetH) {
            pipe.renderer.setSize(targetW, targetH, false)
            pipe.width = targetW
            pipe.height = targetH
          }

          const { ctxA, ctxB } = pipe.transitions.ensureSize(targetW, targetH)
          this.renderSingleAct(ctxA, targetW, targetH, actA, uA, false, parallax)
          this.renderSingleAct(ctxB, targetW, targetH, actB, uB, false, parallax)
          const kind = ACT_TRANSITIONS[actA] ?? TransitionKind.PORTAL_ZOOM
          pipe.transitions.composite(pipe.renderer, ctx, w, h, kind, transP)
          return
        }
      }
    }

    const uCur = this.computeContinuousActTime(scene, globalSec, halfOverlap)
    this.renderSingleAct(ctx, w, h, scene, uCur, false, parallax)
  }

  public renderThumb(ctx: CanvasRenderingContext2D, w: number, h: number, scene: number): void {
    const thumbT = scene === 0 ? 0.90 : scene === 11 ? 0.30 : 0.65
    this.draw(ctx, w, h, scene, thumbT, false, { x: 0, y: 0 })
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
    this.aspectUniforms = []
  }
}
