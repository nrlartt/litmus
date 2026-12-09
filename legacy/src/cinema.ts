import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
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
  renderAct3BauhausLoop,
  renderAct6WarpingCalendar,
  renderAct12QuestionsSlide,
} from './deck-ui'
import {
  FilmicGradeShader,
  createBaySkyMaterial,
  createBayWaterMaterial,
  createCandleMaterial,
  createCoronaRaysMaterial,
  createCurveWallMaterial,
  createDaylightCityBuildingMaterial,
  createDaylightSkyMaterial,
  createDofBokehMaterial,
  createEnergyBeamMaterial,
  createExponentialPileSkyMaterial,
  createKelpMaterial,
  createLanternArchMaterial,
  createLanternFloorMaterial,
  createNebulaDomeMaterial,
  createNocturnalValleyMaterial,
  createObsidianMirrorMaterial,
  createOrbitalEarthBackdropMaterial,
  createOrigamiPaperMaterial,
  createRelativisticSpaceMaterial,
  createRidgedMountainMaterial,
  createSaltFlatMaterial,
  createSculptureMaterial,
  createSolarStarMaterial,
  createSplitWaterlineMaterial,
  createSwimmingFishMaterial,
  createValidatorTowerMaterial,
  createWaveformMaterial,
  createWetStreetMaterial,
} from './shaders'
import { plateMaterial } from './film-plates'
import { DURATION_SEC, HALF_OVERLAP_SEC, SCENE_COUNT, continuousActTime } from './timeline'
import { TransitionCompositor, TransitionKind } from './transitions'

