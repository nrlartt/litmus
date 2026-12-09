'use client'

import { MeshReflectorMaterial } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { COLORS } from '@/src/config/constants'
import { formatUsd } from '@/src/story/format'
import type { StoryJSON } from '@/src/story/types'
import { aspectToNumber } from '../../camera/fitCamera'
import { applyCameraLife, clamp, lerp, smoother } from '../../ease'
import { FilmGrade, GRADES } from '../../post/FilmGrade'
import { GRADIENT_SKY_FRAGMENT, GRADIENT_SKY_VERTEX } from '../../shaders/gradientSky.glsl'
import { useFilmStore } from '../../store'
import { SCENES } from '../../timeline'
import { clamp01, projectBoxToStagePct } from '../../utils/color'
import { drawAgendaChartSlide, resolveCssFontFamily } from '../00-report/slideCanvas'
import { mapTowerData } from './mapping'

const PAGE_COUNT = 56
const TOWER_SCENE = SCENES[1]

/**
 * Generates a soft procedural billboard cloud alpha texture on a 512² canvas.
 */
function createCloudTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')
  if (ctx) {
    ctx.clearRect(0, 0, 512, 512)
    const puffs = [
      [175, 275, 125],
      [258, 225, 148],
      [345, 275, 118],
      [252, 295, 134],
    ]
    for (const [x, y, r] of puffs) {
      const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r)
      g.addColorStop(0, 'rgba(255, 255, 255, 0.9)')
      g.addColorStop(0.55, 'rgba(244, 247, 252, 0.42)')
      g.addColorStop(1, 'rgba(255, 255, 255, 0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * Creates a crisp paper page front-edge / face strip texture showing "Day N · $val".
 */
function createPageLabelTexture(label: string, sansFamily: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 128
  const ctx = c.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#F7F4EC'
    ctx.fillRect(0, 0, 1024, 128)
    ctx.strokeStyle = 'rgba(58, 68, 86, 0.22)'
    ctx.lineWidth = 3
    ctx.strokeRect(2, 2, 1020, 124)

    ctx.fillStyle = '#3A4456'
    ctx.font = `500 38px ${sansFamily}`
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillText(label, 38, 66)

    // Subtle right-aligned rule accent
    ctx.fillStyle = '#D9DEE7'
    ctx.fillRect(720, 58, 250, 10)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function createUnavailablePaperTexture(text: string, serifFamily: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 576
  const ctx = c.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#F7F4EC'
    ctx.fillRect(0, 0, 1024, 576)
    ctx.strokeStyle = 'rgba(58, 68, 86, 0.18)'
    ctx.lineWidth = 4
    ctx.strokeRect(8, 8, 1008, 560)
    ctx.fillStyle = '#6A7485'
    ctx.font = `400 44px ${serifFamily}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 512, 288)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * Computes stack page twist & position deterministically so pages look physically stacked.
 */
function buildPageConfigs(
  heightMeters: number,
  story: StoryJSON,
  seed: number,
): Array<{ y: number; rotY: number; offsetX: number; label: string; labelSlot: number }> {
  const pts = story.curve30d.points
  const configs: Array<{ y: number; rotY: number; offsetX: number; label: string; labelSlot: number }> = []
  const maxTwist = (3.5 * Math.PI) / 180
  const yStart = 0.08
  const ySpan = Math.max(2.4, heightMeters - yStart)

  for (let i = 0; i < PAGE_COUNT; i++) {
    const t = i / (PAGE_COUNT - 1)
    const h = Math.sin((i + 1) * 12.9898 + seed * 0.13) * 43758.5453
    const frac = h - Math.floor(h)
    const rotY = (frac * 2 - 1) * maxTwist
    const offsetX = Math.sin(i * 0.65 + seed * 0.05) * 0.055

    const dayNum = Math.max(1, Math.min(30, Math.round(lerp(1, 30, t))))
    let label = `Day ${dayNum}`
    if (pts && pts.length > 0) {
      const ptIdx = Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))
      label = `Day ${dayNum} · ${formatUsd(pts[ptIdx].usd)}`
    } else if (story.totals.totalUsd.raw === 0) {
      label = `Day ${dayNum} · $0`
    }

    configs.push({
      y: yStart + t * ySpan,
      rotY,
      offsetX,
      label,
      labelSlot: i % 7,
    })
  }
  return configs
}

export function TowerScene3D({
  story,
  masterTimeRef,
}: {
  story: StoryJSON
  masterTimeRef: React.MutableRefObject<number>
}) {
  const gpuTier = useFilmStore(s => s.gpuTier)
  const aspect = useFilmStore(s => s.aspect)
  const reducedMotion = useFilmStore(s => s.reducedMotion)
  const setSelectionBox = useFilmStore(s => s.setSelectionBox)
  const setDebugMapping = useFilmStore(s => s.setDebugMapping)

  const mapped = useMemo(() => mapTowerData(story), [story])

  useEffect(() => {
    setDebugMapping(mapped.debugText)
  }, [mapped.debugText, setDebugMapping])
  const pages = useMemo(
    () => buildPageConfigs(mapped.heightMeters, story, story.seed || 1),
    [mapped.heightMeters, story],
  )

  const tubeRef = useRef<THREE.Mesh>(null)
  const tipDotRef = useRef<THREE.Mesh>(null)
  const cloudGroupRef = useRef<THREE.Group>(null)
  const dirLightRef = useRef<THREE.DirectionalLight>(null)

  // Sky uniforms held cleanly via state so useFrame never mutates a useMemo output
  const [skyUniforms] = useState(() => ({
    uTopColor: { value: new THREE.Color('#1D549F') },
    uMidColor: { value: new THREE.Color('#7BA5D0') },
    uHorizonColor: { value: new THREE.Color('#CBD8E4') },
  }))

  // Reusable camera look target & scratch Box3 (zero per-frame allocations)
  const lookTargetRef = useRef(new THREE.Vector3(0, 1.4, 0))
  const scratchBoxRef = useRef(new THREE.Box3())
  const scratchMinRef = useRef(new THREE.Vector3())
  const scratchMaxRef = useRef(new THREE.Vector3())
  const boxActiveRef = useRef(false)

  // Build standing Agenda/Excel base slide CanvasTexture (continuity with #report Slide 2)
  const baseSlideTex = useMemo(() => {
    if (typeof document === 'undefined') return null
    const sans = resolveCssFontFamily('--font-sans', 'sans-serif')
    const c = document.createElement('canvas')
    const pts = story.curve30d.points ?? [{ usd: 100 }, { usd: 140 }, { usd: 210 }]
    drawAgendaChartSlide(c, pts, sans)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    return tex
  }, [story.curve30d.points])

  // Build 7 sampled "Day N · $val" strip textures reused across the 28 sheets
  const labelTextures = useMemo(() => {
    if (typeof document === 'undefined') return []
    const sans = resolveCssFontFamily('--font-sans', 'sans-serif')
    const indices = [0, 4, 9, 14, 18, 23, 27]
    return indices.map(idx => {
      const cfg = pages[Math.min(pages.length - 1, idx)]
      return createPageLabelTexture(cfg?.label ?? 'Day 1', sans)
    })
  }, [pages])

  const unavailableTex = useMemo(() => {
    if (typeof document === 'undefined' || mapped.variant === 'normal') return null
    const serif = resolveCssFontFamily('--font-serif', 'Georgia, serif')
    return createUnavailablePaperTexture(
      mapped.curveNote ?? 'History unavailable',
      serif,
    )
  }, [mapped.variant, mapped.curveNote])

  const cloudTex = useMemo(() => {
    if (typeof document === 'undefined') return null
    return createCloudTexture()
  }, [])

  // Build glowing crimson 3D curve TubeGeometry along front face of stacked pages
  const curveResources = useMemo(() => {
    if (mapped.chartLocalPoints.length < 2) return null
    const stackOffsetX = aspect === '9:16' ? 0.24 : 0.72
    const worldPts = mapped.chartLocalPoints.map(pt => {
      const wx = stackOffsetX + clamp((pt.x / 1.2) * 0.78, -0.78, 0.78)
      const wy = mapped.faceCenterY + pt.y * 0.84 + 0.25
      const wz = 0.51
      return new THREE.Vector3(wx, Math.max(0.35, Math.min(mapped.heightMeters * 0.9, wy)), wz)
    })

    const spline = new THREE.CatmullRomCurve3(worldPts, false, 'centripetal', 0.5)
    const tubularSegments = 96
    const geo = new THREE.TubeGeometry(spline, tubularSegments, 0.018, 10, false)
    const indexCount = geo.index ? geo.index.count : geo.attributes.position.count
    return {
      geo,
      spline,
      indexCount,
      endPoint: worldPts[worldPts.length - 1],
    }
  }, [mapped, aspect])

  useEffect(() => {
    return () => {
      baseSlideTex?.dispose()
      for (const t of labelTextures) t.dispose()
      unavailableTex?.dispose()
      cloudTex?.dispose()
      curveResources?.geo.dispose()
    }
  }, [baseSlideTex, labelTextures, unavailableTex, cloudTex, curveResources])

  // Pre-seed soft billboard clouds encircling middle/upper stack
  const cloudNodes = useMemo(() => {
    const seeds = mapped.cloudSeeds
    const items: Array<{ pos: [number, number, number]; scale: number; opacity: number; speed: number }> = []
    const baseY = mapped.heightMeters * 0.56
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 + seeds[i % 3] * 1.1
      const radius = 2.6 + (i % 4) * 1.45
      const y = baseY + ((i % 5) - 2) * 0.65
      items.push({
        pos: [Math.cos(angle) * radius, y, Math.sin(angle) * radius - 1.2],
        scale: 3.4 + (i % 3) * 1.5,
        opacity: 0.36 + (i % 3) * 0.14,
        speed: (i % 2 === 0 ? 1 : -1) * (0.04 + (i % 4) * 0.015),
      })
    }
    return items
  }, [mapped.heightMeters, mapped.cloudSeeds])

  useFrame(({ camera, clock }) => {
    const cam = camera as THREE.PerspectiveCamera
    const t = clamp(masterTimeRef.current - TOWER_SCENE.start, 0, TOWER_SCENE.duration)
    const aspectRatio = aspectToNumber(aspect)
    const portraitZoom = aspectRatio < 0.7 ? 1.88 : aspectRatio < 1.1 ? 1.25 : 1.0
    const H = mapped.heightMeters
    const stackOffsetX = aspect === '9:16' ? 0.24 : 0.72

    // 3-beat choreography over 16s:
    // 0..3s: Pullback from standing Agenda/Excel slide & bottom sheets
    // 3..11s: Smoother crane-up following the page stack and crimson 3D tube
    // 11..16s: Cloud-sea summit hold above the horizon
    let camX = 0
    let camY = 1.1
    let camZ = 4.2
    let lookX = 0
    let lookY = 1.0
    let fov = 38

    if (t < 3.0) {
      const k0 = smoother(t / 3.0)
      camX = lerp(-0.85, -1.55, k0)
      camY = lerp(0.95, 1.55, k0)
      camZ = lerp(2.8, 4.65, k0) * portraitZoom
      lookX = lerp(-0.45, 0.0, k0)
      lookY = lerp(0.75, 1.5, k0)
      fov = lerp(35, 39, k0)
    } else if (t < 11.0) {
      const k1 = smoother((t - 3.0) / 8.0)
      camX = lerp(-1.55, 1.65, k1)
      camY = lerp(1.55, H * 0.92 + 0.4, k1)
      camZ = lerp(4.65, 4.45, k1) * portraitZoom
      lookX = lerp(0.0, 0.05, k1)
      lookY = lerp(1.5, H * 0.82, k1)
      fov = lerp(39, 43, k1)
    } else {
      const k2 = smoother((t - 11.0) / 5.0)
      camX = lerp(1.65, 2.15, k2)
      camY = lerp(H * 0.92 + 0.4, H + 0.65, k2)
      camZ = lerp(4.45, 4.85, k2) * portraitZoom
      lookX = lerp(0.05, 0.0, k2)
      lookY = lerp(H * 0.82, H * 0.9, k2)
      fov = lerp(43, 44, k2)
    }

    cam.position.set(camX, camY, camZ)
    if (cam instanceof THREE.PerspectiveCamera) {
      cam.fov = fov
      cam.updateProjectionMatrix()
    }
    lookTargetRef.current.set(lookX + stackOffsetX * 0.45, lookY, 0)
    cam.lookAt(lookTargetRef.current)
    if (cam instanceof THREE.PerspectiveCamera) {
      applyCameraLife(cam, clock.getElapsedTime(), reducedMotion)
    }

    // Progressive curve reveal via setDrawRange (t = 1.6s -> 10.6s)
    if (tubeRef.current && curveResources) {
      const curveK = smoother((t - 1.6) / 9.0)
      const count = Math.max(0, Math.floor(curveResources.indexCount * curveK))
      curveResources.geo.setDrawRange(0, count)

      if (tipDotRef.current) {
        if (curveK > 0.02) {
          const tipPos = curveResources.spline.getPointAt(Math.min(1, curveK))
          tipDotRef.current.position.copy(tipPos)
          tipDotRef.current.visible = true
        } else {
          tipDotRef.current.visible = false
        }
      }
    }

    // Slow horizontal drift on billboard clouds
    if (cloudGroupRef.current && !reducedMotion) {
      const children = cloudGroupRef.current.children
      for (let i = 0; i < children.length; i++) {
        const node = cloudNodes[i]
        if (node) {
          children[i].position.x = node.pos[0] + Math.sin(t * node.speed * 4.0 + i) * 0.45
          children[i].lookAt(cam.position)
        }
      }
    }

    // Project summit selection box during 9.6s..12.8s
    if (t >= 9.6 && t <= 12.8) {
      const targetPt = curveResources
        ? curveResources.endPoint
        : new THREE.Vector3(0, H * 0.88, 0.5)
      scratchMinRef.current.set(targetPt.x - 0.35, targetPt.y - 0.22, targetPt.z - 0.1)
      scratchMaxRef.current.set(targetPt.x + 0.35, targetPt.y + 0.22, targetPt.z + 0.1)
      scratchBoxRef.current.set(scratchMinRef.current, scratchMaxRef.current)
      const box = projectBoxToStagePct(scratchBoxRef.current, cam, 1.5)
      if (box) {
        boxActiveRef.current = true
        setSelectionBox({
          ...box,
          label: mapped.totalUsdDisplay,
          showLabel: true,
          fill: false,
          thickness: 2.2,
          visible: true,
        })
      }
    } else if (boxActiveRef.current) {
      boxActiveRef.current = false
      setSelectionBox(null)
    }
  })

  const skyGeo = useMemo(() => new THREE.SphereGeometry(68, 28, 20), [])
  const pageGeo = useMemo(() => new THREE.BoxGeometry(1.6, 0.085, 0.9), [])
  const stackOffsetX = aspect === '9:16' ? 0.24 : 0.72

  useEffect(() => {
    return () => {
      skyGeo.dispose()
      pageGeo.dispose()
    }
  }, [skyGeo, pageGeo])

  return (
    <>
      <fog attach="fog" args={['#BECAD5', 14, 52]} />

      {/* Sky dome: zenith #2F6BAD -> horizon #BECAD5 */}
      <mesh geometry={skyGeo}>
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          vertexShader={GRADIENT_SKY_VERTEX}
          fragmentShader={GRADIENT_SKY_FRAGMENT}
          uniforms={skyUniforms}
        />
      </mesh>

      {/* Sunrise illumination */}
      <ambientLight intensity={0.48} color="#DCE7F3" />
      <hemisphereLight args={['#B9D3EE', '#9D968B', 0.62]} />
      <directionalLight
        ref={dirLightRef}
        position={[7, mapped.heightMeters + 6, 8]}
        intensity={2.1}
        color="#FFF0D6"
        castShadow={gpuTier !== 'low'}
        shadow-mapSize={[1024, 1024]}
      />

      {/* Wet reflective sunrise ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[90, 90]} />
        {gpuTier === 'low' ? (
          <meshStandardMaterial color="#B8B2A8" roughness={0.45} metalness={0.15} />
        ) : (
          <MeshReflectorMaterial
            blur={[400, 100]}
            resolution={gpuTier === 'high' ? 1024 : 512}
            mixBlur={0.9}
            mixStrength={1.4}
            roughness={0.15}
            depthScale={0.5}
            minDepthThreshold={0.4}
            maxDepthThreshold={1.4}
            color="#B8B2A8"
            metalness={0.35}
            mirror={0.45}
          />
        )}
      </mesh>

      {/* Standing base chart slide from #report Slide 2 (1.6 x 0.9 m) */}
      {baseSlideTex && (
        <mesh position={[stackOffsetX - 1.25, 0.46, 0.52]} rotation={[-0.14, 0.26, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.6, 0.9, 0.024]} />
          <meshStandardMaterial map={baseSlideTex} roughness={0.62} metalness={0.04} />
        </mesh>
      )}

      {/* Vertical stack of 56 physical slide sheets (1.6 x 0.9 m, +/-3.5 deg twist) */}
      <group position={[stackOffsetX, 0, 0]}>
        {pages.map((p, idx) => {
          const isTop = idx === pages.length - 1
          const edgeTex = labelTextures[p.labelSlot]
          return (
            <group key={idx} position={[p.offsetX, p.y, 0]} rotation={[0, p.rotY, 0]}>
              <mesh geometry={pageGeo} castShadow={idx % 3 === 0} receiveShadow>
                <meshStandardMaterial color="#F5F2EA" roughness={0.78} metalness={0.02} />
              </mesh>
              {/* Crisp front edge label plate ("Day N · $val" in Geist 500 #3A4456) */}
              {edgeTex && idx % 6 === 0 && (
                <mesh position={[0, 0.002, 0.452]}>
                  <planeGeometry args={[1.56, 0.075]} />
                  <meshBasicMaterial map={edgeTex} />
                </mesh>
              )}
              {isTop && unavailableTex && (
                <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[1.56, 0.86]} />
                  <meshStandardMaterial map={unavailableTex} roughness={0.82} />
                </mesh>
              )}
            </group>
          )
        })}
      </group>

      {/* Glowing crimson 3D curve climbing the stack */}
      {curveResources && (
        <group>
          <mesh ref={tubeRef} geometry={curveResources.geo}>
            <meshStandardMaterial
              color="#E5372A"
              emissive="#E5372A"
              emissiveIntensity={1.6}
              roughness={0.28}
              toneMapped={false}
            />
          </mesh>
          <mesh ref={tipDotRef} visible={false}>
            <sphereGeometry args={[0.048, 16, 16]} />
            <meshStandardMaterial
              color="#FF6B5B"
              emissive="#E5372A"
              emissiveIntensity={2.1}
              toneMapped={false}
            />
          </mesh>
        </group>
      )}

      {/* Billboard cloud sea encircling mid/upper stack */}
      {cloudTex && (
        <group ref={cloudGroupRef}>
          {cloudNodes.map((c, idx) => (
            <mesh key={idx} position={c.pos}>
              <planeGeometry args={[c.scale, c.scale * 0.62]} />
              <meshBasicMaterial
                map={cloudTex}
                transparent
                opacity={c.opacity}
                depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      )}

      <EffectComposer multisampling={0}>
        <Bloom
          intensity={gpuTier === 'low' ? 0 : 0.38}
          luminanceThreshold={1.1}
          luminanceSmoothing={0.25}
          mipmapBlur
        />
        <FilmGrade {...GRADES.tower} />
      </EffectComposer>
    </>
  )
}

/**
 * Pure G2 Unbounded 300 white headline + concise subline overlay over the rising stack,
 * with zero blurred cards or translucent dark scrims.
 */
export function TowerOverlay2D({ story }: { story: StoryJSON }) {
  const localTime = useFilmStore(s => s.sceneLocalTime)
  const aspect = useFilmStore(s => s.aspect)
  const setSelectionBox = useFilmStore(s => s.setSelectionBox)

  const mapped = useMemo(() => mapTowerData(story), [story])

  // Format rolling USD counter up during climb (2.5s..10.5s)
  const countK = smoother((localTime - 2.2) / 8.0)
  const shownUsd =
    mapped.variant === 'empty'
      ? '$0'
      : mapped.totalUsdRaw > 0
        ? formatUsd(mapped.totalUsdRaw * lerp(0.18, 1.0, countK))
        : mapped.totalUsdDisplay

  const sceneDuration = TOWER_SCENE.duration
  const headlineOpacity = clamp01((localTime - 1.4) / 0.9) * (1 - clamp01((localTime - (sceneDuration - 0.9)) / 0.7))
  const flashAlpha = clamp01((localTime - (sceneDuration - 0.65)) / 0.65)

  useEffect(() => {
    return () => setSelectionBox(null)
  }, [setSelectionBox])

  const secondaryLine =
    mapped.variant === 'normal' && mapped.change30dRaw !== null
      ? `30d ${mapped.change30dDisplay}.`
      : mapped.curveNote
        ? `${mapped.curveNote}.`
        : 'Current net balance.'

  return (
    <div className="pointer-events-none absolute inset-0 z-20 select-none overflow-hidden">
      {/* Pure G2 top-left headline directly on sky/cloud plate — zero backdrop-blur or card box */}
      <div
        className="absolute"
        style={{
          left: aspect === '9:16' ? '7%' : '6%',
          top: aspect === '9:16' ? '5%' : '9%',
          maxWidth: aspect === '9:16' ? '86%' : '46%',
          opacity: headlineOpacity,
          transform: `translateY(${(1 - clamp01((localTime - 1.4) / 0.9)) * 18}px)`,
        }}
      >
        <h2
          className="font-light tracking-[-0.025em] text-white tabular-nums"
          style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 300,
            fontSize:
              aspect === '9:16'
                ? 'clamp(28px, calc(64 / 1080 * 100cqw), 64px)'
                : 'clamp(32px, calc(80 / 1920 * 100cqw), 80px)',
            lineHeight: 1.05,
            textShadow: '0 2px 24px rgba(14, 26, 46, 0.42)',
          }}
        >
          {shownUsd}.
          <br />
          {secondaryLine}
        </h2>

        <p
          className="mt-3 text-white/85"
          style={{
            fontFamily: 'var(--font-sans)',
            fontWeight: 400,
            fontSize:
              aspect === '9:16'
                ? 'clamp(14px, calc(24 / 1080 * 100cqw), 24px)'
                : 'clamp(14px, calc(22 / 1920 * 100cqw), 22px)',
            lineHeight: 1.4,
            textShadow: '0 1px 12px rgba(14, 26, 46, 0.45)',
          }}
        >
          Today&apos;s holdings priced across 30 days.
        </p>
      </div>

      {/* Match-cut sunrise glow into #boat horizon */}
      {flashAlpha > 0 && (
        <div
          aria-hidden="true"
          className="absolute inset-0 z-30"
          style={{
            opacity: flashAlpha,
            background: `radial-gradient(circle at 52% 48%, ${COLORS.sunsetGold} 0%, #EFE3CE 78%)`,
          }}
        />
      )}
    </div>
  )
}
