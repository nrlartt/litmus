'use client'

import { ContactShadows, RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import gsap from 'gsap'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { COLORS } from '@/src/config/constants'
import { formatUsd } from '@/src/story/format'
import type { StoryJSON } from '@/src/story/types'
import { aspectToNumber, fitCamera } from '../../camera/fitCamera'
import { GRADIENT_SKY_FRAGMENT, GRADIENT_SKY_VERTEX } from '../../shaders/gradientSky.glsl'
import { useFilmStore } from '../../store'
import { clamp01, lerp, projectBoxToStagePct } from '../../utils/color'
import { resolveCssFontFamily } from '../00-report/slideCanvas'
import { mapTowerData } from './mapping'
import { FilmGrade, GRADES } from '../../post/FilmGrade'
import { CityScape, CurveStaircase } from './cityscape'

function easePower2InOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}

function easeSineInOut(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2
}

function easeExpoIn(t: number): number {
  return t === 0 ? 0 : Math.pow(2, 10 * t - 10)
}

/**
 * Generates a soft procedural billboard cloud alpha texture on an offscreen 512² canvas.
 */
function createCloudTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')
  if (ctx) {
    ctx.clearRect(0, 0, 512, 512)
    const puffs = [
      [180, 270, 120],
      [260, 230, 145],
      [345, 275, 115],
      [250, 290, 130],
    ]
    for (const [x, y, r] of puffs) {
      const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r)
      g.addColorStop(0, 'rgba(255, 255, 255, 0.92)')
      g.addColorStop(0.55, 'rgba(255, 255, 255, 0.45)')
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
 * Builds a thick ribbon + gradient area-fill BufferGeometry for the 30d equity curve
 * so draw-on animates cleanly via `setDrawRange` with zero per-frame allocations.
 */
function buildChartGeometries(
  pts: Array<{ x: number; y: number }>,
  faceHeight: number,
): { lineGeo: THREE.BufferGeometry; fillGeo: THREE.BufferGeometry; totalLineVerts: number; totalFillVerts: number } {
  const linePositions: number[] = []
  const fillPositions: number[] = []
  const fillColors: number[] = []

  const halfWidth = 0.036
  const baseBottom = -faceHeight * 0.45
  const fillR = 0.761 // rich crimson fill on cream concrete
  const fillG = 0.2
  const fillB = 0.227

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    const nx = (-dy / len) * halfWidth
    const ny = (dx / len) * halfWidth

    // Quad (2 triangles) for thick crisp line
    linePositions.push(
      a.x - nx, a.y - ny, 0.008,
      b.x - nx, b.y - ny, 0.008,
      b.x + nx, b.y + ny, 0.008,
      a.x - nx, a.y - ny, 0.008,
      b.x + nx, b.y + ny, 0.008,
      a.x + nx, a.y + ny, 0.008,
    )

    // Quad (2 triangles) for shaded gradient area under line down to bottom
    fillPositions.push(
      a.x, baseBottom, 0.002,
      b.x, baseBottom, 0.002,
      b.x, b.y, 0.002,
      a.x, baseBottom, 0.002,
      b.x, b.y, 0.002,
      a.x, a.y, 0.002,
    )
    fillColors.push(
      fillR, fillG, fillB, 0.0,
      fillR, fillG, fillB, 0.0,
      fillR, fillG, fillB, 0.28,
      fillR, fillG, fillB, 0.0,
      fillR, fillG, fillB, 0.28,
      fillR, fillG, fillB, 0.28,
    )
  }

  const lineGeo = new THREE.BufferGeometry()
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3))
  const totalLineVerts = linePositions.length / 3

  const fillGeo = new THREE.BufferGeometry()
  fillGeo.setAttribute('position', new THREE.Float32BufferAttribute(fillPositions, 3))
  fillGeo.setAttribute('color', new THREE.Float32BufferAttribute(fillColors, 4))
  const totalFillVerts = fillPositions.length / 3

  return { lineGeo, fillGeo, totalLineVerts, totalFillVerts }
}

function createStudioGridTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#E3DED5'
    ctx.fillRect(0, 0, 512, 512)
    ctx.strokeStyle = 'rgba(120, 110, 95, 0.22)'
    ctx.lineWidth = 2
    const step = 64
    for (let i = 0; i <= 512; i += step) {
      ctx.beginPath()
      ctx.moveTo(i, 0)
      ctx.lineTo(i, 512)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, i)
      ctx.lineTo(512, i)
      ctx.stroke()
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(48, 48)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createTowerPanelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#F1ECE4'
    ctx.fillRect(0, 0, 256, 256)
    ctx.strokeStyle = 'rgba(110, 100, 88, 0.16)'
    ctx.lineWidth = 2
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath()
      ctx.moveTo(i, 0)
      ctx.lineTo(i, 256)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, i)
      ctx.lineTo(256, i)
      ctx.stroke()
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function drawUnavailableFace(canvas: HTMLCanvasElement, text: string, serifFamily: string) {
  canvas.width = 1024
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, 1024, 1024)
  ctx.fillStyle = '#8A8F98'
  ctx.font = `400 72px ${serifFamily}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const words = text.split(' ')
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width > 820 && line) {
      lines.push(line)
      line = w
    } else {
      line = test
    }
  }
  if (line) lines.push(line)
  const lh = 92
  const startY = 512 - ((lines.length - 1) * lh) / 2
  lines.forEach((l, i) => ctx.fillText(l, 512, startY + i * lh))
}

export function TowerScene3D({
  story,
  masterTimeRef,
}: {
  story: StoryJSON
  masterTimeRef: React.MutableRefObject<number>
}) {
  const aspect = useFilmStore(s => s.aspect)
  const gpuTier = useFilmStore(s => s.gpuTier)
  const reducedMotion = useFilmStore(s => s.reducedMotion)
  const setSelectionBox = useFilmStore(s => s.setSelectionBox)
  const setDebugMapping = useFilmStore(s => s.setDebugMapping)

  const mapped = useMemo(() => mapTowerData(story), [story])
  const H = mapped.heightMeters
  const curveValues = useMemo(
    () => (story.curve30d.points ?? []).map(p => p.usd),
    [story.curve30d.points],
  )

  useEffect(() => {
    setDebugMapping(mapped.debugText)
  }, [mapped.debugText, setDebugMapping])

  const skyUniforms = useMemo(
    () => ({
      uZenithColor: { value: new THREE.Color('#B9C9D8') },
      uHorizonColor: { value: new THREE.Color('#F3EDE3') },
      uOpacity: { value: 1 },
    }),
    [],
  )

  const dotRef = useRef<THREE.Mesh>(null)
  const figureHeadRef = useRef<THREE.Mesh>(null)
  const lineMeshRef = useRef<THREE.Mesh>(null)
  const fillMeshRef = useRef<THREE.Mesh>(null)
  const cloudMatRefs = useRef<Array<THREE.SpriteMaterial | null>>([])
  const groundMatRef = useRef<THREE.MeshStandardMaterial>(null)
  const towerMatRef = useRef<THREE.MeshStandardMaterial>(null)
  const unavailMatRef = useRef<THREE.MeshBasicMaterial>(null)
  const chartCountsRef = useRef({ lineVerts: 0, fillVerts: 0, segCount: 0 })
  const lastBoxKeyRef = useRef('')

  // Procedural cloud billboard & architectural ground grid textures (disposed cleanly)
  useEffect(() => {
    const tex = createCloudTexture()
    const gridTex = createStudioGridTexture()
    cloudMatRefs.current.forEach(mat => {
      if (mat) {
        mat.map = tex
        mat.needsUpdate = true
      }
    })
    if (groundMatRef.current) {
      groundMatRef.current.map = gridTex
      groundMatRef.current.needsUpdate = true
    }
    const panelTex = createTowerPanelTexture()
    panelTex.repeat.set(1, Math.max(1, Math.round(H / 3)))
    if (towerMatRef.current) {
      towerMatRef.current.map = panelTex
      towerMatRef.current.needsUpdate = true
    }
    return () => {
      tex.dispose()
      gridTex.dispose()
      panelTex.dispose()
    }
  }, [H])

  // Chart ribbon & gradient area-fill geometries
  useEffect(() => {
    if (mapped.variant !== 'normal' || mapped.chartLocalPoints.length < 2) {
      chartCountsRef.current = { lineVerts: 0, fillVerts: 0, segCount: 0 }
      return
    }
    const { lineGeo, fillGeo, totalLineVerts, totalFillVerts } = buildChartGeometries(
      mapped.chartLocalPoints,
      mapped.faceHeight,
    )
    chartCountsRef.current = {
      lineVerts: totalLineVerts,
      fillVerts: totalFillVerts,
      segCount: Math.max(1, mapped.chartLocalPoints.length - 1),
    }

    if (lineMeshRef.current) {
      lineMeshRef.current.geometry.dispose()
      lineMeshRef.current.geometry = lineGeo
    }
    if (fillMeshRef.current) {
      fillMeshRef.current.geometry.dispose()
      fillMeshRef.current.geometry = fillGeo
    }

    return () => {
      lineGeo.dispose()
      fillGeo.dispose()
    }
  }, [mapped])

  // Unavailable / Empty face text texture
  useEffect(() => {
    if (mapped.variant === 'normal') return
    let alive = true
    const c = document.createElement('canvas')
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    const text =
      mapped.variant === 'empty'
        ? '$0. The tower stands anyway.'
        : 'Price history unavailable'

    const draw = () => {
      if (!alive) return
      const serif = resolveCssFontFamily('--font-serif', 'Georgia, serif')
      drawUnavailableFace(c, text, serif)
      tex.needsUpdate = true
      if (unavailMatRef.current) {
        unavailMatRef.current.map = tex
        unavailMatRef.current.needsUpdate = true
      }
    }
    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.ready.then(draw)
    } else {
      draw()
    }
    return () => {
      alive = false
      tex.dispose()
    }
  }, [mapped.variant])

  const camFit = useMemo(() => {
    const box = new THREE.Box3(
      new THREE.Vector3(-2.1, 0, -2.0),
      new THREE.Vector3(2.5, H + 0.6, 2.6),
    )
    return fitCamera(box, aspectToNumber(aspect), 35, aspect === '9:16' ? 1.25 : 1.15)
  }, [aspect, H])

  const faceBox = useMemo(
    () =>
      new THREE.Box3(
        new THREE.Vector3(-mapped.faceWidth / 2, mapped.faceCenterY - mapped.faceHeight / 2, 1.48),
        new THREE.Vector3(mapped.faceWidth / 2, mapped.faceCenterY + mapped.faceHeight / 2, 1.56),
      ),
    [mapped.faceWidth, mapped.faceCenterY, mapped.faceHeight],
  )

  const gridYs = useMemo(() => {
    const half = mapped.faceHeight * 0.45
    return [-half, -half * 0.5, 0, half * 0.5, half]
  }, [mapped.faceHeight])

  const _camTarget = useMemo(() => new THREE.Vector3(), [])
  const _dotTarget = useMemo(() => new THREE.Vector3(), [])

  useFrame(state => {
    const localTime = Math.max(0, Math.min(16, masterTimeRef.current - 12))
    const cam = state.camera as THREE.PerspectiveCamera

    // 1. Camera choreography (§10.1 + §13.3)
    let posX = 5.0
    let posY = H * 0.62
    let posZ = Math.max(12.5, camFit.distance)
    let lookX = 0
    let lookY = mapped.faceCenterY
    let lookZ = 0
    let targetFov = camFit.fov

    if (reducedMotion) {
      posX = aspect === '9:16' ? 0.8 : 4.5
      posY = H * 0.62
      posZ = Math.max(12.5, camFit.distance)
    } else if (localTime < 5.0) {
      const p = easePower2InOut(clamp01(localTime / 5.0))
      const endX = aspect === '9:16' ? 0.9 : 5.0
      const endY = aspect === '9:16' ? H * 0.65 : H * 0.62
      const endZ = Math.max(12.5, camFit.distance)
      posX = lerp(0.6, endX, p)
      posY = lerp(0.9, endY, p)
      posZ = lerp(6.5, endZ, p)
      lookX = lerp(2.2, 0, p)
      lookY = lerp(0.4, mapped.faceCenterY, p)
      lookZ = lerp(2.4, 0, p)
    } else if (localTime < 8.8) {
      const p = easeSineInOut(clamp01((localTime - 5.0) / 3.8))
      const baseAngle = Math.atan2(aspect === '9:16' ? 0.9 : 5.0, Math.max(12.5, camFit.distance))
      const radius = Math.hypot(aspect === '9:16' ? 0.9 : 5.0, Math.max(12.5, camFit.distance))
      const angle = baseAngle + (8 * Math.PI) / 180 * p
      posX = Math.sin(angle) * radius
      posZ = Math.cos(angle) * radius
      posY = aspect === '9:16' ? H * 0.65 : H * 0.62
    } else {
      const p = easeExpoIn(clamp01((localTime - 8.8) / 1.0))
      const startAngle =
        Math.atan2(aspect === '9:16' ? 0.9 : 5.0, Math.max(12.5, camFit.distance)) +
        (8 * Math.PI) / 180
      const radius = Math.hypot(aspect === '9:16' ? 0.9 : 5.0, Math.max(12.5, camFit.distance))
      const sx = Math.sin(startAngle) * radius
      const sz = Math.cos(startAngle) * radius
      const sy = aspect === '9:16' ? H * 0.65 : H * 0.62

      posX = lerp(sx, mapped.endDotLocal.x + 0.12, p)
      posY = lerp(sy, mapped.endDotLocal.y, p)
      posZ = lerp(sz, mapped.endDotLocal.z + 1.3, p)
      _dotTarget.set(mapped.endDotLocal.x, mapped.endDotLocal.y, mapped.endDotLocal.z)
      _camTarget.set(0, mapped.faceCenterY, 0).lerp(_dotTarget, p)
      lookX = _camTarget.x
      lookY = _camTarget.y
      lookZ = _camTarget.z
      targetFov = lerp(camFit.fov, Math.min(28, camFit.fov), p)
    }

    if (Math.abs(cam.fov - targetFov) > 0.05) {
      cam.fov = targetFov
      cam.updateProjectionMatrix()
    }
    cam.position.set(posX, posY, posZ)
    cam.lookAt(lookX, lookY, lookZ)
    cam.updateMatrixWorld()

    // 2. Chart draw-on 2.2s -> 5.0s
    const drawP = reducedMotion ? 1 : easePower2InOut(clamp01((localTime - 2.2) / 2.8))
    const segsDone = Math.max(1, Math.floor(chartCountsRef.current.segCount * drawP))
    if (lineMeshRef.current && chartCountsRef.current.lineVerts > 0) {
      lineMeshRef.current.geometry.setDrawRange(
        0,
        drawP <= 0 ? 0 : Math.min(chartCountsRef.current.lineVerts, segsDone * 6),
      )
    }
    if (fillMeshRef.current && chartCountsRef.current.fillVerts > 0) {
      fillMeshRef.current.geometry.setDrawRange(
        0,
        drawP <= 0 ? 0 : Math.min(chartCountsRef.current.fillVerts, segsDone * 6),
      )
    }

    // 3. End dot pulse (1 <-> 1.25 over 1.2s)
    if (dotRef.current) {
      const pulse = reducedMotion ? 1 : 1.125 + 0.125 * Math.sin((localTime / 1.2) * Math.PI * 2)
      dotRef.current.visible = drawP > 0.02
      dotRef.current.scale.setScalar(pulse * Math.min(1, drawP * 4))
    }

    // 4. Figure head turns toward tower at 6.0s
    if (figureHeadRef.current) {
      const turnP = reducedMotion ? 1 : easePower2InOut(clamp01((localTime - 6.0) / 0.8))
      figureHeadRef.current.rotation.y = 0.4 * turnP
    }

    // 5. SelectionBox on Chart Face from 3.0s -> 6.5s
    if (localTime >= 3.0 && localTime < 6.45) {
      const projected = projectBoxToStagePct(faceBox, cam, 1.2)
      if (projected) {
        const key = `${projected.x.toFixed(1)},${projected.y.toFixed(1)}`
        if (key !== lastBoxKeyRef.current) {
          lastBoxKeyRef.current = key
          setSelectionBox({ ...projected, label: 'Chart 1', visible: true })
        }
      }
    } else if (lastBoxKeyRef.current !== '') {
      lastBoxKeyRef.current = ''
    }
  })

  const cloudPositions: Array<[number, number, number]> = useMemo(
    () => [
      [-14 + mapped.cloudSeeds[0] * 6, H * 0.8 + 4, -22],
      [10 + mapped.cloudSeeds[1] * 8, H * 1.1 + 6, -28],
      [-4 + mapped.cloudSeeds[2] * 10, H * 0.55 + 8, -36],
    ],
    [mapped.cloudSeeds, H],
  )

  return (
    <>
      <color attach="background" args={['#F3EDE3']} />
      <fog attach="fog" args={['#EFE9DF', 30, 150]} />

      {/* Sky dome */}
      <mesh renderOrder={-2}>
        <sphereGeometry args={[500, 32, 24]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          uniforms={skyUniforms}
          vertexShader={GRADIENT_SKY_VERTEX}
          fragmentShader={GRADIENT_SKY_FRAGMENT}
        />
      </mesh>

      {/* 3 soft cloud billboards */}
      {cloudPositions.map((pos, idx) => (
        <sprite key={idx} position={pos} scale={[16 + idx * 3, 9 + idx * 1.5, 1]}>
          <spriteMaterial
            ref={el => {
              cloudMatRefs.current[idx] = el
            }}
            transparent
            opacity={0.35}
            depthWrite={false}
          />
        </sprite>
      ))}

      {/* Lighting: warm low sun raking across the city for long readable shadows */}
      <ambientLight intensity={0.45} />
      <hemisphereLight args={['#F4F1EA', '#B8B0A4', 0.85]} />
      <directionalLight color="#DCE6F2" intensity={0.6} position={[-10, 8, -12]} />
      <directionalLight
        color="#FFF0DA"
        intensity={2.4}
        position={[-14, 12, 9]}
        castShadow={gpuTier !== 'low'}
        shadow-mapSize-width={gpuTier === 'high' ? 2048 : 1024}
        shadow-mapSize-height={gpuTier === 'high' ? 2048 : 1024}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={24}
        shadow-camera-bottom={-8}
        shadow-camera-far={80}
        shadow-bias={-0.0004}
      />

      {/* Warm concrete plaza ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <circleGeometry args={[160, 64]} />
        <meshStandardMaterial ref={groundMatRef} color="#E8E3DA" roughness={0.95} metalness={0} />
      </mesh>

      {/* Low-poly white city, red accent blocks, faceted mountains */}
      <CityScape seed={story.seed} towerH={H} lowTier={gpuTier === 'low'} />

      {/* Domino staircase: one slab per day of the 30d curve */}
      {mapped.variant === 'normal' && (
        <CurveStaircase
          values={curveValues}
          towerH={H}
          masterTimeRef={masterTimeRef}
          reducedMotion={reducedMotion}
          lowTier={gpuTier === 'low'}
        />
      )}

      {gpuTier !== 'low' && (
        <ContactShadows
          position={[0, 0.005, 0]}
          opacity={0.35}
          blur={2.4}
          far={20}
          resolution={gpuTier === 'high' ? 1024 : 512}
        />
      )}

      {/* Monolith Tower: pale concrete panel slab like the reference hero building */}
      <RoundedBox
        args={[3, H, 3]}
        radius={0.04}
        smoothness={3}
        position={[0, H / 2, 0]}
        castShadow={gpuTier !== 'low'}
        receiveShadow
      >
        <meshStandardMaterial ref={towerMatRef} color="#ECE7DF" roughness={0.86} metalness={0} />
      </RoundedBox>

      {/* Chart Face Group at z = 1.502 */}
      <group position={[0, mapped.faceCenterY, 1.502]}>
        {/* 5 faint horizontal grid lines */}
        {gridYs.map((gy, idx) => (
          <mesh key={idx} position={[0, gy, 0]}>
            <planeGeometry args={[2.52, 0.008]} />
            <meshBasicMaterial color="#B9B2A7" />
          </mesh>
        ))}

        {mapped.variant === 'normal' ? (
          <>
            <mesh ref={fillMeshRef}>
              <bufferGeometry />
              <meshBasicMaterial
                vertexColors
                transparent
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>

            <mesh ref={lineMeshRef}>
              <bufferGeometry />
              <meshBasicMaterial color={COLORS.down} toneMapped={false} side={THREE.DoubleSide} />
            </mesh>
          </>
        ) : (
          <mesh position={[0, 0, 0.006]}>
            <planeGeometry args={[2.45, Math.min(2.45, mapped.faceHeight)]} />
            <meshBasicMaterial ref={unavailMatRef} transparent />
          </mesh>
        )}
      </group>

      {/* Pulsing glowing endpoint sphere */}
      {mapped.variant === 'normal' && (
        <mesh
          ref={dotRef}
          position={[mapped.endDotLocal.x, mapped.endDotLocal.y, mapped.endDotLocal.z]}
        >
          <sphereGeometry args={[0.07, 16, 16]} />
          <meshStandardMaterial
            color={COLORS.chartRed}
            emissive={COLORS.chartRed}
            emissiveIntensity={3}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* Human silhouette figure at (2.2, 0, 2.4), 0.55m tall */}
      <group position={[2.2, 0, 2.4]}>
        <mesh position={[0, 0.22, 0]} castShadow={gpuTier !== 'low'}>
          <capsuleGeometry args={[0.06, 0.3, 6, 12]} />
          <meshStandardMaterial color={COLORS.ink} roughness={0.8} />
        </mesh>
        <mesh ref={figureHeadRef} position={[0, 0.48, 0]} castShadow={gpuTier !== 'low'}>
          <sphereGeometry args={[0.07, 14, 14]} />
          <meshStandardMaterial color={COLORS.ink} roughness={0.8} />
        </mesh>
      </group>

      <EffectComposer multisampling={gpuTier === 'high' ? 4 : 0}>
        <Bloom
          intensity={gpuTier === 'low' ? 0 : 0.38}
          luminanceThreshold={1.1}
          luminanceSmoothing={0.3}
          mipmapBlur
        />
        <FilmGrade {...GRADES.tower} />
      </EffectComposer>
    </>
  )
}

export function TowerOverlay2D({ story }: { story: StoryJSON }) {
  const localTime = useFilmStore(s => s.sceneLocalTime)
  const sceneId = useFilmStore(s => s.sceneId)
  const aspect = useFilmStore(s => s.aspect)
  const reducedMotion = useFilmStore(s => s.reducedMotion)
  const setSelectionBox = useFilmStore(s => s.setSelectionBox)

  const mapped = useMemo(() => mapTowerData(story), [story])
  const pillRef = useRef<HTMLDivElement | null>(null)
  const countRef = useRef({ n: 0 })
  const [animatedUsd, setAnimatedUsd] = useState(
    reducedMotion || mapped.totalUsdRaw === 0 ? mapped.totalUsdDisplay : '$0',
  )

  useEffect(() => {
    if (reducedMotion || mapped.totalUsdRaw <= 0) return
    const target = mapped.totalUsdRaw
    countRef.current.n = 0
    const tween = gsap.to(countRef.current, {
      n: target,
      duration: 1.6,
      ease: 'power3.out',
      onUpdate: () => {
        setAnimatedUsd(formatUsd(Math.round(countRef.current.n)))
      },
      onComplete: () => {
        setAnimatedUsd(mapped.totalUsdDisplay)
      },
    })
    return () => {
      tween.kill()
    }
  }, [mapped.totalUsdRaw, mapped.totalUsdDisplay, reducedMotion])

  // Move selection box to Value Pill at 6.5s (§10.1)
  useEffect(() => {
    if (sceneId !== 'tower') return
    if (localTime >= 6.5 && localTime < 9.0 && pillRef.current) {
      const stage = pillRef.current.closest('.stage-frame')
      if (!stage) return
      const sr = stage.getBoundingClientRect()
      const pr = pillRef.current.getBoundingClientRect()
      if (sr.width > 0 && sr.height > 0) {
        setSelectionBox({
          x: ((pr.left - sr.left - 6) / sr.width) * 100,
          y: ((pr.top - sr.top - 6) / sr.height) * 100,
          w: ((pr.width + 12) / sr.width) * 100,
          h: ((pr.height + 12) / sr.height) * 100,
          label: 'Value 1',
          visible: true,
        })
      }
    } else if (localTime >= 9.0) {
      setSelectionBox(null)
    }
  }, [sceneId, localTime, aspect, setSelectionBox])

  const shownUsd =
    reducedMotion || mapped.totalUsdRaw <= 0 ? mapped.totalUsdDisplay : animatedUsd

  const isUp = (mapped.change30dRaw ?? 0) >= 0
  const flashAlpha =
    !reducedMotion && localTime >= 9.6 ? clamp01((localTime - 9.6) / 0.35) : 0

  return (
    <div data-testid="scene-tower-2d" className="pointer-events-none absolute inset-0 z-20">
      {/* Top-left frosted value pill (§10.1 + §13.3) */}
      <div
        ref={pillRef}
        className="absolute shadow-lg"
        style={{
          top: 'var(--safe-top)',
          left: 'var(--safe-x)',
          right: aspect === '9:16' ? 'var(--safe-x)' : 'auto',
          maxWidth: aspect === '9:16' ? 'none' : aspect === '1:1' ? '66%' : '46%',
          backgroundColor: 'rgba(255, 255, 255, 0.78)',
          backdropFilter: 'blur(12px)',
          borderRadius: '14px',
          padding: aspect === '9:16' ? '14px 18px' : '20px 24px',
        }}
      >
        <div
          className="font-semibold text-[#0B1B3F]"
          style={{ fontSize: 'clamp(13px, calc(18 / 1920 * 100cqw), 18px)' }}
        >
          Total value
        </div>

        <div className="mt-1 flex flex-wrap items-baseline gap-3">
          <span
            className="tabular-nums font-normal tracking-tight text-[#0B1B3F]"
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize:
                aspect === '9:16'
                  ? 'clamp(36px, calc(84 / 1080 * 100cqw), 76px)'
                  : 'clamp(36px, calc(104 / 1920 * 100cqw), 104px)',
              lineHeight: 0.98,
            }}
          >
            {shownUsd}
          </span>

          {mapped.variant !== 'empty' && mapped.change30dRaw !== null && (
            <span
              className="rounded-md px-2 py-0.5 font-semibold text-white tabular-nums"
              style={{
                backgroundColor: isUp ? COLORS.up : COLORS.down,
                fontSize: 'clamp(11px, calc(16 / 1920 * 100cqw), 16px)',
              }}
            >
              30d {mapped.change30dDisplay}
            </span>
          )}
        </div>

        <p
          className="mt-1.5 text-[#33415C]"
          style={{ fontSize: 'clamp(11px, calc(14 / 1920 * 100cqw), 14px)', lineHeight: 1.4 }}
        >
          Today&apos;s holdings, priced over 30 days.
          {mapped.curveNote ? ` ${mapped.curveNote}.` : ''}
        </p>
      </div>

      {/* Match-cut radial flash from end-point dot at 9.6s-10.0s into sunset */}
      {flashAlpha > 0 && (
        <div
          aria-hidden="true"
          className="absolute inset-0 z-30"
          style={{
            opacity: flashAlpha,
            background: `radial-gradient(circle at 52% 48%, ${COLORS.chartRed} 0%, ${COLORS.sunsetGold} 72%)`,
          }}
        />
      )}
    </div>
  )
}