export const chapters = {
  en: [
    'The Overview',
    'The Real Chart',
    'The Anchor',
    'The Loop',
    'A Country of Them',
    'Thirty Steps',
    'Time Warp',
    'How Far You See',
    'Select All',
    'One Degree',
    'Two Futures',
    'You Are Here',
    'Any Questions?',
  ],
  tr: [
    'Özet Slayt',
    'Gerçek Grafik',
    'Çıpa',
    'Döngü',
    'İmza Şehri',
    'Otuz Basamak',
    'Zaman Bükümü',
    'Ufuk Çizgisi',
    'Tümünü Seç',
    'Bir Derece',
    'İki Gelecek',
    'Buradasın',
    'Sonraki Blok?',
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
// 2-Pass Separable Quarter-Res Gaussian HDR Bloom + Warm Halation + Filmic Grade
// Runs on the MSAA-rendered 3D frame BEFORE crisp 2D vector typography is drawn!
// ============================================================================
class CinemaPostGrade {
  private blurScene = new THREE.Scene()
  private compScene = new THREE.Scene()
  private camera = new THREE.Camera()
  private copyCanvas = document.createElement('canvas')
  private copyTex = new THREE.CanvasTexture(this.copyCanvas)
  private rtH: THREE.WebGLRenderTarget | null = null
  private rtV: THREE.WebGLRenderTarget | null = null
  private blurMat: THREE.ShaderMaterial
  private compMat: THREE.ShaderMaterial
  private blurQuad: THREE.Mesh
  private compQuad: THREE.Mesh

  constructor() {
    this.copyTex.colorSpace = THREE.SRGBColorSpace
    this.copyTex.minFilter = this.copyTex.magFilter = THREE.LinearFilter
    this.copyTex.generateMipmaps = false

    this.blurMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        uSrc: { value: this.copyTex },
        uTexelDir: { value: new THREE.Vector2(1 / 320, 0) },
        uThreshold: { value: 0.62 },
        uExtract: { value: 1.0 },
      },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: /* glsl */ `
        uniform sampler2D uSrc;
        uniform vec2 uTexelDir;
        uniform float uThreshold, uExtract;
        varying vec2 vUv;

        vec3 tap(vec2 uv) {
          vec3 c = texture2D(uSrc, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
          if (uExtract > 0.5) {
            float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
            float knee = smoothstep(uThreshold * 0.7, uThreshold * 1.4, l);
            return c * knee;
          }
          return c;
        }

        void main() {
          // 9-tap separable Gaussian kernel (sigma ~ 2.6 texels)
          vec3 sum = tap(vUv) * 0.227027;
          sum += (tap(vUv + uTexelDir * 1.3846) + tap(vUv - uTexelDir * 1.3846)) * 0.316216;
          sum += (tap(vUv + uTexelDir * 3.2308) + tap(vUv - uTexelDir * 3.2308)) * 0.070270;
          sum += (tap(vUv + uTexelDir * 5.1000) + tap(vUv - uTexelDir * 5.1000)) * 0.015500;
          gl_FragColor = vec4(sum, 1.0);
        }
      `,
    })

    this.compMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        uTex: { value: this.copyTex },
        uBloomTex: { value: null },
        uBloom: { value: 0.35 },
        uVignette: { value: 0.16 },
        uTime: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex, uBloomTex;
        uniform float uBloom, uVignette, uTime;
        varying vec2 vUv;

        float h12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        void main() {
          vec3 col = texture2D(uTex, vUv).rgb;
          if (uBloom > 0.005) {
            vec3 glow = texture2D(uBloomTex, vUv).rgb;
            col += glow * uBloom + glow * vec3(0.18, 0.09, 0.03) * (uBloom * 0.42);
          }

          float d = length((vUv - 0.5) * vec2(1.12, 0.94));
          col *= 1.0 - uVignette * smoothstep(0.36, 0.94, d);

          // Soft highlight shoulder
          col = col / (1.0 + max(vec3(0.0), col - 0.85) * 0.25);

          // Subtle micro-saturation lift in linear space
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = max(vec3(0.0), mix(vec3(luma), col, 1.06));

          // Triangular blue-noise dither
          float n1 = h12(vUv * 1024.0 + fract(uTime * 7.3) * 53.0);
          float n2 = h12(vUv * 1024.0 + vec2(13.7, 29.1) + fract(uTime * 7.3) * 53.0);
          col += (n1 + n2 - 1.0) * 0.0018;

          gl_FragColor = vec4(max(vec3(0.0), col), 1.0);
          #include <colorspace_fragment>
        }
      `,
    })

    this.blurQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blurMat)
    this.blurQuad.frustumCulled = false
    this.blurScene.add(this.blurQuad)

    this.compQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compMat)
    this.compQuad.frustumCulled = false
    this.compScene.add(this.compQuad)
  }

  apply(
    renderer: THREE.WebGLRenderer,
    w: number,
    h: number,
    bloom: number,
    threshold: number,
    vignette: number,
    clockTime: number,
  ): void {
    const bw = Math.max(160, w >> 2)
    const bh = Math.max(90, h >> 2)
    if (!this.rtH || this.rtH.width !== bw || this.rtH.height !== bh) {
      this.rtH?.dispose()
      this.rtV?.dispose()
      const opts: THREE.RenderTargetOptions = {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.HalfFloatType,
        depthBuffer: false,
      }
      this.rtH = new THREE.WebGLRenderTarget(bw, bh, opts)
      this.rtV = new THREE.WebGLRenderTarget(bw, bh, opts)
    }

    if (this.copyCanvas.width !== w || this.copyCanvas.height !== h) {
      this.copyCanvas.width = w
      this.copyCanvas.height = h
      this.copyTex.dispose()
      this.copyTex = new THREE.CanvasTexture(this.copyCanvas)
      this.copyTex.colorSpace = THREE.SRGBColorSpace
      this.copyTex.minFilter = this.copyTex.magFilter = THREE.LinearFilter
      this.copyTex.generateMipmaps = false
      this.blurMat.uniforms.uSrc.value = this.copyTex
      this.compMat.uniforms.uTex.value = this.copyTex
    }

    const cctx = this.copyCanvas.getContext('2d')!
    cctx.drawImage(renderer.domElement, 0, 0, w, h)
    this.copyTex.needsUpdate = true

    const prevTone = renderer.toneMapping
    const prevTarget = renderer.getRenderTarget()
    renderer.toneMapping = THREE.NoToneMapping
    renderer.setScissorTest(false)

    try {
      if (bloom > 0.005) {
        // Pass 1: Extract & horizontal Gaussian blur to quarter-res rtH
        this.blurMat.uniforms.uSrc.value = this.copyTex
        this.blurMat.uniforms.uTexelDir.value.set(1 / bw, 0)
        this.blurMat.uniforms.uThreshold.value = threshold
        this.blurMat.uniforms.uExtract.value = 1.0
        renderer.setRenderTarget(this.rtH)
        renderer.render(this.blurScene, this.camera)

        // Pass 2: Vertical Gaussian blur rtH -> rtV
        this.blurMat.uniforms.uSrc.value = this.rtH.texture
        this.blurMat.uniforms.uTexelDir.value.set(0, 1 / bh)
        this.blurMat.uniforms.uExtract.value = 0.0
        renderer.setRenderTarget(this.rtV)
        renderer.render(this.blurScene, this.camera)
      }

      // Pass 3: Composite crisp full-res + Gaussian glow + filmic grade -> screen
      this.compMat.uniforms.uBloomTex.value = this.rtV!.texture
      this.compMat.uniforms.uBloom.value = bloom
      this.compMat.uniforms.uVignette.value = vignette
      this.compMat.uniforms.uTime.value = clockTime
      renderer.setRenderTarget(null)
      renderer.render(this.compScene, this.camera)
    } finally {
      renderer.setRenderTarget(prevTarget)
      renderer.toneMapping = prevTone
    }
  }

  dispose(): void {
    this.rtH?.dispose()
    this.rtV?.dispose()
    this.blurQuad.geometry.dispose()
    this.compQuad.geometry.dispose()
    this.blurMat.dispose()
    this.compMat.dispose()
    this.copyTex.dispose()
  }
}

interface SharedRenderer {
  renderer: THREE.WebGLRenderer
  composer: EffectComposer
  renderPass: RenderPass
  bloomPass: UnrealBloomPass
  gradePass: ShaderPass
  transitions: TransitionCompositor
  envTexture: THREE.Texture | null
  width: number
  height: number
}

// Exact 12 seamless transitions linking all 13 scenes
const ACT_TRANSITIONS: TransitionKind[] = [
  TransitionKind.SHATTER_PORTAL, // 0 -> 1: Tumbling 3D Studio Shards -> Salt Flat & Real Chart
  TransitionKind.ORIGAMI_FOLD,   // 1 -> 2: Chart creases diagonally -> Folded Origami Boat
  TransitionKind.OCEAN_WASH,     // 2 -> 3: Foamy Ocean Wave + Glass Rinse -> Marigold Bauhaus Loop
  TransitionKind.PORTAL_ZOOM,    // 3 -> 4: Push through Droste White Screen -> Obsidian Mirror Cards
  TransitionKind.SOLARI_FLAPS,   // 4 -> 5: Flush 16x9 Split-Flap Wave -> Thirty Steps
  TransitionKind.PAPER_SLAM,     // 5 -> 6: Toppling Domino #30 slams -> Wall Calendar
  TransitionKind.PORTAL_ZOOM,    // 6 -> 7: Active Cell Push-in -> Nocturnal Lantern Valley
  TransitionKind.DAYBREAK_BOKEH, // 7 -> 8: 28-Tap Dawn Rack Focus -> Select All Sun
  TransitionKind.PLASMA_THREAD,  // 8 -> 9: Blazing Horizon Filament -> One Degree / No Undo
  TransitionKind.PAPER_TEAR,     // 9 -> 10: 3D Deckle Paper Tear -> Two Futures Split Bay
  TransitionKind.PORTAL_ZOOM,    // 10 -> 11: Bay Push-in -> Soaring Exponential Curve Wall
  TransitionKind.SLIDE_PULLOUT,  // 11 -> 12: Curve Pulls Back into Tilted Closing Slide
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
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.04

    const rt = new THREE.WebGLRenderTarget(1280, 720, {
      type: THREE.HalfFloatType,
      samples: 4,
    })
    const composer = new EffectComposer(renderer, rt)
    const fallbackScene = new THREE.Scene()
    const fallbackCam = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 600)
    const renderPass = new RenderPass(fallbackScene, fallbackCam)
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.32, 0.72, 0.88)
    const outputPass = new OutputPass()
    const gradePass = new ShaderPass(FilmicGradeShader)

    composer.addPass(renderPass)
    composer.addPass(bloomPass)
    composer.addPass(outputPass)
    composer.addPass(gradePass)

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
      composer,
      renderPass,
      bloomPass,
      gradePass,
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
// Crisp Procedural Textures & 3D Meshes
// ============================================================================

function buildGlyphShapes(ch: string): { shapes: THREE.Shape[]; advance: number } {
  const poly = (pts: [number, number][]) => {
    const s = new THREE.Shape()
    s.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1])
    s.closePath()
    return s
  }
  const hole = (pts: [number, number][]) => {
    const p = new THREE.Path()
    p.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1])
    p.closePath()
    return p
  }
  const rect = (x0: number, y0: number, x1: number, y1: number) =>
    poly([
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ])
  const rectHole = (x0: number, y0: number, x1: number, y1: number) =>
    hole([
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ])

  switch (ch) {
    case 'B': {
      const s = poly([
        [0, 0], [0.80, 0], [0.94, 0.14], [0.94, 0.56], [0.78, 0.68],
        [0.90, 0.79], [0.90, 1.21], [0.75, 1.35], [0, 1.35],
      ])
      s.holes.push(rectHole(0.27, 0.22, 0.65, 0.55), rectHole(0.27, 0.80, 0.62, 1.13))
      return { shapes: [s], advance: 1.04 }
    }
    case 'E': {
      const s = poly([
        [0, 0], [0.86, 0], [0.86, 0.25], [0.27, 0.25], [0.27, 0.55], [0.76, 0.55],
        [0.76, 0.80], [0.27, 0.80], [0.27, 1.10], [0.86, 1.10], [0.86, 1.35], [0, 1.35],
      ])
      return { shapes: [s], advance: 0.96 }
    }
    case 'T': {
      const s = poly([
        [0.32, 0], [0.60, 0], [0.60, 1.10], [0.92, 1.10], [0.92, 1.35], [0, 1.35], [0, 1.10], [0.32, 1.10],
      ])
      return { shapes: [s], advance: 0.98 }
    }
    case 'R': {
      const s = poly([
        [0, 0], [0.27, 0], [0.27, 0.55], [0.48, 0.55], [0.67, 0], [0.96, 0],
        [0.74, 0.60], [0.90, 0.72], [0.90, 1.20], [0.74, 1.35], [0, 1.35],
      ])
      s.holes.push(rectHole(0.27, 0.80, 0.62, 1.12))
      return { shapes: [s], advance: 1.04 }
    }
    case 'D': {
      const s = poly([
        [0, 0], [0.72, 0], [0.92, 0.24], [0.92, 1.11], [0.72, 1.35], [0, 1.35],
      ])
      s.holes.push(rectHole(0.27, 0.25, 0.64, 1.10))
      return { shapes: [s], advance: 1.02 }
    }
    case 'A': {
      const s = poly([
        [0, 0], [0.27, 0], [0.35, 0.27], [0.63, 0.27], [0.71, 0], [0.98, 0], [0.63, 1.35], [0.35, 1.35],
      ])
      s.holes.push(hole([[0.40, 0.51], [0.58, 0.51], [0.49, 1.02]]))
      return { shapes: [s], advance: 1.04 }
    }
    case 'H': {
      const s = poly([
        [0, 0], [0.27, 0], [0.27, 0.55], [0.64, 0.55], [0.64, 0], [0.91, 0],
        [0.91, 1.35], [0.64, 1.35], [0.64, 0.80], [0.27, 0.80], [0.27, 1.35], [0, 1.35],
      ])
      return { shapes: [s], advance: 1.02 }
    }
    case 'İ': {
      return { shapes: [rect(0.06, 0, 0.34, 1.35), rect(0.06, 1.46, 0.34, 1.72)], advance: 0.48 }
    }
    case 'I': {
      return { shapes: [rect(0.06, 0, 0.34, 1.35)], advance: 0.48 }
    }
    case 'Y': {
      const s = poly([
        [0.32, 0], [0.59, 0], [0.59, 0.56], [0.91, 1.35], [0.63, 1.35], [0.455, 0.88], [0.28, 1.35], [0, 1.35], [0.32, 0.56],
      ])
      return { shapes: [s], advance: 0.98 }
    }
    case '.': {
      return { shapes: [rect(0.04, 0, 0.32, 0.28)], advance: 0.42 }
    }
    case ' ': {
      return { shapes: [], advance: 0.46 }
    }
    default: {
      return { shapes: [rect(0.04, 0, 0.65, 1.35)], advance: 0.78 }
    }
  }
}

function createExtrudedStudioWordGroup(
  word: string,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const grp = new THREE.Group()
  const frontMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffaf0,
      roughness: 0.36,
      metalness: 0.03,
      emissive: 0x3b1f0b,
      emissiveIntensity: 0.08,
    }),
  )
  const sideMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8a3210,
      roughness: 0.58,
      metalness: 0.04,
    }),
  )

  const chars = Array.from(word)
  const built = chars.map(buildGlyphShapes)
  const totalW = built.reduce((sum, g) => sum + g.advance, 0) - 0.10
  const scale = word.length > 7 ? 1.05 : 1.34

  let curX = -totalW * 0.5
  for (const glyph of built) {
    if (glyph.shapes.length > 0) {
      const geo = trackGeo(
        new THREE.ExtrudeGeometry(glyph.shapes, {
          depth: 0.84,
          bevelEnabled: true,
          bevelThickness: 0.045,
          bevelSize: 0.03,
          bevelSegments: 2,
          curveSegments: 8,
        }),
      )
      const m = new THREE.Mesh(geo, [frontMat, sideMat])
      m.position.set(curX * scale, -0.68 * scale, 0)
      m.scale.setScalar(scale)
      m.castShadow = true
      m.receiveShadow = true
      grp.add(m)
    }
    curX += glyph.advance
  }
  return grp
}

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

  const grad = ctx.createLinearGradient(0, 0, w, h)
  grad.addColorStop(0, '#eef2f6')
  grad.addColorStop(0.5, '#e2e8f0')
  grad.addColorStop(1, '#cfd8e3')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  const peak = ins.bestMultiple && ins.bestMultiple > 1.5 ? ins.bestMultiple : 8.0
  const steps = 16
  for (let i = 1; i <= steps; i++) {
    const frac = i / (steps + 0.6)
    const y = h - frac * (h - 90)
    const val = ((peak * i) / steps).toFixed(peak >= 10 ? 0 : 1)

    ctx.strokeStyle = i % 2 === 0 ? '#64748b' : '#94a3b8'
    ctx.lineWidth = i === steps ? 4.5 : 2.4
    ctx.beginPath()
    ctx.moveTo(64, y)
    ctx.lineTo(w - 64, y)
    ctx.stroke()

    if (i % 2 === 0 || i === steps) {
      ctx.fillStyle = '#1e293b'
      ctx.font = `600 ${i === steps ? 56 : 40}px "Segoe UI", Arial, sans-serif`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'bottom'
      const unit = lang === 'tr' ? 'kat' : '×'
      ctx.fillText(`${val}${unit}`, 72, y - 10)
    }
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return trackTex(tex)
}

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

  ctx.strokeStyle = 'rgba(120, 113, 108, 0.14)'
  ctx.lineWidth = 1.5
  for (let x = 64; x < 512; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1024); ctx.stroke()
  }
  for (let y = 64; y < 1024; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke()
  }

  ctx.fillStyle = '#272422'
  ctx.font = '500 165px "Unbounded", "Plus Jakarta Sans", Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 256, 370)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return trackTex(tex)
}

function createOrigamiPaperBoatGeometry(): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry()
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
    bow, keelF, gunFR,
    keelF, keelB, gunFR,
    keelB, gunBR, gunFR,
    stern, gunBR, keelB,
    bow, gunFL, keelF,
    keelF, gunFL, keelB,
    keelB, gunFL, gunBL,
    stern, keelB, gunBL,
    bow, gunFR, sailBaseF,
    bow, sailBaseF, gunFL,
    stern, sailBaseB, gunBR,
    stern, gunBL, sailBaseB,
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

function createFishGeometry(): THREE.BufferGeometry {
  // Organic diamond-body forked-tail marine silhouette along X (+X nose, -X tail)
  const pts = [
    [0.20, 0.0, 0.0],   // 0 nose
    [0.06, 0.052, 0.0], // 1 dorsal ridge
    [-0.08, 0.024, 0.0],// 2 peduncle top
    [-0.22, 0.062, 0.0],// 3 upper fork
    [-0.15, 0.0, 0.0],  // 4 fork notch
    [-0.22, -0.058, 0.0],// 5 lower fork
    [-0.08, -0.024, 0.0],// 6 peduncle bot
    [0.06, -0.048, 0.0],// 7 belly ridge
    [0.04, 0.0, 0.026], // 8 left flank
    [0.04, 0.0, -0.026],// 9 right flank
  ]
  const tris = [
    [0, 1, 8], [1, 2, 8], [2, 6, 8], [6, 7, 8], [7, 0, 8],
    [1, 0, 9], [2, 1, 9], [6, 2, 9], [7, 6, 9], [0, 7, 9],
    [2, 3, 4], [4, 5, 6], [2, 4, 6],
  ]
  const pos: number[] = []
  for (const [a, b, c] of tris) {
    pos.push(...pts[a], ...pts[b], ...pts[c])
  }
  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geom.computeVertexNormals()
  return geom
}

function createMonolithicArchGeometry(
  outerW: number,
  outerH: number,
  archR: number,
  pillarH: number,
  depth: number,
): THREE.BufferGeometry {
  const halfW = outerW * 0.5
  const wall = new THREE.Shape()
  wall.moveTo(-halfW, 0)
  wall.lineTo(halfW, 0)
  wall.lineTo(halfW, outerH)
  wall.lineTo(-halfW, outerH)
  wall.closePath()

  const cutout = new THREE.Path()
  cutout.moveTo(-archR, 0)
  cutout.lineTo(-archR, pillarH)
  cutout.absarc(0, pillarH, archR, Math.PI, 0, true)
  cutout.lineTo(archR, 0)
  cutout.closePath()
  wall.holes.push(cutout)

  const geo = new THREE.ExtrudeGeometry(wall, {
    depth,
    bevelEnabled: true,
    bevelThickness: Math.min(0.18, depth * 0.14),
    bevelSize: Math.min(0.16, depth * 0.12),
    bevelSegments: 2,
    curveSegments: 32,
  })
  geo.translate(0, 0, -depth * 0.5)
  return geo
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
// 13-Scene Multi-Biome CinemaEngine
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

  // Isolated per-biome 3D worlds
  private s0Studio = new THREE.Scene()
  private s1Orbit = new THREE.Scene()
  private s2Boat = new THREE.Scene()
  private s3Loop = new THREE.Scene()
  private s4Swarm = new THREE.Scene()
  private s5Dominoes = new THREE.Scene()
  private s7Lamp = new THREE.Scene()
  private s8SelectAll = new THREE.Scene()
  private s9Aim = new THREE.Scene()
  private s10Dystopia = new THREE.Scene()
  private s10Oasis = new THREE.Scene()
  private s11Pile = new THREE.Scene()

  // Animated handles
  private extrudedWordGrp?: THREE.Group
  private orbitalBackdropMat?: THREE.ShaderMaterial
  private saltFlatMesh?: THREE.Mesh
  private waterlineMat?: THREE.ShaderMaterial
  private waterlineQuad?: THREE.Mesh
  private bayQuadDys?: THREE.Mesh
  private bayQuadOasis?: THREE.Mesh
  private oasisBoats: THREE.Group[] = []
  private dysBoats: THREE.Group[] = []
  private boatGroup = new THREE.Group()
  private upperChainGroup = new THREE.Group()
  private lowerAnchorGroup = new THREE.Group()
  private brokenLinks: THREE.Mesh[] = []
  private fishSchool?: THREE.InstancedMesh
  private boatBubbles?: THREE.InstancedMesh
  private bubbleSeeds: { x: number; y: number; z: number; speed: number }[] = []
  private loopRings: THREE.Mesh[] = []
  private loopOrbitMesh?: THREE.InstancedMesh
  private swarmMirrorMat?: THREE.ShaderMaterial
  private heroCardMesh?: THREE.Mesh
  private dominoSteps: THREE.Mesh[] = []
  private heroDomino?: THREE.Mesh
  private valleyMat?: THREE.ShaderMaterial
  private valleyLanterns?: THREE.InstancedMesh
  private dawnSkyQuad?: THREE.Mesh
  private lanternPoint?: THREE.PointLight
  private lanternFlame?: THREE.Mesh
  private solarSwarmGroup = new THREE.Group()
  private solarStar?: THREE.Mesh
  private aimBeamA?: THREE.ShaderMaterial
  private aimBeamB?: THREE.ShaderMaterial
  private pileSkyMat?: THREE.ShaderMaterial
  private monumentGroup = new THREE.Group()

  private disposed = false
  private signatureExtent = 10
  private splitOverride: number | null = null
  public setSplitOverride(value: number | null) {
    this.splitOverride = value === null ? null : clamp(value, 0.02, 0.98)
  }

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
      logo.complete ? Promise.resolve() : logo.decode().catch(() => { }),
      this.loadPlates(),
    ]).then(async () => {
      const scratch = document.createElement('canvas')
      scratch.width = 480
      scratch.height = 270
      const context = scratch.getContext('2d')!
      for (let scene = 0; scene < SCENE_COUNT; scene++) {
        if (this.disposed) return
        this.renderSingleAct(context, 480, 270, scene, 0.5, false, { x: 0, y: 0 })
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
      }
    })
  }

  private async loadPlates(): Promise<void> {
    const loader = new THREE.TextureLoader()
    await Promise.all([
      loader
        .loadAsync('/film/ocean-dawn.webp')
        .then(texture => {
          if (this.disposed) {
            texture.dispose()
            return
          }
          texture.colorSpace = THREE.SRGBColorSpace
          this.trackTex(texture)
          if (this.waterlineQuad) {
            this.waterlineQuad.material = this.trackMat(plateMaterial(texture, 'ocean', false, true))
          }
        })
        .catch(() => { }),
      loader
        .loadAsync('/film/coastal-futures.webp')
        .then(texture => {
          if (this.disposed) {
            texture.dispose()
            return
          }
          texture.colorSpace = THREE.SRGBColorSpace
          this.trackTex(texture)
          if (this.bayQuadOasis) {
            this.bayQuadOasis.material = this.trackMat(plateMaterial(texture, 'bay', false, false))
          }
          if (this.bayQuadDys) {
            this.bayQuadDys.material = this.trackMat(plateMaterial(texture, 'bay', true, false))
          }
        })
        .catch(() => { }),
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
    const cCol = new THREE.Color()

    // =========================================================================
    // SCENE 0 (0.80..1.00): WARM TANGERINE STUDIO 3D EXTRUDED WORD ("BETTER.")
    // =========================================================================
    this.s0Studio.background = new THREE.Color(0xf5943c)
    this.s0Studio.add(new THREE.AmbientLight(0xffe7d0, 1.38))
    const studioSun = new THREE.DirectionalLight(0xfffaf2, 2.65)
    studioSun.position.set(-7.5, 9.5, 11.5)
    studioSun.castShadow = true
    studioSun.shadow.mapSize.set(2048, 2048)
    studioSun.shadow.camera.left = -12
    studioSun.shadow.camera.right = 12
    studioSun.shadow.camera.top = 8
    studioSun.shadow.camera.bottom = -8
    studioSun.shadow.bias = -0.0004
    this.s0Studio.add(studioSun)

    const studioBackdrop = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(48, 30)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf5943c, roughness: 0.90 })),
    )
    studioBackdrop.position.z = -0.04
    studioBackdrop.receiveShadow = true
    this.s0Studio.add(studioBackdrop)

    this.extrudedWordGrp = createExtrudedStudioWordGroup(
      this.lang === 'tr' ? 'DAHA İYİ.' : 'BETTER.',
      g => this.trackGeo(g),
      m => this.trackMat(m),
    )
    this.extrudedWordGrp.position.set(0.0, -0.18, 0.04)
    this.extrudedWordGrp.rotation.y = -0.08
    this.extrudedWordGrp.rotation.z = -0.03
    this.s0Studio.add(this.extrudedWordGrp)

    // =========================================================================
    // SCENE 1 ('tower'): SALT FLAT MIRROR PULLBACK -> ORBITAL CHART MONOLITH
    // =========================================================================
    this.orbitalBackdropMat = this.trackMat(createOrbitalEarthBackdropMaterial())
    this.s1Orbit.add(this.makeFullScreenQuad(this.orbitalBackdropMat))
    this.s1Orbit.add(new THREE.AmbientLight(0xdbeafe, 0.56))
    const orbitSun = new THREE.DirectionalLight(0xfffbeb, 0.72)
    orbitSun.position.set(-14, 18, 12)
    orbitSun.castShadow = true
    orbitSun.shadow.mapSize.set(2048, 2048)
    orbitSun.shadow.camera.left = -22
    orbitSun.shadow.camera.right = 22
    orbitSun.shadow.camera.top = 75
    orbitSun.shadow.camera.bottom = -75
    this.s1Orbit.add(orbitSun)

    // Flooded golden-hour Salar de Uyuni mirror salt flat at ground level!
    this.saltFlatMesh = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(240, 200)),
      this.trackMat(createSaltFlatMaterial()),
    )
    this.saltFlatMesh.rotation.x = -Math.PI / 2
    this.saltFlatMesh.position.set(0, -18.5, -20)
    this.s1Orbit.add(this.saltFlatMesh)

    // Lone tiny silhouette figure standing on the left mirror flat for monumental scale
    const figMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x26211e }))
    const figGroup = new THREE.Group()
    const figBody = new THREE.Mesh(this.trackGeo(new THREE.CapsuleGeometry(0.14, 0.65, 4, 8)), figMat)
    figBody.position.y = 0.55
    const figHead = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.13, 8, 8)), figMat)
    figHead.position.y = 1.05
    figGroup.add(figBody, figHead)
    figGroup.position.set(-9.5, -18.5, 4.0)
    this.s1Orbit.add(figGroup)

    // Distant V-silhouette flock of birds across the horizon sky
    const birdMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x2b2520, side: THREE.DoubleSide }))
    const birdGeo = this.trackGeo(new THREE.BufferGeometry())
    birdGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-0.26, 0.06, 0, 0, 0, 0, 0.26, 0.06, 0, -0.26, 0.06, 0, 0, -0.04, 0.04, 0.26, 0.06, 0], 3),
    )
    const birds = new THREE.InstancedMesh(birdGeo, birdMat, 18)
    for (let b = 0; b < 18; b++) {
      dummy.position.set(-14 + b * 0.62, -10.5 + Math.sin(b * 1.1) * 1.4, -18 - (b % 5) * 1.5)
      dummy.rotation.set(0, 0, (b % 2 === 0 ? 1 : -1) * 0.08)
      dummy.scale.setScalar(0.55 + fraction(seed, b + 510) * 0.45)
      dummy.updateMatrix()
      birds.setMatrixAt(b, dummy.matrix)
    }
    birds.instanceMatrix.needsUpdate = true
    this.s1Orbit.add(birds)

    const paperTex = createOrbitalPaperStripTexture(this.ins, this.lang, t => this.trackTex(t))
    const paperGroup = new THREE.Group()
    paperGroup.position.set(4.6, -1.2, -1.5)
    paperGroup.rotation.x = 0.78
    paperGroup.rotation.y = -0.14
    paperGroup.rotation.z = -0.12

    const paperStrip = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(13.8, 340, 0.08).translate(0, -135.0, 0)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          map: paperTex,
          roughness: 0.90,
          metalness: 0.0,
        }),
      ),
    )
    paperStrip.receiveShadow = true
    paperGroup.add(paperStrip)

    const barRedMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.34, emissive: 0x450a0a, emissiveIntensity: 0.18 }))
    const barGreenMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.34, emissive: 0x064e3b, emissiveIntensity: 0.18 }))
    const barTrades = this.profile.trades.slice(0, 20)
    const barCount = Math.max(12, barTrades.length)
    for (let b = 0; b < barCount; b++) {
      const bf = b / Math.max(1, barCount - 1)
      const by = -140 + Math.pow(bf, 1.55) * 165.0
      const trd = barTrades[b]
      const bh = trd && trd.entryPrice > 0
        ? 0.50 + Math.min(2.6, Math.abs(Math.log2(Math.max(0.05, trd.exitPrice / trd.entryPrice))))
        : 0.50 + bf * 2.4
      const bx = 4.45 - (1 - bf) * 0.45
      const isUp = trd ? trd.exitPrice >= trd.entryPrice : b % 4 !== 2
      const seg = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, bh, 12)),
        isUp ? barGreenMat : barRedMat,
      )
      seg.position.set(bx, by, 0.16)
      seg.rotation.z = -0.14
      seg.castShadow = true
      paperGroup.add(seg)

      if (b === barCount - 1) {
        const tip = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.30, 16, 14)), barRedMat)
        tip.position.set(bx + 0.16, by + bh * 0.5, 0.18)
        tip.castShadow = true
        paperGroup.add(tip)
      }
    }
    this.s1Orbit.add(paperGroup)

    // =========================================================================
    // SCENE 2 ('boat'): SPLIT-WATERLINE ORIGAMI BOAT, 3D CAUSTIC SEABED, KELP, ROCKS, BUBBLES
    // =========================================================================
    this.waterlineMat = this.trackMat(createSplitWaterlineMaterial())
    this.waterlineQuad = this.makeFullScreenQuad(this.waterlineMat)
    this.s2Boat.add(this.waterlineQuad)
    this.s2Boat.add(new THREE.AmbientLight(0x88c9bf, 0.95))
    const boatSun = new THREE.DirectionalLight(0xfff1d0, 1.55)
    boatSun.position.set(-6, 8, 6)
    this.s2Boat.add(boatSun)
    const underwaterFill = new THREE.PointLight(0x2dd4bf, 10, 28, 1.2)
    underwaterFill.position.set(1.5, 0.5, 4)
    this.s2Boat.add(underwaterFill)

    const boatGeo = this.trackGeo(createOrigamiPaperBoatGeometry())
    const paperBoatMesh = new THREE.Mesh(boatGeo, this.trackMat(createOrigamiPaperMaterial()))
    paperBoatMesh.scale.setScalar(0.92)
    this.boatGroup.add(paperBoatMesh)
    this.boatGroup.position.set(2.45, 0.78, 0)
    this.boatGroup.rotation.y = 0.24
    this.s2Boat.add(this.boatGroup)

    // Delicate rising air bubbles streaming gently up along the anchor chain (unobstructed photoreal seabed underneath!)
    const bubbleGeo = this.trackGeo(new THREE.SphereGeometry(0.036, 10, 8))
    const bubbleMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xccfbf1,
        emissive: 0x2dd4bf,
        emissiveIntensity: 0.35,
        roughness: 0.12,
        transparent: true,
        opacity: 0.46,
      }),
    )
    this.boatBubbles = new THREE.InstancedMesh(bubbleGeo, bubbleMat, 28)
    this.bubbleSeeds = []
    for (let bb = 0; bb < 28; bb++) {
      const bf = bb / 27
      this.bubbleSeeds.push({
        x: 0.95 + bf * 1.10 + (fraction(seed, bb * 3 + 2800) - 0.5) * 0.35,
        y: -1.8 + fraction(seed, bb * 3 + 2801) * 2.35,
        z: (fraction(seed, bb * 3 + 2802) - 0.5) * 0.45,
        speed: 0.32 + fraction(seed, bb + 2900) * 0.38,
      })
    }
    this.s2Boat.add(this.boatBubbles)

    const ironMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x163836,
        roughness: 0.40,
        metalness: 0.84,
      }),
    )
    const linkGeo = this.trackGeo(new THREE.TorusGeometry(0.165, 0.044, 14, 28))
    const chainCount = 17
    const keelPivot = new THREE.Vector3(1.92, 0.65, 0)
    const catenaryPoint = (u: number): THREE.Vector3 => {
      const x = keelPivot.x + (0.45 - keelPivot.x) * Math.pow(u, 0.85)
      const y = keelPivot.y - 2.95 * u - 0.22 * Math.sin(u * Math.PI)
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
      const qAlign = new THREE.Quaternion().setFromUnitVectors(upVec, tangent)
      const qTwist = new THREE.Quaternion().setFromAxisAngle(tangent, lk % 2 === 0 ? 0.25 : Math.PI * 0.5 + 0.25)
      link.quaternion.multiplyQuaternions(qTwist, qAlign)

      if (lk < 6) {
        link.position.sub(new THREE.Vector3(1.92, 0.65, 0))
        this.upperChainGroup.add(link)
      } else if (lk === 6) {
        link.userData.restPos = p0.clone()
        link.userData.restQuat = link.quaternion.clone()
        this.s2Boat.add(link)
        this.brokenLinks.push(link)
      } else {
        this.lowerAnchorGroup.add(link)
      }
    }
    this.upperChainGroup.position.set(1.92, 0.65, 0)

    const anchorRig = new THREE.Group()
    anchorRig.position.set(0.45, -2.75, 0)
    anchorRig.rotation.z = -0.26
    const shank = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.082, 0.11, 1.95, 12)), ironMat)
    anchorRig.add(shank)
    const stock = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.056, 0.056, 1.48, 10)), ironMat)
    stock.rotation.z = Math.PI * 0.5
    stock.position.y = 0.62
    anchorRig.add(stock)
    for (const sx of [-0.76, 0.76]) {
      const ball = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.105, 12, 10)), ironMat)
      ball.position.set(sx, 0.62, 0)
      anchorRig.add(ball)
    }
    const armArc = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.76, 0.09, 10, 28, Math.PI)), ironMat)
    armArc.rotation.z = Math.PI
    armArc.position.y = -0.34
    anchorRig.add(armArc)
    for (const fx of [-0.76, 0.76]) {
      const blade = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.22, 0.45, 4)), ironMat)
      blade.position.set(fx, -0.24, 0)
      blade.rotation.z = fx < 0 ? 0.35 : -0.35
      anchorRig.add(blade)
    }
    this.lowerAnchorGroup.add(anchorRig)
    this.s2Boat.add(this.upperChainGroup, this.lowerAnchorGroup)

    // Two organic curved marine schools of translucent silver fish swirling around the chain!
    const fishGeo = this.trackGeo(createFishGeometry())
    const fishMat = this.trackMat(createSwimmingFishMaterial())
    this.fishSchool = new THREE.InstancedMesh(fishGeo, fishMat, 140)
    for (let f = 0; f < 140; f++) {
      const schoolBand = f % 2 === 0 ? 1 : -1
      const streamU = (f / 140) * Math.PI * 1.4
      const fx = -0.6 + fraction(seed, f * 3 + 1400) * 4.4 + Math.sin(streamU) * 0.45
      const fy = -1.6 + schoolBand * 0.48 + (fraction(seed, f * 3 + 1401) - 0.5) * 1.45
      const fz = -2.2 + fraction(seed, f * 3 + 1402) * 2.8
      dummy.position.set(fx, fy, fz)
      dummy.rotation.set(0, (fraction(seed, f + 1500) - 0.5) * 0.32, (fraction(seed, f + 1600) - 0.5) * 0.14)
      const fsc = 0.50 + fraction(seed, f + 1650) * 0.65
      dummy.scale.setScalar(fsc)
      dummy.updateMatrix()
      this.fishSchool.setMatrixAt(f, dummy.matrix)
    }
    this.fishSchool.instanceMatrix.needsUpdate = true
    this.s2Boat.add(this.fishSchool)

    // Underwater drifting plankton motes
    const plankPos = new Float32Array(220 * 3)
    for (let k = 0; k < 220; k++) {
      plankPos[k * 3] = (fraction(seed, k * 3 + 1700) - 0.5) * 18
      plankPos[k * 3 + 1] = -5.5 + fraction(seed, k * 3 + 1701) * 6.8
      plankPos[k * 3 + 2] = (fraction(seed, k * 3 + 1702) - 0.5) * 8
    }
    const plankGeo = this.trackGeo(new THREE.BufferGeometry())
    plankGeo.setAttribute('position', new THREE.BufferAttribute(plankPos, 3))
    this.s2Boat.add(new THREE.Points(plankGeo, this.trackMat(createDofBokehMaterial(0x5eead4, 18.0))))

    // =========================================================================
    // SCENE 3 ('loop'): THE RECURSIVE LOOP + CANDLESTICK SKYLINE + FLYWHEEL
    // =========================================================================
    this.s3Loop.background = new THREE.Color(0x06080f)
    this.s3Loop.fog = new THREE.FogExp2(0x060912, 0.015)
    this.s3Loop.add(this.buildStarfield(800, 120))
    this.s3Loop.add(new THREE.AmbientLight(0xcbd5e1, 0.8))
    const loopKey = new THREE.DirectionalLight(0xffdf9a, 3.0)
    loopKey.position.set(8, 12, 18)
    this.s3Loop.add(loopKey)

    const wetFloor = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(110, 130)),
      this.trackMat(createWetStreetMaterial()),
    )
    wetFloor.rotation.x = -Math.PI / 2
    wetFloor.position.y = -7.5
    this.s3Loop.add(wetFloor)

    // Distant glowing Solana green/red candlestick metropolis skyline + crisp thin vertical OHLC wicks!
    const greenCandleMat = this.trackMat(createCandleMaterial(0x10b981, true))
    const redCandleMat = this.trackMat(createCandleMaterial(0xef4444, true))
    const unitBox = this.trackGeo(new THREE.BoxGeometry(1, 1, 1))
    const wickGeo = this.trackGeo(new THREE.BoxGeometry(0.11, 1, 0.11))
    const wickMatG = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.72 }))
    const wickMatR = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0.72 }))
    const instG = new THREE.InstancedMesh(unitBox, greenCandleMat, 48)
    const instR = new THREE.InstancedMesh(unitBox, redCandleMat, 48)
    const instWG = new THREE.InstancedMesh(wickGeo, wickMatG, 48)
    const instWR = new THREE.InstancedMesh(wickGeo, wickMatR, 48)
    let cg = 0, cr = 0
    for (let k = 0; k < 96; k++) {
      const side = k % 2 === 0 ? -1 : 1
      const lane = Math.floor(k / 2)
      // Shifted rightward (+3.5) with lowered foreground left silhouette for crisp typography legibility!
      const x = 3.5 + side * (7.2 + (lane % 4) * 3.5 + fraction(seed, k + 7000) * 1.2)
      const pz = 24 - Math.floor(lane / 4) * 3.2
      const leftDamp = x < -2.0 ? 0.48 : 1.0
      const h = (3.5 + fraction(seed, k + 7200) * 15.5) * leftDamp
      const wh = h + 1.8 + fraction(seed, k + 7300) * 3.8
      const isG = fraction(seed, k + 7400) > 0.44
      if (isG && cg < 48) {
        dummy.position.set(x, -7.5 + h * 0.5, pz)
        dummy.scale.set(1.15, h, 1.15)
        dummy.updateMatrix()
        instG.setMatrixAt(cg, dummy.matrix)
        dummy.position.set(x, -7.5 + wh * 0.5, pz)
        dummy.scale.set(1, wh, 1)
        dummy.updateMatrix()
        instWG.setMatrixAt(cg++, dummy.matrix)
      } else if (cr < 48) {
        dummy.position.set(x, -7.5 + h * 0.5, pz)
        dummy.scale.set(1.15, h, 1.15)
        dummy.updateMatrix()
        instR.setMatrixAt(cr, dummy.matrix)
        dummy.position.set(x, -7.5 + wh * 0.5, pz)
        dummy.scale.set(1, wh, 1)
        dummy.updateMatrix()
        instWR.setMatrixAt(cr++, dummy.matrix)
      } else if (cg < 48) {
        dummy.position.set(x, -7.5 + h * 0.5, pz)
        dummy.scale.set(1.15, h, 1.15)
        dummy.updateMatrix()
        instG.setMatrixAt(cg, dummy.matrix)
        dummy.position.set(x, -7.5 + wh * 0.5, pz)
        dummy.scale.set(1, wh, 1)
        dummy.updateMatrix()
        instWG.setMatrixAt(cg++, dummy.matrix)
      }
    }
    instG.count = instWG.count = cg
    instR.count = instWR.count = cr
    instG.instanceMatrix.needsUpdate = instWG.instanceMatrix.needsUpdate = true
    instR.instanceMatrix.needsUpdate = instWR.instanceMatrix.needsUpdate = true
    this.s3Loop.add(instG, instR, instWG, instWR)

    // Machined brushed-gold & iridescent-emerald metallic gyroscopic astrolabe rings
    const flywheelCenter = new THREE.Group()
    flywheelCenter.position.set(4.8, 0.8, -11.5)
    const brushedGoldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf7c966,
        emissive: 0x451a03,
        emissiveIntensity: 0.25,
        metalness: 0.90,
        roughness: 0.18,
      }),
    )
    const emeraldAlloyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x064e3b,
        emissiveIntensity: 0.35,
        metalness: 0.88,
        roughness: 0.20,
      }),
    )
    const darkTitaniumMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.92,
        roughness: 0.16,
      }),
    )

      ;[3.4, 5.4, 7.5, 9.6].forEach((pr, idx) => {
        const ringMat = idx === 0 || idx === 2 ? brushedGoldMat : idx === 1 ? darkTitaniumMat : emeraldAlloyMat
        const ring = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(pr, idx % 2 === 0 ? 0.11 : 0.08, 16, 96)),
          ringMat,
        )
        ring.rotation.set(idx * 0.45, idx * 0.65, 0)
        flywheelCenter.add(ring)
        this.loopRings.push(ring)
      })

    const pktGeo = this.trackGeo(new THREE.BoxGeometry(0.055, 0.055, 0.18))
    const pktMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.72 }))
    this.loopOrbitMesh = new THREE.InstancedMesh(pktGeo, pktMat, 450)
    for (let i = 0; i < 450; i++) {
      const a = (i / 450) * TAU
      const rad = 3.4 + (i % 4) * 2.05 + (fraction(seed, i + 9000) - 0.5) * 0.4
      dummy.position.set(Math.cos(a) * rad, Math.sin(a) * rad, (fraction(seed, i + 9600) - 0.5) * 2.4)
      dummy.rotation.set(0, 0, a)
      dummy.scale.setScalar(1)
      dummy.updateMatrix()
      this.loopOrbitMesh.setMatrixAt(i, dummy.matrix)
    }
    this.loopOrbitMesh.instanceMatrix.needsUpdate = true
    flywheelCenter.add(this.loopOrbitMesh)
    this.s3Loop.add(flywheelCenter)

    // =========================================================================
    // SCENE 4 ('swarm'): OBSIDIAN MIRROR PLAIN + THOUSANDS OF LUMINOUS WHITE SCREENS
    // Matches recording_5.mp4 00:15-00:17 & part1.jpg row 3-4!
    // =========================================================================
    this.s4Swarm.background = new THREE.Color(0x040508)
    this.s4Swarm.fog = new THREE.FogExp2(0x05060b, 0.008)
    this.s4Swarm.add(this.buildStarfield(900, 140))
    this.s4Swarm.add(new THREE.AmbientLight(0xdbeafe, 0.52))
    const swarmSun = new THREE.DirectionalLight(0xffffff, 1.8)
    swarmSun.position.set(12, 24, 18)
    this.s4Swarm.add(swarmSun)

    this.swarmMirrorMat = this.trackMat(createObsidianMirrorMaterial())
    const obsidianFloor = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(240, 240)), this.swarmMirrorMat)
    obsidianFloor.rotation.x = -Math.PI / 2
    obsidianFloor.position.set(0, -2.5, -45)
    this.s4Swarm.add(obsidianFloor)

    // Crisp foreground glowing white Transaction Card + inverted obsidian mirror reflection
    const cardCanvas = document.createElement('canvas')
    cardCanvas.width = 512
    cardCanvas.height = 320
    const cctx = cardCanvas.getContext('2d')!
    cctx.fillStyle = '#fafaf9'
    cctx.fillRect(0, 0, 512, 320)
    cctx.strokeStyle = '#2b5cff'
    cctx.lineWidth = 4
    cctx.strokeRect(12, 12, 488, 296)
    cctx.fillStyle = '#18181b'
    cctx.font = '500 21px "IBM Plex Mono", monospace'
    const txLines = [
      `wallet: ${short(this.profile.address)}`,
      `archetype: ${this.ins.type}`,
      `sigs: ${this.profile.txCount ?? 0} verified`,
      `peak: ${this.ins.bestMultiple ? this.ins.bestMultiple.toFixed(1) + 'x ' + (this.ins.best?.symbol ?? '') : 'tracked'}`,
      `status: FINALIZED`,
    ]
    txLines.forEach((ln, li) => cctx.fillText(ln, 38, 72 + li * 48))
    const cardTex = this.trackTex(new THREE.CanvasTexture(cardCanvas))
    cardTex.colorSpace = THREE.SRGBColorSpace

    const cardGeo = this.trackGeo(new THREE.BoxGeometry(3.8, 2.35, 0.04))
    const cardFaceMat = this.trackMat(
      new THREE.MeshBasicMaterial({ map: cardTex }),
    )
    const cardReflectMat = this.trackMat(
      new THREE.MeshBasicMaterial({ map: cardTex, transparent: true, opacity: 0.24, color: 0x94a3b8 }),
    )
    this.heroCardMesh = new THREE.Mesh(cardGeo, cardFaceMat)
    this.heroCardMesh.position.set(1.3, -1.1, 0)
    this.s4Swarm.add(this.heroCardMesh)

    const cardReflection = new THREE.Mesh(cardGeo, cardReflectMat)
    cardReflection.position.set(1.3, -3.72, 0)
    cardReflection.scale.set(1, -1, 1)
    this.s4Swarm.add(cardReflection)

    // 2,400+ luminous pure-white & ice-silver screen monoliths arranged across an amphitheater sea!
    const scrTotal = 2400
    const scrGeo = this.trackGeo(new THREE.PlaneGeometry(1.15, 0.82))
    const scrMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
      }),
    )
    const screens = new THREE.InstancedMesh(scrGeo, scrMat, scrTotal)
    const scrReflMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.20,
        side: THREE.DoubleSide,
      }),
    )
    const screenReflections = new THREE.InstancedMesh(scrGeo, scrReflMat, scrTotal)
    this.signatureExtent = 28

    for (let si = 0; si < scrTotal; si++) {
      const band = Math.floor(si / 60)
      const colIdx = (si % 60) - 30
      const px = colIdx * 2.15 + (fraction(seed, si + 1000) - 0.5) * 0.75
      const pz = -8 - band * 2.35 - fraction(seed, si + 1100) * 0.9
      const py = -1.6 + Math.floor(fraction(seed, si + 1200) * 3) * 0.92 + (band > 24 ? (band - 24) * 0.28 : 0)
      const sc = 0.75 + fraction(seed, si + 1300) * 0.75

      dummy.position.set(px, py, pz)
      dummy.rotation.set(0, (fraction(seed, si + 1400) - 0.5) * 0.35, 0)
      dummy.scale.set(sc, sc, 1)
      dummy.updateMatrix()
      screens.setMatrixAt(si, dummy.matrix)

      const shade = 0.55 + fraction(seed, si + 1500) * 0.45
      cCol.setRGB(shade, shade, Math.min(1, shade * 1.02))
      screens.setColorAt(si, cCol)

      dummy.position.set(px, -2.5 - (py + 2.5), pz)
      dummy.scale.set(sc, -sc, 1)
      dummy.updateMatrix()
      screenReflections.setMatrixAt(si, dummy.matrix)
    }
    screens.instanceMatrix.needsUpdate = true
    if (screens.instanceColor) screens.instanceColor.needsUpdate = true
    screenReflections.instanceMatrix.needsUpdate = true
    this.s4Swarm.add(screens, screenReflections)

    // Backlit dark horizon mountain ridge at z = -105
    const darkRidgeGeo = this.trackGeo(new THREE.PlaneGeometry(320, 48, 96, 24))
    darkRidgeGeo.rotateX(-Math.PI / 2)
    const rPos = darkRidgeGeo.attributes.position
    for (let i = 0; i < rPos.count; i++) {
      const rx = rPos.getX(i)
      const rz = rPos.getZ(i)
      const rimH = Math.max(0, 14 - Math.abs(rz) * 0.65) * (0.45 + 0.55 * Math.sin(rx * 0.045 + 1.2) * Math.cos(rx * 0.09))
      rPos.setY(i, rimH)
    }
    darkRidgeGeo.computeVertexNormals()
    const darkRidge = new THREE.Mesh(
      darkRidgeGeo,
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0x050608 })),
    )
    darkRidge.position.set(0, -2.8, -108)
    this.s4Swarm.add(darkRidge)

    // =========================================================================
    // SCENE 5 ('dominoes'): 4-SCALE DAYLIGHT DOMINO RUN (PENCIL -> ROOM -> CITY -> 1.3 KM)
    // =========================================================================
    this.s5Dominoes.add(this.makeFullScreenQuad(this.trackMat(createDaylightSkyMaterial())))
    this.s5Dominoes.fog = new THREE.Fog(0xe2d3be, 105, 320)
    this.s5Dominoes.add(new THREE.HemisphereLight(0xcde2f5, 0xd4be9e, 1.15))

    const daySun = new THREE.DirectionalLight(0xfff1d4, 2.45)
    daySun.position.set(-34, 36, 24)
    daySun.castShadow = true
    daySun.shadow.mapSize.set(2048, 2048)
    daySun.shadow.camera.near = 4
    daySun.shadow.camera.far = 170
    daySun.shadow.camera.left = -56
    daySun.shadow.camera.right = 56
    daySun.shadow.camera.top = 54
    daySun.shadow.camera.bottom = -28
    daySun.shadow.bias = -0.0004
    this.s5Dominoes.add(daySun)

    // Sunlit warm studio oak / concrete ground
    const cityGround = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(340, 280)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0xdcccb6, roughness: 0.88 })),
    )
    cityGround.rotation.x = -Math.PI / 2
    cityGround.receiveShadow = true
    this.s5Dominoes.add(cityGround)

    const mtnGeo = this.trackGeo(new THREE.PlaneGeometry(300, 66, 192, 64))
    mtnGeo.rotateX(-Math.PI / 2)
    const mtnMesh = new THREE.Mesh(mtnGeo, this.trackMat(createRidgedMountainMaterial()))
    mtnMesh.position.set(0, -0.4, -84)
    this.s5Dominoes.add(mtnMesh)

    // Foreground Scale-1 Macro Desk Props next to Domino #1: Wooden Pencil + Lead Cone + Curl Shavings!
    const pencilGrp = new THREE.Group()
    const cedarMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xd99b4e, roughness: 0.72 }))
    const pencilBodyMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.45 }))
    const pShaft = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 2.8, 6)), pencilBodyMat)
    pShaft.rotation.z = Math.PI * 0.5
    pShaft.castShadow = true
    const pCone = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.11, 0.48, 12)), cedarMat)
    pCone.rotation.z = -Math.PI * 0.5
    pCone.position.x = 1.64
    const pTip = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.035, 0.14, 10)), this.trackMat(new THREE.MeshStandardMaterial({ color: 0x111111 })))
    pTip.rotation.z = -Math.PI * 0.5
    pTip.position.x = 1.88
    pencilGrp.add(pShaft, pCone, pTip)
    pencilGrp.position.set(-15.8, 0.12, 2.4)
    pencilGrp.rotation.y = 0.28
    this.s5Dominoes.add(pencilGrp)

    // Desk chair silhouette + red accent buildings in mid-distance Scale 2
    const chairMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xd63628, roughness: 0.55 }))
    const chairSeat = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.1, 0.15, 1.1)), chairMat)
    chairSeat.position.set(-12.2, 1.25, -4.5)
    const chairBack = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.1, 1.35, 0.15)), chairMat)
    chairBack.position.set(-12.2, 1.95, -5.0)
    this.s5Dominoes.add(chairSeat, chairBack)

    // Sunlit European neighborhood + Skyscraper skyline
    const aptGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1))
    const aptMat = this.trackMat(createDaylightCityBuildingMaterial())
    const aptMesh = new THREE.InstancedMesh(aptGeo, aptMat, 1100)
    let ai = 0
    for (let gx = 0; gx < 38; gx++) {
      for (let gz = 0; gz < 29; gz++) {
        if (ai >= 1100) break
        const px = -48 + gx * 2.65 + (fraction(seed, ai + 4100) - 0.5) * 0.55
        const pz = 26 - gz * 2.65
        if (px > -18.5 && px < 11.5 && pz > -26 && pz < 8.5) continue
        if (pz > 13.5 && px > -14 && px < 10) continue
        const isSkyscraperCluster = px > 12.5 && pz < -2 && pz > -38
        const bh = isSkyscraperCluster
          ? 5.5 + fraction(seed, ai + 4300) * 18.5
          : 1.0 + fraction(seed, ai + 4300) * 2.4
        const bw = 1.25 + fraction(seed, ai + 4500) * 0.95
        const bd = 1.25 + fraction(seed, ai + 4600) * 0.95
        dummy.position.set(px, bh * 0.5, pz)
        dummy.scale.set(bw, bh, bd)
        dummy.updateMatrix()
        aptMesh.setMatrixAt(ai, dummy.matrix)
        const pick = fraction(seed, ai + 4800)
        if (!isSkyscraperCluster && pick > 0.945) cCol.setHex(0xd9481c)
        else if (isSkyscraperCluster) cCol.setHex(0xe5e3dd)
        else cCol.setHex(0xf4efe6)
        aptMesh.setColorAt(ai, cCol)
        ai++
      }
    }
    aptMesh.count = ai
    aptMesh.instanceMatrix.needsUpdate = true
    if (aptMesh.instanceColor) aptMesh.instanceColor.needsUpdate = true
    this.s5Dominoes.add(aptMesh)

    const spireMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xd8dde4, roughness: 0.58 }))
    for (let tier = 0; tier < 5; tier++) {
      const th = 24.5 - tier * 3.8
      const tw = 0.34 + tier * 0.44
      const sPart = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(tw, th, tw)), spireMat)
      sPart.position.set(22.5, th * 0.5, -20)
      this.s5Dominoes.add(sPart)
    }

    const slabMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf4efe7, roughness: 0.54 }))
    let curDomX = -14.2
    let curDomZ = 1.4
    for (let d = 0; d < 26; d++) {
      const f = d / 25
      const sh = 0.32 * Math.pow(1.168, d)
      const sw = 0.24 + Math.pow(f, 1.65) * 4.4
      const st = 0.06 + Math.pow(f, 1.7) * 0.48
      const stepDist = 0.22 + sh * 0.072
      curDomX += stepDist * 0.80
      curDomZ -= stepDist * 0.65

      const slab = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(st, sh, sw).translate(0, sh / 2, 0)), slabMat)
      slab.position.set(curDomX, st * 0.12, curDomZ)
      slab.rotation.z = -0.32 * (1 - f * 0.12)
      slab.rotation.y = 0.38
      slab.castShadow = true
      this.s5Dominoes.add(slab)
      this.dominoSteps.push(slab)
    }

    const monoText = this.ins.bestMultiple !== null ? `${this.ins.bestMultiple.toFixed(1)}×` : '30'
    const monoFrontTex = createMonolithFaceTexture(monoText, t => this.trackTex(t))
    const monoLeftLitMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfffcf5,
        emissive: 0x261d12,
        emissiveIntensity: 0.12,
        roughness: 0.50,
      }),
    )
    const monoSideMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xece6dc, roughness: 0.58 }))
    const monoFaceMat = this.trackMat(new THREE.MeshStandardMaterial({ map: monoFrontTex, color: 0xf0eee8, roughness: 0.56 }))
    this.heroDomino = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(7.2, 21.0, 2.4).translate(0, 10.5, 0)),
      [monoSideMat, monoLeftLitMat, monoSideMat, monoSideMat, monoFaceMat, monoSideMat],
    )
    this.heroDomino.position.set(4.8, 0.0, -13.8)
    this.heroDomino.rotation.y = -0.30
    this.heroDomino.castShadow = true
    this.s5Dominoes.add(this.heroDomino)

    // =========================================================================
    // SCENE 7 ('lamp'): NOCTURNAL ROLLING VALLEY -> 900 LANTERNS -> GOLDEN DAWN
    // =========================================================================
    this.s7Lamp.background = new THREE.Color(0x030407)
    this.s7Lamp.add(this.buildStarfield(1100, 150))

    // Sculpted rolling mountain terrain displacing a high-res plane
    const valGeo = this.trackGeo(new THREE.PlaneGeometry(240, 240, 96, 96))
    valGeo.rotateX(-Math.PI / 2)
    const vp = valGeo.attributes.position
    for (let i = 0; i < vp.count; i++) {
      const vx = vp.getX(i)
      const vz = vp.getZ(i)
      const hill =
        Math.sin(vx * 0.045) * Math.cos(vz * 0.04) * 3.8 +
        Math.sin(vx * 0.11 + vz * 0.08) * 1.4 +
        (vz < -42 ? Math.pow((-vz - 42) / 55, 1.35) * 16.0 : 0)
      vp.setY(i, hill - 3.6)
    }
    valGeo.computeVertexNormals()
    this.valleyMat = this.trackMat(createNocturnalValleyMaterial())
    const valMesh = new THREE.Mesh(valGeo, this.valleyMat)
    this.s7Lamp.add(valMesh)

    this.s7Lamp.add(new THREE.AmbientLight(0x1f2937, 0.28))
    this.lanternPoint = new THREE.PointLight(0xffdca8, 14, 58, 1.2)
    this.lanternPoint.position.set(0, -1.6, -2.0)
    this.s7Lamp.add(this.lanternPoint)

    // Single foreground golden lantern + subtle halo
    const lanternPost = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.06, 0.09, 1.9, 8)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65, metalness: 0.5 })),
    )
    lanternPost.position.set(0, -2.65, -2.0)
    this.s7Lamp.add(lanternPost)

    const lanternCore = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.28, 20, 16)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfff3d6 })),
    )
    lanternCore.position.set(0, -1.7, -2.0)
    this.s7Lamp.add(lanternCore)

    this.lanternFlame = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(3.6, 3.6)),
      this.trackMat(createCoronaRaysMaterial()),
    )
    this.lanternFlame.position.set(0, -1.7, -2.0)
    this.s7Lamp.add(this.lanternFlame)

    // 900 Community Lantern Points scattered across the distant dark hills
    const lGeo = this.trackGeo(new THREE.SphereGeometry(0.22, 6, 6))
    const lMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xffc864, transparent: true, opacity: 0.92 }))
    this.valleyLanterns = new THREE.InstancedMesh(lGeo, lMat, 900)
    for (let i = 0; i < 900; i++) {
      const vx = (fraction(seed, i * 2 + 23000) - 0.5) * 165
      const vz = -10 - fraction(seed, i * 2 + 23001) * 125
      const vy =
        Math.sin(vx * 0.045) * Math.cos(vz * 0.04) * 3.8 +
        Math.sin(vx * 0.11 + vz * 0.08) * 1.4 +
        (vz < -42 ? Math.pow((-vz - 42) / 55, 1.35) * 16.0 : 0) -
        3.2
      dummy.position.set(vx, vy, vz)
      dummy.scale.setScalar(0.55 + fraction(seed, i + 24000) * 0.95)
      dummy.updateMatrix()
      this.valleyLanterns.setMatrixAt(i, dummy.matrix)
    }
    this.valleyLanterns.instanceMatrix.needsUpdate = true
    this.s7Lamp.add(this.valleyLanterns)

    // Warm Golden Dawn horizon bloom behind distant mountain range
    this.dawnSkyQuad = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(380, 120)),
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xf59e42,
          transparent: true,
          opacity: 0.0,
          fog: false,
        }),
      ),
    )
    this.dawnSkyQuad.position.set(0, 22, -138)
    this.s7Lamp.add(this.dawnSkyQuad)

    // =========================================================================
    // SCENE 8 ('selectall'): FIERY SOLAR FURNACE & 6 SWEEPING DYSON RIBBONS (06-select-all-sun.jpg)
    // =========================================================================
    this.s8SelectAll.background = new THREE.Color(0x050403)
    this.s8SelectAll.add(this.buildStarfield(950, 140))
    this.s8SelectAll.add(new THREE.AmbientLight(0xffe4cc, 0.36))

    const starPos = new THREE.Vector3(3.6, -0.1, 0)
    const starLight = new THREE.PointLight(0xffa94d, 28, 95, 1.15)
    starLight.position.copy(starPos)
    this.s8SelectAll.add(starLight)

    const coronaQuad = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(36, 36)),
      this.trackMat(createCoronaRaysMaterial()),
    )
    coronaQuad.position.set(starPos.x, starPos.y, -2.8)
    this.s8SelectAll.add(coronaQuad)

    this.solarStar = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(3.08, 64, 48)),
      this.trackMat(createSolarStarMaterial()),
    )
    this.solarStar.position.copy(starPos)
    this.s8SelectAll.add(this.solarStar)

    const tileGeo = this.trackGeo(new THREE.BoxGeometry(0.068, 0.045, 0.015))
    const tileMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.90 }))
    const swarmMesh = new THREE.InstancedMesh(tileGeo, tileMat, 11000)
    for (let i = 0; i < 11000; i++) {
      const band = i % 6
      const along = i / 11000
      const u = along * TAU * 1.18 - 0.9
      const ribbonWidth = (fraction(seed, i + 12000) - 0.5) * 0.64
      const rad = 3.88 + band * 0.58 + ribbonWidth * 0.45
      const inc = (band % 2 === 0 ? 1 : -1) * (0.24 + band * 0.065)
      const lx = Math.cos(u) * rad * 1.40
      const lz = Math.sin(u) * rad
      const ly = lx * Math.sin(inc) + Math.cos(u * 1.4 + band) * 0.45 + ribbonWidth * 0.38

      dummy.position.set(starPos.x + lx, starPos.y + ly, starPos.z + lz)
      dummy.lookAt(starPos)
      const sc = 0.72 + fraction(seed, i + 15000) * 0.64
      dummy.scale.set(sc, sc, 1)
      dummy.updateMatrix()
      swarmMesh.setMatrixAt(i, dummy.matrix)

      const cp = fraction(seed, i + 18000)
      if (cp < 0.36) cCol.setHex(0x4a200d)
      else if (cp < 0.72) cCol.setHex(0x8c7b6b)
      else cCol.setHex(0xb8b8c0)
      swarmMesh.setColorAt(i, cCol)
    }
    swarmMesh.instanceMatrix.needsUpdate = true
    if (swarmMesh.instanceColor) swarmMesh.instanceColor.needsUpdate = true
    this.solarSwarmGroup.add(swarmMesh)
    this.s8SelectAll.add(this.solarSwarmGroup)

    // =========================================================================
    // SCENE 9 ('aim'): SEPIA COSMIC SPACE + DIVERGING HIGHWAYS + NO UNDO (07-no-undo-menu.jpg)
    // =========================================================================
    this.s9Aim.background = new THREE.Color(0x050507)
    this.s9Aim.add(this.makeFullScreenQuad(this.trackMat(createRelativisticSpaceMaterial())))
    this.s9Aim.add(this.buildStarfield(1400, 150))
    this.s9Aim.add(new THREE.HemisphereLight(0xd8e5dd, 0x122329, 1.5))

    // Beam A: Left trajectory from tiny #2b5cff PowerPoint box
    const curveLeft = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-14.5, -1.6, 2),
      new THREE.Vector3(-8.2, -1.0, -8),
    ])
    this.aimBeamA = this.trackMat(createEnergyBeamMaterial(0xfef3c7, 0xf59e0b))
    this.s9Aim.add(new THREE.Mesh(this.trackGeo(new THREE.TubeGeometry(curveLeft, 40, 0.11, 10, false)), this.aimBeamA))

    const curveRight = new THREE.CatmullRomCurve3([
      new THREE.Vector3(3.4, 0.45, -38),
      new THREE.Vector3(6.2, -2.4, -14),
      new THREE.Vector3(9.4, -6.2, 6),
    ])
    this.aimBeamB = this.trackMat(createEnergyBeamMaterial(0xfffbeb, 0xfbbf24))
    this.s9Aim.add(new THREE.Mesh(this.trackGeo(new THREE.TubeGeometry(curveRight, 64, 0.16, 12, false)), this.aimBeamB))

    // =========================================================================
    // SCENE 10 ('futures'): LIVING 3D BAY WATER, SAILBOATS + COASTAL PLATES
    // =========================================================================
    const makeSailboat = (hullCol: number, sailCol: number) => {
      const g = new THREE.Group()
      const hull = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.55, 0.14, 0.22)),
        this.trackMat(new THREE.MeshBasicMaterial({ color: hullCol })),
      )
      const sail = new THREE.Mesh(
        this.trackGeo(new THREE.ConeGeometry(0.24, 0.62, 3)),
        this.trackMat(new THREE.MeshBasicMaterial({ color: sailCol })),
      )
      sail.position.y = 0.38
      g.add(hull, sail)
      return g
    }

    this.bayQuadDys = this.makeFullScreenQuad(this.trackMat(createBaySkyMaterial(true)))
    this.s10Dystopia.add(this.bayQuadDys)
    const dysWater = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(75, 42)),
      this.trackMat(createBayWaterMaterial(true)),
    )
    dysWater.rotation.x = -Math.PI / 2
    dysWater.position.set(0, -1.6, -14)
    this.s10Dystopia.add(dysWater)
    for (let sb = 0; sb < 3; sb++) {
      const b = makeSailboat(0x2d323a, 0x6b7280)
      b.position.set(-2.5 + sb * 2.8, -1.5, -10 - sb * 4)
      this.s10Dystopia.add(b)
      this.dysBoats.push(b)
    }
    const ashPos = new Float32Array(280 * 3)
    for (let k = 0; k < 280; k++) {
      ashPos[k * 3] = (fraction(seed, k * 3 + 31000) - 0.5) * 18
      ashPos[k * 3 + 1] = (fraction(seed, k * 3 + 31001) - 0.5) * 10
      ashPos[k * 3 + 2] = -2 - fraction(seed, k * 3 + 31002) * 10
    }
    const ashGeo = this.trackGeo(new THREE.BufferGeometry())
    ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPos, 3))
    this.s10Dystopia.add(new THREE.Points(ashGeo, this.trackMat(createDofBokehMaterial(0x9ca3af, 11.0))))

    this.bayQuadOasis = this.makeFullScreenQuad(this.trackMat(createBaySkyMaterial(false)))
    this.s10Oasis.add(this.bayQuadOasis)
    const oasisWater = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(75, 42)),
      this.trackMat(createBayWaterMaterial(false)),
    )
    oasisWater.rotation.x = -Math.PI / 2
    oasisWater.position.set(0, -1.6, -14)
    this.s10Oasis.add(oasisWater)
    for (let sb = 0; sb < 5; sb++) {
      const b = makeSailboat(0xfafaf9, sb % 2 === 0 ? 0xffffff : 0xfef3c7)
      b.position.set(-2.2 + sb * 2.1, -1.5, -9 - sb * 3.5)
      this.s10Oasis.add(b)
      this.oasisBoats.push(b)
    }
    const pollenPos = new Float32Array(220 * 3)
    for (let k = 0; k < 220; k++) {
      pollenPos[k * 3] = (fraction(seed, k * 3 + 32000) - 0.5) * 18
      pollenPos[k * 3 + 1] = (fraction(seed, k * 3 + 32001) - 0.5) * 10
      pollenPos[k * 3 + 2] = -2 - fraction(seed, k * 3 + 32002) * 10
    }
    const pollenGeo = this.trackGeo(new THREE.BufferGeometry())
    pollenGeo.setAttribute('position', new THREE.BufferAttribute(pollenPos, 3))
    this.s10Oasis.add(new THREE.Points(pollenGeo, this.trackMat(createDofBokehMaterial(0xfef3c7, 9.5))))

    const exits = this.profile.trades.filter(t => t.laterHigh !== null && t.exitPrice > 0).slice(0, 6)
    exits.forEach((trd, idx) => {
      const ratio = Math.max(1, trd.laterHigh! / trd.exitPrice)
      const spread = 0.35 + Math.min(2.6, Math.log2(ratio) * 0.55)
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-4.0, -0.4, -18),
        new THREE.Vector3(2.8 + idx * 0.35, -0.2 + spread * 0.25, -10),
        new THREE.Vector3(10.5 + idx * 0.45, 0.2 + spread * 0.35, -2),
      ])
      const fMat = this.trackMat(createEnergyBeamMaterial(0xfde68a, 0xf59e0b))
      this.s9Aim.add(new THREE.Mesh(this.trackGeo(new THREE.TubeGeometry(c, 32, 0.018, 6, false)), fMat))
    })

    // =========================================================================
    // SCENE 11 ('pile'): SKY-SCRAPING EXPONENTIAL CURVE WALL + PEACH-TO-BLUE SKY
    // =========================================================================
    this.pileSkyMat = this.trackMat(createExponentialPileSkyMaterial())
    this.s11Pile.add(this.makeFullScreenQuad(this.pileSkyMat))
    this.s11Pile.add(new THREE.HemisphereLight(0xfff1dc, 0x8fa8c8, 1.35))

    const pileFloor = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(340, 340)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe6ddd2, roughness: 0.88 })),
    )
    pileFloor.rotation.x = -Math.PI / 2
    pileFloor.position.y = -3.0
    this.s11Pile.add(pileFloor)

    // Monumental 3D curved architectural ramp/wall soaring seamlessly up into clouds!
    const rampCols = 16
    const rampRows = 72
    const rampW = 24
    const rampPos = new Float32Array((rampCols + 1) * (rampRows + 1) * 3)
    const rampUv = new Float32Array((rampCols + 1) * (rampRows + 1) * 2)
    const rampIdx: number[] = []
    for (let r = 0; r <= rampRows; r++) {
      const f = r / rampRows
      const py = -3.0 + Math.pow(f, 4.2) * 145.0
      const pz = 16.0 - f * 78.0
      for (let c = 0; c <= rampCols; c++) {
        const u = c / rampCols
        const px = 2.0 + (u - 0.5) * rampW
        const vIdx = r * (rampCols + 1) + c
        rampPos[vIdx * 3] = px
        rampPos[vIdx * 3 + 1] = py
        rampPos[vIdx * 3 + 2] = pz
        rampUv[vIdx * 2] = u
        rampUv[vIdx * 2 + 1] = f
      }
    }
    for (let r = 0; r < rampRows; r++) {
      for (let c = 0; c < rampCols; c++) {
        const a = r * (rampCols + 1) + c
        const b = a + 1
        const d = a + (rampCols + 1)
        const e = d + 1
        rampIdx.push(a, b, d, b, e, d)
      }
    }
    const rampGeo = this.trackGeo(new THREE.BufferGeometry())
    rampGeo.setAttribute('position', new THREE.BufferAttribute(rampPos, 3))
    rampGeo.setAttribute('uv', new THREE.BufferAttribute(rampUv, 2))
    rampGeo.setIndex(rampIdx)
    rampGeo.computeVertexNormals()
    const rampMesh = new THREE.Mesh(rampGeo, this.trackMat(createCurveWallMaterial()))
    this.s11Pile.add(rampMesh)

    const priced = this.ins.holdings.filter(h => h.value !== null && h.value > 0)
    const totVal = priced.reduce((s, h) => s + h.value!, 0)
    const blueShare = totVal > 0 ? priced.reduce((s, h) => s + (h.blue ? h.value! : 0), 0) / totVal : 0.35
    this.monumentGroup.position.set(16.0, 2.5, -14.0)
    this.monumentGroup.scale.setScalar(0.68)
    this.monumentGroup.add(
      new THREE.Mesh(
        this.trackGeo(createRibbonKnotGeometry(this.profile.address, this.ins.type, blueShare)),
        this.trackMat(createSculptureMaterial()),
      ),
    )
    this.s11Pile.add(this.monumentGroup)
  }

  private setupActCameraAndMotion(
    scene: number,
    t: number,
    clockTime: number,
    aspect: number,
    parallax: Parallax,
    reduced: boolean,
  ): THREE.Scene | null {
    const portrait = aspect < 0.9
    const pBoost = portrait ? 16 : 0
    const setRoll = (rad: number) => {
      this.camera.up.set(Math.sin(rad), Math.cos(rad), 0).normalize()
    }
    setRoll(0)

    switch (scene) {
      case 0: {
        if (t < 0.80) return null
        const lt = clamp((t - 0.80) / 0.20)
        const pop = 1 - Math.pow(1 - clamp(lt * 2.2), 4)
        this.camera.fov = 38 + pBoost
        this.camera.position.set(parallax.x * 0.5, parallax.y * 0.35, (portrait ? 23 : 14.8) - pop * 1.6)
        this.camera.lookAt(0, -0.1, 0)
        if (this.extrudedWordGrp) {
          this.extrudedWordGrp.rotation.y = -0.14 + lt * 0.16 + parallax.x * 0.10
          this.extrudedWordGrp.rotation.x = 0.08 - lt * 0.08
        }
        this.camera.updateProjectionMatrix()
        return this.s0Studio
      }

      case 1: {
        // Salt Flat Mirror Pullback -> Tilting Up into Orbital Stratosphere alongside the towering Chart Monolith!
        const tiltClimb = reduced ? 0.85 : smoothstep(0.32, 0.94, t)
        const pullBack = reduced ? 0.5 : smoothstep(0.0, 0.42, t)
        if (this.orbitalBackdropMat) this.orbitalBackdropMat.uniforms.uClimb.value = tiltClimb
        if (this.saltFlatMesh) this.saltFlatMesh.visible = tiltClimb < 0.88
        setRoll((1 - tiltClimb) * -0.02)
        this.camera.fov = (42 + tiltClimb * 12) + pBoost
        this.camera.position.set(
          1.2 - tiltClimb * 2.2 + parallax.x * 0.5,
          -14.5 + pullBack * 2.0 + tiltClimb * 34.0 + parallax.y * 0.4,
          12.0 + pullBack * 12.0 + tiltClimb * 14.0,
        )
        this.camera.lookAt(
          3.2 - tiltClimb * 0.4,
          -13.8 + tiltClimb * 18.0,
          -1.5 + tiltClimb * 4.0,
        )
        this.camera.updateProjectionMatrix()
        return this.s1Orbit
      }

      case 2: {
        // SCENE 2 ('boat'): Split-Waterline Origami Boat, Rising Bubbles, 140 Swimming Fish & Catenary Anchor Snap!
        const snap = reduced ? 0 : smoothstep(0.62, 0.88, t)
        if (this.waterlineMat) this.waterlineMat.uniforms.uSnap.value = snap

        if (this.boatBubbles) {
          const bd = new THREE.Object3D()
          for (let bi = 0; bi < this.bubbleSeeds.length; bi++) {
            const bs = this.bubbleSeeds[bi]
            const yMod = ((bs.y + clockTime * bs.speed + 1.8) % 2.35) - 1.8
            const wobble = Math.sin(clockTime * 3.0 + bi) * 0.05
            bd.position.set(bs.x + wobble, yMod, bs.z)
            bd.scale.setScalar(0.55 + ((bi % 4) * 0.14))
            bd.updateMatrix()
            this.boatBubbles.setMatrixAt(bi, bd.matrix)
          }
          this.boatBubbles.instanceMatrix.needsUpdate = true
        }

        const snapAge = Math.max(0, t - 0.62)
        const impactShake = !reduced && snapAge > 0 && snapAge < 0.18 ? Math.exp(-snapAge * 20.0) * 0.11 : 0
        const sx = Math.sin(clockTime * 48.0) * impactShake
        const sy = Math.cos(clockTime * 56.0) * impactShake

        const bob = Math.sin(clockTime * 1.35) * 0.06
        const sailAway = snap * snap * 2.5
        this.boatGroup.position.set(2.45 - sailAway * 0.85, 0.78 + bob + snap * 0.42, -sailAway * 0.30)
        this.boatGroup.rotation.z = Math.sin(clockTime * 1.25) * 0.035 + snap * 0.05

        const pendulum = snap > 0 ? Math.sin(snapAge * 14.0) * Math.exp(-snapAge * 4.5) * 0.42 + snap * 0.28 : 0
        this.upperChainGroup.position.set(1.92 - sailAway * 0.85, 0.65 + bob + snap * 0.42, -sailAway * 0.30)
        this.upperChainGroup.rotation.z = pendulum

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

        setRoll(Math.sin(clockTime * 0.25) * 0.004)
        const liftView = snap * 0.55
        const dip = smoothstep(0.08, 0.34, t) * (1 - snap * 0.85)
        this.camera.fov = 41 + pBoost
        this.camera.position.set(sx + parallax.x * 0.3, 0.15 - dip * 0.58 + liftView + sy + parallax.y * 0.2, 12.2 - dip * 0.45)
        this.camera.lookAt(0, -0.25 + liftView * 0.6, 0)
        this.camera.updateProjectionMatrix()
        return this.s2Boat
      }

      case 3:
        return null

      case 4: {
        // SCENE 4 ('swarm'): Close-up on 1 luminous white Card -> Obsidian Mirror Sea of 2,400+ Screens!
        const pull = reduced ? 0.85 : Math.pow(smoothstep(0.06, 0.88, t), 1.38)
        if (this.swarmMirrorMat) this.swarmMirrorMat.uniforms.uIntensity.value = 0.4 + pull * 1.15
        setRoll(Math.sin(pull * Math.PI) * 0.035)
        this.camera.fov = 42 + pull * 12 + pBoost
        this.camera.position.set(
          1.3 - pull * 3.8 + parallax.x * 0.8,
          -0.9 + pull * 6.8 + parallax.y * 0.6,
          (portrait ? 11 : 6.2) + pull * 26.0,
        )
        this.camera.lookAt(1.3 - pull * 1.5, -1.1 + pull * 1.2, -pull * 28.0)
        this.camera.updateProjectionMatrix()
        return this.s4Swarm
      }

      case 5: {
        // 4-Scale Continuous Daylight Domino Pullback (Macro Pencil #1 -> Books/Chair -> Neighborhood -> 1.3km Topple!)
        const rev = reduced ? 1 : smoothstep(0.02, 0.80, t)
        this.dominoSteps.forEach((s, idx) => {
          const stepT = clamp((rev * 28.5 - idx) / 2.2)
          s.scale.y = Math.max(0.05, stepT)
        })
        if (this.heroDomino) {
          const topple = reduced ? 0 : smoothstep(0.84, 0.99, t)
          this.heroDomino.rotation.x = topple * 0.58
        }
        const crane = reduced ? 1 : Math.pow(smoothstep(0.04, 0.86, t), 1.35)
        setRoll((1 - crane) * -0.025)
        this.camera.fov = (40 + crane * 5) + pBoost
        this.camera.position.set(
          -15.4 + crane * 15.0 + parallax.x * 0.8,
          0.65 + crane * 9.8 + parallax.y * 0.5,
          3.8 + crane * 25.2,
        )
        this.camera.lookAt(-13.4 + crane * 17.4, 0.35 + crane * 8.4, 1.8 - crane * 15.5)
        this.camera.updateProjectionMatrix()
        return this.s5Dominoes
      }

      case 6:
        return null

      case 7: {
        // SCENE 7 ('lamp'): Single Lantern -> 900 Valley Lanterns -> Golden Sunrise Cresting Mountains!
        const lanternPhase = reduced ? 1 : smoothstep(0.28, 0.62, t)
        const dawnPhase = reduced ? 1 : smoothstep(0.58, 0.94, t)
        const pull = reduced ? 0.88 : smoothstep(0.04, 0.92, t)

        if (this.valleyMat) {
          this.valleyMat.uniforms.uPoolRadius.value = 5.5 + lanternPhase * 12.0 + dawnPhase * 65.0
          this.valleyMat.uniforms.uLanternGlow.value = lanternPhase
          this.valleyMat.uniforms.uDawn.value = dawnPhase
        }
        if (this.valleyLanterns) {
          this.valleyLanterns.visible = lanternPhase > 0.02
          const lMat = this.valleyLanterns.material as THREE.MeshBasicMaterial
          lMat.opacity = lanternPhase * (1 - dawnPhase * 0.65)
        }
        if (this.dawnSkyQuad) {
          const dMat = this.dawnSkyQuad.material as THREE.MeshBasicMaterial
          dMat.opacity = dawnPhase * 0.78
        }
        if (this.lanternPoint) this.lanternPoint.intensity = 14 + lanternPhase * 12 + dawnPhase * 24
        if (this.lanternFlame) {
          const s = 0.85 + Math.sin(clockTime * 3.8) * 0.08
          this.lanternFlame.scale.setScalar(s)
        }
        setRoll(Math.sin(pull * Math.PI) * 0.025)
        this.camera.fov = (42 + pull * 12) + pBoost
        this.camera.position.set(parallax.x * 1.1, 0.6 + pull * 12.5 + parallax.y * 0.8, 7.5 + pull * 24.0)
        this.camera.lookAt(0, -1.6 + dawnPhase * 6.5, -12 - pull * 28)
        this.camera.updateProjectionMatrix()
        return this.s7Lamp
      }

      case 8: {
        // SCENE 8 ('selectall'): Solar Star + 11,000 Metallic Dyson Collector Ribbons
        if (this.solarStar) this.solarStar.rotation.y = clockTime * 0.09
        this.solarSwarmGroup.rotation.y = clockTime * 0.11
        const dolly = reduced ? 1 : smoothstep(0.0, 0.48, t)
        setRoll((1 - dolly) * 0.05)
        this.camera.fov = 42 + pBoost
        this.camera.position.set(
          2.0 - dolly * 2.4 + parallax.x * 0.7,
          0.5 - dolly * 0.35 + parallax.y * 0.5,
          (portrait ? 19 : 9.4) + dolly * 7.8,
        )
        this.camera.lookAt(portrait ? 3.5 : 2.3 - dolly * 1.4, 0, 0)
        this.camera.updateProjectionMatrix()
        return this.s8SelectAll
      }

      case 9: {
        // SCENE 9 ('aim'): Dark Cosmos + 1° Diverging Alignment Laser Beams + Edit->Undo
        const reach = reduced ? 1 : smoothstep(0.02, 0.44, t)
        if (this.aimBeamA) this.aimBeamA.uniforms.uProgress.value = reach
        if (this.aimBeamB) this.aimBeamB.uniforms.uProgress.value = reach
        setRoll(-0.02 * (1 - smoothstep(0.35, 0.55, t)))
        this.camera.fov = 48 + pBoost
        this.camera.position.set(-1.5 + reach * 1.5 + parallax.x * 0.6, 1.4 + parallax.y * 0.5, (portrait ? 20 : 14.2) - reach * 0.8)
        this.camera.lookAt(0, -0.6, -16)
        this.camera.updateProjectionMatrix()
        return this.s9Aim
      }

      case 10: {
        // SCENE 10 ('futures'): Dual-Scissor Living 3D Bay Water & Gliding Sailboats
        this.oasisBoats.forEach((b, i) => {
          b.position.x = -2.2 + i * 2.1 + Math.sin(clockTime * 0.25 + i) * 0.6
          b.rotation.z = Math.sin(clockTime * 1.4 + i) * 0.04
        })
        this.dysBoats.forEach((b, i) => {
          b.rotation.z = Math.sin(clockTime * 1.1 + i) * 0.05
        })
        this.camera.fov = 42 + pBoost
        this.camera.position.set(parallax.x * 0.55, 0.4 + parallax.y * 0.35, 11.5 - t * 1.4)
        this.camera.lookAt(parallax.x * 0.25, -0.2, -8)
        this.camera.updateProjectionMatrix()
        return this.s10Oasis
      }

      case 11: {
        // SCENE 11 ('pile'): Dizzying Plunge down Sheer White Exponential Monument Wall -> Gaze Skyward!
        const plunge = reduced ? 1 : smoothstep(0.0, 0.58, t)
        const gazeUp = reduced ? 0.8 : smoothstep(0.45, 0.96, t)
        const camY = 58.0 * Math.pow(1 - plunge, 2.2) + 2.2
        const camZ = 4.0 + plunge * 22.0
        const camX = -8.5 + gazeUp * 1.5 + parallax.x * 0.8
        const lookY = 8.0 + 18.0 * gazeUp
        if (this.pileSkyMat) this.pileSkyMat.uniforms.uCamPitch.value = gazeUp * 0.65
        this.monumentGroup.rotation.y = clockTime * 0.22 + parallax.x * 0.3
        this.camera.fov = (44 + gazeUp * 10) + pBoost
        this.camera.position.set(camX, camY + parallax.y * 0.5, camZ)
        this.camera.lookAt(2.5, lookY, -14.0 - gazeUp * 18.0)
        this.camera.updateProjectionMatrix()
        return this.s11Pile
      }

      default:
        return null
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

    if (scene === 0 && effectiveT < 0.80) {
      renderAct0Opening(ctx, w, h, effectiveT, this.profile, this.ins, this.lang, this.hide, this.logo)
      return
    }
    if (scene === 3) {
      renderAct3BauhausLoop(ctx, w, h, effectiveT, this.profile, this.ins, this.lang, this.logo)
      return
    }
    if (scene === 6) {
      renderAct6WarpingCalendar(ctx, w, h, effectiveT, this.profile, this.ins, this.lang, this.logo)
      return
    }
    if (scene === 12) {
      renderAct12QuestionsSlide(ctx, w, h, effectiveT, this.profile, this.ins, this.lang, this.hide, this.logo)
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
      pipe.composer.setSize(targetW, targetH)
      pipe.bloomPass.setSize(targetW, targetH)
      pipe.width = targetW
      pipe.height = targetH
    }

    const aspect = targetW / targetH
    this.camera.aspect = aspect
    const clockTime = ((scene + effectiveT) / SCENE_COUNT) * DURATION_SEC
    for (const u of this.timeUniforms) u.value = clockTime
    for (const a of this.aspectUniforms) a.value = aspect
    pipe.gradePass.uniforms.uTime.value = clockTime

    const activeScene = this.setupActCameraAndMotion(
      scene,
      effectiveT,
      clockTime,
      aspect,
      reduced ? { x: 0, y: 0 } : parallax,
      reduced,
    )

    if (scene === 10) {
      // DUAL-WORLD SCISSOR SPLIT-WIPE: Same Coastal Bay — Dystopia (left) ↔ Sunlit Oasis (right)!
      const wipe = reduced ? 0.84 : smoothstep(0.14, 0.76, effectiveT) * 0.86
      const frac = this.splitOverride ?? (1 - wipe)
      const splitX = Math.round(targetW * frac)

      pipe.renderer.setScissorTest(true)
      if (splitX > 0) {
        pipe.renderer.setScissor(0, 0, splitX, targetH)
        pipe.renderer.render(this.s10Dystopia, this.camera)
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
      drawAct10SplitEdge(ctx, (splitX / targetW) * w, w, h, s, this.lang)
      drawSceneEditorialText(ctx, w, h, scene, effectiveT, this.profile, this.ins, this.lang, this.logo)
      ctx.restore()
      return
    }

    if (activeScene) {
      if (pipe.envTexture && activeScene.environment !== pipe.envTexture && scene !== 0 && scene !== 5 && scene !== 10 && scene !== 11) {
        activeScene.environment = pipe.envTexture
        activeScene.environmentIntensity = 0.52
      }
      // Tailored bloom per biome (no blown-out white washes or solid glow rectangles!)
      pipe.bloomPass.strength = scene === 0 || scene === 1 || scene === 5 || scene === 11 ? 0.08 : scene === 4 ? 0.16 : scene === 7 ? 0.22 : scene === 8 ? 0.30 : scene === 9 ? 0.38 : 0.26
      pipe.bloomPass.threshold = scene === 0 || scene === 1 || scene === 5 || scene === 11 ? 0.96 : scene === 4 ? 0.92 : scene === 7 ? 0.90 : scene === 8 ? 0.92 : 0.86

      pipe.renderer.setScissorTest(false)
      pipe.renderPass.scene = activeScene
      pipe.renderPass.camera = this.camera
      pipe.composer.render()
    }

    ctx.save()
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(pipe.renderer.domElement, 0, 0, w, h)

    if (scene === 0 && effectiveT >= 0.80) {
      drawAct0ExtrudedOverlay(ctx, w, h, s, this.logo)
    } else {
      if (scene === 8) drawAct8SelectAllOverlay(ctx, w, h, effectiveT, s)
      if (scene === 9) drawAct9NoUndoOverlay(ctx, w, h, effectiveT, this.lang, s)
      drawSceneEditorialText(ctx, w, h, scene, effectiveT, this.profile, this.ins, this.lang, this.logo)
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
    const rawT = clamp(Number.isFinite(t) ? t : 0)

    if (reduced) {
      const staticT = scene === 11 ? 0.30 : scene === 12 ? 0.88 : 0.72
      this.renderSingleAct(ctx, w, h, scene, staticT, true, { x: 0, y: 0 })
      return
    }

    const actDur = DURATION_SEC / SCENE_COUNT
    const globalSec = clamp((scene + rawT) * actDur, 0, DURATION_SEC)
    const halfOverlap = HALF_OVERLAP_SEC

    if (Math.abs(globalSec / actDur - 10) > 1.25 && this.splitOverride !== null) {
      this.splitOverride = null
    }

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
          const uA = continuousActTime(actA, globalSec, halfOverlap)
          const uB = continuousActTime(actB, globalSec, halfOverlap)

          const targetW = Math.max(1, Math.round(w))
          const targetH = Math.max(1, Math.round(h))
          if (pipe.width !== targetW || pipe.height !== targetH) {
            pipe.renderer.setSize(targetW, targetH, false)
            pipe.composer.setSize(targetW, targetH)
            pipe.bloomPass.setSize(targetW, targetH)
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

    const uCur = continuousActTime(scene, globalSec, halfOverlap)
    this.renderSingleAct(ctx, w, h, scene, uCur, false, parallax)
  }

  public renderThumb(ctx: CanvasRenderingContext2D, w: number, h: number, scene: number): void {
    const thumbT = scene === 0 ? 0.90 : scene === 12 ? 0.88 : scene === 11 ? 0.30 : 0.65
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
