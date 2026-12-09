'use client'

import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, ChromaticAberration, EffectComposer, Noise, Vignette } from '@react-three/postprocessing'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Water } from 'three/examples/jsm/objects/Water.js'
import { COLORS } from '@/src/config/constants'
import type { StoryJSON } from '@/src/story/types'
import { aspectToNumber, fitCamera } from '../camera/fitCamera'
import { ALGAE_FRAGMENT, ALGAE_VERTEX } from '../shaders/algae.glsl'
import { CAUSTICS_FRAGMENT, CAUSTICS_VERTEX } from '../shaders/caustics.glsl'
import { GOD_RAYS_FRAGMENT, GOD_RAYS_VERTEX } from '../shaders/godRays.glsl'
import { OCEAN_SKY_FRAGMENT, OCEAN_SKY_VERTEX } from '../shaders/oceanSky.glsl'
import {
  UNDERWATER_SURFACE_FRAGMENT,
  UNDERWATER_SURFACE_VERTEX,
} from '../shaders/underwaterSurface.glsl'
import { useFilmStore } from '../store'
import { clamp01, lerp, projectBoxToStagePct, projectWorldPointToStagePct } from '../utils/color'
import { resolveCssFontFamily } from './00-report/slideCanvas'
import { AnchorChain } from './02-boat/anchorChain'
import {
  createBoatCreaseGeometry,
  createFoldedSquareGeometry,
  createPaperBoatGeometry,
  createPaperNormalTexture,
  drawSailDecal,
} from './02-boat/boatGeometry'
import { mapBoatData } from './02-boat/mapping'
import { mapSurfaceData, type ProjectedSurfaceLabel } from './03-surface/mapping'
import { mapDeepData } from './04-deep/mapping'

export interface OceanHudSnapshot {
  waterlinePct: number
  labels: ProjectedSurfaceLabel[]
}

const hudListeners = new Set<(snap: OceanHudSnapshot) => void>()
export const oceanHudLatest: OceanHudSnapshot = { waterlinePct: 48, labels: [] }

export function subscribeOceanHud(fn: (snap: OceanHudSnapshot) => void): () => void {
  hudListeners.add(fn)
  fn(oceanHudLatest)
  return () => {
    hudListeners.delete(fn)
  }
}

function easeSineInOut(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2
}

function easePower2In(t: number): number {
  return t * t
}

function easePower2InOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}

function easeBackOut(t: number, overshoot = 1.4): number {
  const c1 = overshoot
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

function seededNoise1d(x: number, seed: number): number {
  return (
    Math.sin(x * 1.9 + seed * 0.13) * 0.6 +
    Math.sin(x * 4.3 + seed * 0.41) * 0.4
  )
}

function buildJitteredRockGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 1)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453
    const j = 0.78 + (h - Math.floor(h)) * 0.44
    pos.setXYZ(i, x * j, y * (0.75 * j), z * j)
  }
  geo.computeVertexNormals()
  return geo
}

function buildEmptySignTexture(serifFamily: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const ctx = c.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#081E22'
    ctx.fillRect(0, 0, 1024, 512)
    ctx.strokeStyle = COLORS.foam
    ctx.lineWidth = 6
    ctx.strokeRect(18, 18, 988, 476)
    ctx.fillStyle = '#E6FAFA'
    ctx.font = `400 66px ${serifFamily}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('Nothing down here.', 512, 215)
    ctx.fillText('Clean wallet.', 512, 305)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function OceanWorld({
  story,
  masterTimeRef,
}: {
  story: StoryJSON
  masterTimeRef: React.MutableRefObject<number>
}) {
  const sceneId = useFilmStore(s => s.sceneId)
  const aspect = useFilmStore(s => s.aspect)
  const gpuTier = useFilmStore(s => s.gpuTier)
  const reducedMotion = useFilmStore(s => s.reducedMotion)
  const setSelectionBox = useFilmStore(s => s.setSelectionBox)
  const setDebugMapping = useFilmStore(s => s.setDebugMapping)

  const { gl } = useThree()

  const boatMap = useMemo(() => mapBoatData(story), [story])
  const surfMap = useMemo(() => mapSurfaceData(story), [story])
  const deepMap = useMemo(() => mapDeepData(story), [story])

  useEffect(() => {
    if (sceneId === 'boat') setDebugMapping(boatMap.debugText)
    else if (sceneId === 'surface') setDebugMapping(surfMap.debugText)
    else if (sceneId === 'deep') setDebugMapping(deepMap.debugText)
  }, [sceneId, boatMap.debugText, surfMap.debugText, deepMap.debugText, setDebugMapping])

  // Sun direction behind & slightly right of the boat
  const sunDirVec = useMemo(() => {
    const elev = THREE.MathUtils.degToRad(boatMap.sunElevDeg)
    const azim = THREE.MathUtils.degToRad(-164)
    return new THREE.Vector3(
      Math.cos(elev) * Math.sin(azim),
      Math.sin(elev),
      Math.cos(elev) * Math.cos(azim),
    ).normalize()
  }, [boatMap.sunElevDeg])

  // Refs for mutable Three.js objects & instanced meshes
  const waterGroupRef = useRef<THREE.Group>(null)
  const waterObjRef = useRef<Water | null>(null)
  const boatGroupRef = useRef<THREE.Group>(null)
  const ladderGroupRef = useRef<THREE.Group>(null)
  const flagMeshRef = useRef<THREE.Mesh>(null)
  const surfaceFleetRef = useRef<THREE.Group>(null)
  const surfaceBoatRefs = useRef<Array<THREE.Group | null>>([])
  const shallowsRefs = useRef<Array<THREE.Mesh | null>>([])
  const algaeMeshRef = useRef<THREE.InstancedMesh>(null)
  const rockMeshRef = useRef<THREE.InstancedMesh>(null)
  const snowPointsRef = useRef<THREE.Points>(null)
  const splashPointsRef = useRef<THREE.Points>(null)
  const skyMatRef = useRef<THREE.ShaderMaterial>(null)
  const underSurfaceMatRef = useRef<THREE.ShaderMaterial>(null)
  const causticsMatRef = useRef<THREE.ShaderMaterial>(null)
  const underWaterMeshRef = useRef<THREE.Mesh>(null)
  const underwaterCurtainRef = useRef<THREE.Mesh>(null)
  const sunShaftsGroupRef = useRef<THREE.Group>(null)
  const godRayMatRefs = useRef<Array<THREE.ShaderMaterial | null>>([])
  const bubblesMeshRef = useRef<THREE.InstancedMesh>(null)
  const buoysGroupRef = useRef<THREE.Group>(null)

  const boatHullMatRef = useRef<THREE.MeshStandardMaterial>(null)
  const sailDecalMatRef = useRef<THREE.MeshBasicMaterial>(null)
  const creaseLineRef = useRef<THREE.LineSegments>(null)
  const emptySignMatRef = useRef<THREE.MeshBasicMaterial>(null)

  const boatGeoRef = useRef<THREE.BufferGeometry | null>(null)
  const squareGeoRef = useRef<THREE.BufferGeometry | null>(null)
  const algaeGeoRef = useRef<THREE.BufferGeometry | null>(null)
  const algaeMatRef = useRef<THREE.ShaderMaterial | null>(null)
  const rockGeoRef = useRef<THREE.BufferGeometry | null>(null)

  // Persistent particle simulation states (deterministic or frame-stepped safely)
  const splashStateRef = useRef({
    positions: new Float32Array(220 * 3),
    velocities: new Float32Array(220 * 3),
    ages: new Float32Array(220).fill(99),
    cursor: 0,
    prevVelY: 0,
  })
  const snowStateRef = useRef({
    basePos: new Float32Array(600 * 3),
  })
  const lastSelKeyRef = useRef('')
  const lastHudEmitRef = useRef(0)

  const skyUniforms = useMemo(
    () => ({
      uSunDir: { value: sunDirVec.clone() },
      uTime: { value: 0 },
    }),
    [sunDirVec],
  )
  const causticsUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uCausticIntensity: { value: 0.6 },
      uCamPos: { value: new THREE.Vector3() },
    }),
    [],
  )
  const underSurfaceUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
      uSunDir: { value: sunDirVec.clone() },
    }),
    [sunDirVec],
  )
  const godRayUniformsList = useMemo(
    () =>
      Array.from({ length: 8 }, (_, i) => ({
        uTime: { value: i * 0.7 },
        uOpacity: { value: 0.24 },
        uColor: { value: new THREE.Color('#6AF2EE') },
      })),
    [],
  )

  // 1. Setup Three.js procedural boat geometries, paper normal map, sail decal, and PMREM environment
  useEffect(() => {
    let alive = true
    const boatGeo = createPaperBoatGeometry()
    const creaseGeo = createBoatCreaseGeometry()
    const squareGeo = createFoldedSquareGeometry()
    const paperNormal = createPaperNormalTexture()
    const sailCanvas = document.createElement('canvas')
    const sailTex = new THREE.CanvasTexture(sailCanvas)
    sailTex.colorSpace = THREE.SRGBColorSpace

    boatGeoRef.current = boatGeo
    squareGeoRef.current = squareGeo

    if (boatGroupRef.current) {
      boatGroupRef.current.traverse(obj => {
        const m = obj as THREE.Mesh
        if (m.isMesh && (m.name === 'hull' || m.name === 'hull-reflection')) {
          m.geometry = boatGeo
        }
      })
    }
    if (surfaceFleetRef.current) {
      surfaceFleetRef.current.traverse(obj => {
        const mesh = obj as THREE.Mesh
        if (!mesh.isMesh) return
        if (mesh.name === 'mini-boat-hull') mesh.geometry = boatGeo
        else if (mesh.name === 'shallows-sq') mesh.geometry = squareGeo
      })
    }
    if (creaseLineRef.current) {
      creaseLineRef.current.geometry = creaseGeo
    }
    if (boatHullMatRef.current) {
      boatHullMatRef.current.normalMap = paperNormal
      boatHullMatRef.current.needsUpdate = true
    }

    const paintSail = () => {
      if (!alive || boatMap.variant === 'empty') return
      const inter = resolveCssFontFamily('--font-inter', 'system-ui, sans-serif')
      const serif = resolveCssFontFamily('--font-serif', 'Georgia, serif')
      drawSailDecal(sailCanvas, boatMap.symbol, boatMap.shareDisplay, inter, serif)
      sailTex.needsUpdate = true
      if (sailDecalMatRef.current) {
        sailDecalMatRef.current.map = sailTex
        sailDecalMatRef.current.needsUpdate = true
      }
    }
    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.ready.then(paintSail)
    } else {
      paintSail()
    }

    // Generate single PMREM environment from sky dome for paper & water reflections
    let rootScene: THREE.Scene | null = null
    let cur: THREE.Object3D | null = waterGroupRef.current
    while (cur) {
      if ((cur as THREE.Scene).isScene) {
        rootScene = cur as THREE.Scene
        break
      }
      cur = cur.parent
    }
    const pmremGen = new THREE.PMREMGenerator(gl)
    const pmremScene = new THREE.Scene()
    const pmremSphere = new THREE.Mesh(
      new THREE.SphereGeometry(50, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          uSunDir: { value: sunDirVec.clone() },
          uTime: { value: 0 },
        },
        vertexShader: OCEAN_SKY_VERTEX,
        fragmentShader: OCEAN_SKY_FRAGMENT,
      }),
    )
    pmremScene.add(pmremSphere)
    const envTarget = pmremGen.fromScene(pmremScene, 0.04)
    const prevEnv = rootScene ? rootScene.environment : null
    if (rootScene) rootScene.environment = envTarget.texture
    pmremSphere.geometry.dispose()
    ;(pmremSphere.material as THREE.ShaderMaterial).dispose()
    pmremGen.dispose()

    // Empty sign canvas texture when no long-tail tokens exist
    let signTex: THREE.CanvasTexture | null = null
    if (surfMap.belowCount === 0) {
      const renderSign = () => {
        if (!alive) return
        const serif = resolveCssFontFamily('--font-serif', 'Georgia, serif')
        signTex = buildEmptySignTexture(serif)
        if (emptySignMatRef.current) {
          emptySignMatRef.current.map = signTex
          emptySignMatRef.current.needsUpdate = true
        }
      }
      if (typeof document !== 'undefined' && document.fonts) document.fonts.ready.then(renderSign)
      else renderSign()
    }

    return () => {
      alive = false
      if (rootScene) rootScene.environment = prevEnv
      envTarget.dispose()
      boatGeo.dispose()
      creaseGeo.dispose()
      squareGeo.dispose()
      paperNormal.dispose()
      sailTex.dispose()
      signTex?.dispose()
    }
  }, [boatMap.symbol, boatMap.shareDisplay, boatMap.variant, gl, sunDirVec, surfMap.belowCount])

  // 2. Mount Three.js Water & dispose its RenderTarget + textures cleanly on unmount or tier change
  useEffect(() => {
    const group = waterGroupRef.current
    if (!group) return

    const rtSize = gpuTier === 'high' ? 1024 : gpuTier === 'medium' ? 512 : 256
    const loader = new THREE.TextureLoader()
    const normalsTex = loader.load('/textures/waternormals.jpg', t => {
      t.wrapS = THREE.RepeatWrapping
      t.wrapT = THREE.RepeatWrapping
    })
    normalsTex.wrapS = THREE.RepeatWrapping
    normalsTex.wrapT = THREE.RepeatWrapping

    const waterGeo = new THREE.PlaneGeometry(2000, 2000)
    const water = new Water(waterGeo, {
      textureWidth: rtSize,
      textureHeight: rtSize,
      waterNormals: normalsTex,
      sunDirection: sunDirVec.clone(),
      sunColor: 0xffd9a0,
      waterColor: 0x0e3b4a,
      distortionScale: boatMap.distortionScale,
      fog: false,
    })
    water.rotation.x = -Math.PI / 2
    group.add(water)
    waterObjRef.current = water

    return () => {
      group.remove(water)
      waterObjRef.current = null
      waterGeo.dispose()
      water.material.dispose()
      const rt = (water as unknown as { renderTarget?: THREE.WebGLRenderTarget }).renderTarget
      rt?.dispose()
      normalsTex.dispose()
    }
  }, [gpuTier, boatMap.distortionScale, sunDirVec])

  // 3. Populate Instanced Algae, Instanced Seabed Rocks, Marine Snow, & Sediment Points
  useEffect(() => {
    // 3a. Algae InstancedMesh
    const algaeGeo = new THREE.PlaneGeometry(0.14, 1, 1, 12)
    algaeGeo.translate(0, 0.5, 0) // anchor root at y = 0 -> tip y = 1
    algaeGeoRef.current = algaeGeo

    const algaeMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCamPos: { value: new THREE.Vector3() },
      },
      vertexShader: ALGAE_VERTEX,
      fragmentShader: ALGAE_FRAGMENT,
      side: THREE.DoubleSide,
    })
    algaeMatRef.current = algaeMat

    const countA = Math.max(1, surfMap.algae.length)
    const colArr = new Float32Array(countA * 3)
    const emArr = new Float32Array(countA)
    const seedArr = new Float32Array(countA)
    const dummy = new THREE.Object3D()

    if (algaeMeshRef.current && surfMap.algae.length > 0) {
      algaeMeshRef.current.geometry.dispose()
      algaeMeshRef.current.geometry = algaeGeo
      algaeMeshRef.current.material = algaeMat

      surfMap.algae.forEach((a, i) => {
        dummy.position.set(a.x, a.y, a.z)
        dummy.rotation.set(0, a.rotY, 0)
        dummy.scale.set(1, a.height, 1)
        dummy.updateMatrix()
        algaeMeshRef.current!.setMatrixAt(i, dummy.matrix)
        colArr[i * 3] = a.colorRgb[0]
        colArr[i * 3 + 1] = a.colorRgb[1]
        colArr[i * 3 + 2] = a.colorRgb[2]
        emArr[i] = a.emissive
        seedArr[i] = a.seed
      })
      algaeGeo.setAttribute('aColor', new THREE.InstancedBufferAttribute(colArr, 3))
      algaeGeo.setAttribute('aEmissive', new THREE.InstancedBufferAttribute(emArr, 1))
      algaeGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seedArr, 1))
      algaeMeshRef.current.count = surfMap.algae.length
      algaeMeshRef.current.instanceMatrix.needsUpdate = true
    }

    // 3b. Seabed Rocks InstancedMesh
    const rockGeo = buildJitteredRockGeometry()
    rockGeoRef.current = rockGeo
    if (rockMeshRef.current && surfMap.rocks.length > 0) {
      rockMeshRef.current.geometry.dispose()
      rockMeshRef.current.geometry = rockGeo
      const color = new THREE.Color()
      surfMap.rocks.forEach((r, i) => {
        dummy.position.set(r.x, r.y, r.z)
        dummy.rotation.set(r.seed * 0.4, r.seed * 1.1, r.seed * 0.2)
        dummy.scale.setScalar(r.scale)
        dummy.updateMatrix()
        rockMeshRef.current!.setMatrixAt(i, dummy.matrix)
        color.setRGB(r.colorRgb[0], r.colorRgb[1], r.colorRgb[2])
        rockMeshRef.current!.setColorAt(i, color)
      })
      rockMeshRef.current.count = surfMap.rocks.length
      rockMeshRef.current.instanceMatrix.needsUpdate = true
      if (rockMeshRef.current.instanceColor) rockMeshRef.current.instanceColor.needsUpdate = true
    }

    // 3c. Marine snow deterministic field
    const snowCount = gpuTier === 'high' ? 600 : gpuTier === 'medium' ? 300 : 150
    const snowPos = new Float32Array(snowCount * 3)
    for (let i = 0; i < snowCount; i++) {
      const h1 = Math.sin(i * 19.31 + story.seed) * 43758.5453
      const h2 = Math.sin(i * 73.17 + story.seed * 2) * 43758.5453
      const h3 = Math.sin(i * 41.93 + story.seed * 3) * 43758.5453
      const rx = h1 - Math.floor(h1)
      const ry = h2 - Math.floor(h2)
      const rz = h3 - Math.floor(h3)
      snowPos[i * 3] = (rx - 0.5) * 18
      snowPos[i * 3 + 1] = -6.3 + ry * 6.1
      snowPos[i * 3 + 2] = (rz - 0.5) * 18
    }
    snowStateRef.current.basePos = new Float32Array(snowPos)
    if (snowPointsRef.current) {
      snowPointsRef.current.geometry.setAttribute(
        'position',
        new THREE.BufferAttribute(snowPos, 3),
      )
    }

    // 3d. Splash geometry buffer
    if (splashPointsRef.current) {
      splashPointsRef.current.geometry.setAttribute(
        'position',
        new THREE.BufferAttribute(splashStateRef.current.positions, 3),
      )
    }

    return () => {
      algaeGeo.dispose()
      algaeMat.dispose()
      rockGeo.dispose()
    }
  }, [surfMap.algae, surfMap.rocks, gpuTier, story.seed])

  // Aspect-fitted camera solver anchors per chapter
  const boatCamFit = useMemo(() => {
    const box = new THREE.Box3(new THREE.Vector3(-1.1, -0.2, -0.8), new THREE.Vector3(1.1, 1.0, 0.8))
    return fitCamera(box, aspectToNumber(aspect), 32, aspect === '9:16' ? 1.5 : 1.25)
  }, [aspect])

  const _lookVec = useMemo(() => new THREE.Vector3(), [])
  const _boatBox = useMemo(() => new THREE.Box3(), [])
  const _sailBox = useMemo(() => new THREE.Box3(), [])
  const _rockBox = useMemo(() => new THREE.Box3(), [])

  // Per-frame deterministic world + camera orchestration across 19.0s -> 51.0s
  useFrame((state, delta) => {
    const tMaster = masterTimeRef.current
    const cam = state.camera as THREE.PerspectiveCamera
    const isPortrait = aspect === '9:16'
    const isSquare = aspect === '1:1'

    // 1. Update Sky, Water & Shader uniforms from master time
    if (waterObjRef.current) {
      const uniforms = waterObjRef.current.material.uniforms
      if (uniforms.time) uniforms.time.value = tMaster * boatMap.waterSpeed
      if (uniforms.sunDirection) uniforms.sunDirection.value.copy(sunDirVec)
    }
    if (skyMatRef.current) {
      skyMatRef.current.uniforms.uTime.value = tMaster
      skyMatRef.current.uniforms.uSunDir.value.copy(sunDirVec)
    }
    if (algaeMatRef.current) {
      algaeMatRef.current.uniforms.uTime.value = tMaster
      algaeMatRef.current.uniforms.uCamPos.value.copy(cam.position)
    }
    if (causticsMatRef.current) {
      causticsMatRef.current.uniforms.uTime.value = tMaster
      causticsMatRef.current.uniforms.uCamPos.value.copy(cam.position)
      causticsMatRef.current.uniforms.uCausticIntensity.value =
        tMaster >= 42 ? 1.0 : 0.6
    }
    if (underSurfaceMatRef.current) {
      underSurfaceMatRef.current.uniforms.uTime.value = tMaster
      underSurfaceMatRef.current.uniforms.uCamPos.value.copy(cam.position)
      underSurfaceMatRef.current.uniforms.uSunDir.value.copy(sunDirVec)
    }

    // 2. Hero Anchor Boat bob / roll / pitch + Splash + Ladder / Flag
    const P = boatMap.bobPeriod
    const A = boatMap.bobAmplitude
    const phaseAngle = (tMaster / P) * Math.PI * 2
    const bobY = reducedMotion ? 0 : Math.sin(phaseAngle) * A
    const bobVelY = reducedMotion ? 0 : (Math.cos(phaseAngle) * A * Math.PI * 2) / P
    const rollRad = reducedMotion
      ? 0
      : THREE.MathUtils.degToRad(boatMap.rollDeg) * Math.sin(phaseAngle + Math.PI * 0.5)
    const pitchRad = reducedMotion
      ? 0
      : THREE.MathUtils.degToRad(boatMap.pitchDeg) * Math.cos(phaseAngle)

    const boatWorldVisible = boatMap.variant !== 'empty' || tMaster >= 30
    if (boatGroupRef.current) {
      boatGroupRef.current.visible = boatWorldVisible
      boatGroupRef.current.position.set(0, -0.02 + bobY, 0)
      boatGroupRef.current.rotation.set(rollRad, 0, pitchRad)
    }

    // Ladder unfurls at boat local 7.4s (master 26.4s)
    const ladderUnfurl =
      boatMap.hasLongTail && boatMap.variant !== 'empty'
        ? reducedMotion
          ? tMaster >= 26.4
            ? 1
            : 0
          : clamp01((tMaster - 26.4) / 0.9)
        : 0
    if (ladderGroupRef.current) {
      ladderGroupRef.current.visible = ladderUnfurl > 0.01
      ladderGroupRef.current.scale.set(1, easeBackOut(ladderUnfurl, 1.4), 1)
    }
    if (flagMeshRef.current) {
      const showFlag = !boatMap.hasLongTail && boatMap.variant !== 'empty'
      flagMeshRef.current.visible = showFlag
      const flagP = reducedMotion ? 1 : clamp01((tMaster - 21.0) / 0.6)
      flagMeshRef.current.scale.setScalar(easeBackOut(flagP, 2.0))
    }

    // Splash particles (triggered on downward wave crest velocity)
    if (splashPointsRef.current && boatWorldVisible && !reducedMotion) {
      const st = splashStateRef.current
      const maxSplash = gpuTier === 'low' ? 80 : 220
      const thresh = (-0.6 * A) / P
      if (st.prevVelY >= thresh && bobVelY < thresh) {
        for (let k = 0; k < 12; k++) {
          const idx = st.cursor % maxSplash
          st.cursor++
          const seedK = (k * 37 + Math.floor(tMaster * 10)) % 99
          const side = k % 2 === 0 ? 1 : -1
          st.positions[idx * 3] = ((seedK % 15) / 15 - 0.5) * 1.1
          st.positions[idx * 3 + 1] = 0.03
          st.positions[idx * 3 + 2] = side * 0.28
          st.velocities[idx * 3] = ((seedK % 9) / 9 - 0.5) * 0.8
          st.velocities[idx * 3 + 1] = 0.6 + ((seedK % 7) / 7) * 0.6
          st.velocities[idx * 3 + 2] = side * (0.2 + ((seedK % 5) / 5) * 0.35)
          st.ages[idx] = 0
        }
      }
      st.prevVelY = bobVelY

      const dt = Math.min(0.05, Math.max(0.001, delta))
      for (let i = 0; i < 220; i++) {
        if (st.ages[i] < 0.8) {
          st.ages[i] += dt
          st.velocities[i * 3 + 1] -= 3.2 * dt
          st.positions[i * 3] += st.velocities[i * 3] * dt
          st.positions[i * 3 + 1] += st.velocities[i * 3 + 1] * dt
          st.positions[i * 3 + 2] += st.velocities[i * 3 + 2] * dt
        } else {
          st.positions[i * 3 + 1] = -50 // hide inactive particle
        }
      }
      const attr = splashPointsRef.current.geometry.attributes.position as THREE.BufferAttribute
      if (attr) attr.needsUpdate = true
    }

    // 3. Above-water surface fleet & Shallows octagons bobbing
    const showFleet = tMaster >= 28.5
    if (surfaceFleetRef.current) {
      surfaceFleetRef.current.visible = showFleet
    }
    if (showFleet) {
      surfMap.surfaceBoats.forEach((b, idx) => {
        const g = surfaceBoatRefs.current[idx]
        if (!g) return
        const y = reducedMotion ? 0 : Math.sin(tMaster * 1.6 + b.phase) * 0.045
        g.position.set(b.x, -0.02 + y, b.z)
        g.rotation.set(Math.sin(tMaster + b.phase) * 0.04, b.rotY, 0)
      })
      surfMap.shallowsSquares.forEach((sq, idx) => {
        const m = shallowsRefs.current[idx]
        if (!m) return
        const y = reducedMotion ? -0.05 : -0.05 + Math.sin(tMaster * 1.9 + sq.phase) * 0.03
        m.position.set(sq.x, y, sq.z)
      })
    }

    // 4. Marine snow rising drift when camera dips near/below surface
    if (snowPointsRef.current) {
      const snowAttr = snowPointsRef.current.geometry.attributes.position as THREE.BufferAttribute
      const base = snowStateRef.current.basePos
      if (snowAttr && base.length > 0 && !reducedMotion) {
        const arr = snowAttr.array as Float32Array
        const count = arr.length / 3
        for (let i = 0; i < count; i++) {
          const yOffset = ((tMaster * 0.05 + (i % 17) * 0.35) % 6.1)
          let y = base[i * 3 + 1] + yOffset
          if (y > -0.15) y -= 6.1
          arr[i * 3] = base[i * 3] + Math.sin(tMaster * 0.4 + i) * 0.12
          arr[i * 3 + 1] = y
        }
        snowAttr.needsUpdate = true
      }
    }

    // 4b. Volumetric feathered GLSL sun shafts & ascending micro-bubbles underwater
    const showShafts = tMaster >= 29.8
    if (sunShaftsGroupRef.current) {
      sunShaftsGroupRef.current.visible = showShafts
      if (showShafts) {
        const op = tMaster >= 42 ? 0.34 : 0.24
        godRayMatRefs.current.forEach((mat, idx) => {
          if (!mat) return
          mat.uniforms.uTime.value = (reducedMotion ? 0 : tMaster) + idx * 0.7
          mat.uniforms.uOpacity.value = op
        })
        if (!reducedMotion) {
          sunShaftsGroupRef.current.children.forEach((child, idx) => {
            child.rotation.z = Math.sin(tMaster * 0.32 + idx * 1.1) * 0.04 - 0.16
          })
        }
      }
    }

    if (bubblesMeshRef.current && showShafts) {
      const bubbleCount = gpuTier === 'high' ? 84 : 36
      const dummyObj = new THREE.Object3D()
      for (let i = 0; i < bubbleCount; i++) {
        const bx = ((i * 73) % 100) / 100 * 14 - 7
        const bz = (((i * 41) % 100) / 100) * 10 - 6.5
        const speed = 0.28 + ((i % 7) * 0.08)
        const baseY = -6.3 + (((reducedMotion ? 0 : tMaster) * speed + i * 0.67) % 6.1)
        const r = 0.02 + (i % 4) * 0.008
        dummyObj.position.set(bx + Math.sin(tMaster * 1.4 + i) * 0.09, baseY, bz)
        dummyObj.scale.setScalar(r)
        dummyObj.updateMatrix()
        bubblesMeshRef.current.setMatrixAt(i, dummyObj.matrix)
      }
      bubblesMeshRef.current.instanceMatrix.needsUpdate = true
    }

    // 5. Continuous Camera Choreography across Boat (19-30) -> Surface (30-42) -> Deep (42-51)
    let cx = 0
    let cy = 1.0
    let cz = 5.5
    let lx = 0
    let ly = 0.25
    let lz = 0
    let fov = 32
    let rollCam = 0

    if (tMaster < 30) {
      // #boat (local 0..11s)
      const local = Math.max(0, tMaster - 19)
      fov = Math.max(32, boatCamFit.fov)
      const baseEndZ = Math.max(4.2, boatCamFit.distance * 0.85)
      if (local < 10.0) {
        const p = reducedMotion ? 1 : easeSineInOut(clamp01(local / 9.0))
        cx = lerp(-6.0, isPortrait ? 1.8 : 3.2, p)
        cy = lerp(1.4, isPortrait ? 1.25 : 0.9, p)
        cz = lerp(isPortrait ? 8.2 : 7.0, isPortrait ? baseEndZ + 1.2 : baseEndZ, p)
        if (!reducedMotion) {
          cx += seededNoise1d(local * 0.3, boatMap.seed) * 0.02
          cy += seededNoise1d(local * 0.3 + 5, boatMap.seed) * 0.02
        }
        lx = 0
        ly = isPortrait ? 0.15 : 0.3
        lz = 0
      } else {
        // 10.0 -> 11.0s smooth hand-off into #surface start framing (no cut)
        const p = easePower2In(clamp01((local - 10.0) / 1.0))
        const sx = isPortrait ? 1.8 : 3.2
        const sz = isPortrait ? baseEndZ + 1.2 : baseEndZ
        cx = lerp(sx, 0, p)
        cy = lerp(isPortrait ? 1.25 : 0.9, 0.55, p)
        cz = lerp(sz, isPortrait ? 8.8 : 7.0, p)
        lx = 0
        ly = lerp(0.3, -0.35, p)
        lz = 0
        fov = lerp(fov, isPortrait ? 52 : 38, p)
      }
    } else if (tMaster < 42) {
      // #surface (local 0..12s)
      const local = tMaster - 30
      fov = isPortrait ? 52 : isSquare ? 42 : 38
      if (local < 10.6) {
        const p = reducedMotion ? 0.5 : easeSineInOut(clamp01(local / 10.6))
        cx = lerp(0, isPortrait ? 0.6 : 1.2, p)
        cy = lerp(0.55, -0.25, p)
        cz = lerp(isPortrait ? 8.8 : 7.0, isPortrait ? 7.6 : 6.0, p)
        if (!reducedMotion) {
          cx += seededNoise1d(local * 0.25, boatMap.seed + 3) * 0.015
        }
        lx = cx * 0.35
        ly = lerp(0.15, -1.1, p)
        lz = 0
      } else {
        // 10.6 -> 12.0s dive to seabed and pitch up +65° into #deep
        const p = easePower2InOut(clamp01((local - 10.6) / 1.4))
        cx = lerp(isPortrait ? 0.6 : 1.2, 0, p)
        cy = lerp(-0.25, -5.5, p)
        cz = lerp(isPortrait ? 7.6 : 6.0, 0.5, p)
        lx = lerp(0.4, 0, p)
        ly = lerp(-1.1, -5.5 + Math.tan(THREE.MathUtils.degToRad(65)) * 10, p)
        lz = lerp(0, -10.0, p)
        fov = lerp(fov, isPortrait ? 58 : 50, p)
      }
    } else {
      // #deep (local 0..9s): looking up from seabed into Snell's window
      const local = Math.max(0, Math.min(9, tMaster - 42))
      const p = reducedMotion ? 0 : easeSineInOut(clamp01(local / 7.0))
      fov = isPortrait ? 58 : 50
      cx = 0
      cy = lerp(-5.5, -5.0, p)
      cz = 0.5
      lx = 0
      ly = cy + Math.tan(THREE.MathUtils.degToRad(65)) * 10
      lz = -10.0
      rollCam = reducedMotion ? 0 : THREE.MathUtils.degToRad(6) * Math.sin(p * Math.PI)
    }

    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov = fov
      cam.updateProjectionMatrix()
    }
    cam.position.set(cx, cy, cz)
    _lookVec.set(lx, ly, lz)
    cam.lookAt(_lookVec)
    if (rollCam !== 0) cam.rotation.z += rollCam
    cam.updateMatrixWorld()

    if (buoysGroupRef.current) {
      buoysGroupRef.current.visible = tMaster >= 29.5
    }

    // Toggle cutaway cross-section water during #surface, full sea in #boat, hidden in #deep
    if (waterGroupRef.current) {
      if (tMaster < 29.5) {
        waterGroupRef.current.visible = true
        waterGroupRef.current.position.set(0, 0, 0)
      } else if (tMaster < 41.0) {
        waterGroupRef.current.visible = true
        // Slide water front edge to z = +0.55 so foreground opens into glowing teal cross-section below hero boat!
        const slideP = clamp01((tMaster - 29.5) / 0.8)
        waterGroupRef.current.position.set(0, 0, lerp(0, -999.45, slideP))
      } else {
        waterGroupRef.current.visible = false
      }
    }

    // Underwater visibility & Snell's window rendering order
    const underwaterCurtainOpacity = clamp01(-cam.position.y * 1.4)
    if (underWaterMeshRef.current) {
      underWaterMeshRef.current.visible = tMaster >= 40.5 || cam.position.y < 0.1
    }
    if (underwaterCurtainRef.current) {
      underwaterCurtainRef.current.visible = tMaster < 41.0 && cam.position.y < 0.85
      const mat = underwaterCurtainRef.current.material as THREE.MeshBasicMaterial
      mat.opacity = 0.35 + underwaterCurtainOpacity * 0.22
    }

    // 6. Project Surface HUD waterline & top <= 8 collision-filtered labels (~20fps throttle)
    const nowMs = performance.now()
    if (tMaster >= 29.8 && tMaster < 42.2 && nowMs - lastHudEmitRef.current > 45) {
      lastHudEmitRef.current = nowMs
      const wl = projectWorldPointToStagePct([cam.position.x * 0.4, 0, -2], cam)
      const waterlinePct = wl ? Math.max(22, Math.min(72, wl.y)) : isPortrait ? 42 : 46

      const projected: ProjectedSurfaceLabel[] = []
      for (const target of surfMap.labelTargets) {
        const pt = projectWorldPointToStagePct(target.worldPos, cam)
        if (!pt) continue
        // Collision check against higher-priority already placed labels
        const collides = projected.some(
          p => Math.abs(p.xPct - pt.x) < 15 && Math.abs(p.yPct - pt.y) < 7,
        )
        if (!collides) {
          projected.push({ ...target, xPct: pt.x, yPct: pt.y })
        }
      }
      oceanHudLatest.waterlinePct = waterlinePct
      oceanHudLatest.labels = projected
      hudListeners.forEach(fn => fn({ waterlinePct, labels: projected }))
    }

    // 7. SelectionBox projection across Boat (Boat 1 / Sail / Ladder 1) & Surface (rock target)
    if (tMaster >= 19 && tMaster < 30) {
      const local = tMaster - 19
      if (local >= 2.0 && local < 5.0 && boatWorldVisible) {
        _boatBox.set(new THREE.Vector3(-0.85, -0.1, -0.36), new THREE.Vector3(0.85, 0.82, 0.36))
        const r = projectBoxToStagePct(_boatBox, cam, 1.2)
        if (r) {
          const k = `boat:${r.x.toFixed(1)},${r.y.toFixed(1)}`
          if (k !== lastSelKeyRef.current) {
            lastSelKeyRef.current = k
            setSelectionBox({ ...r, label: 'Boat 1', visible: true })
          }
        }
      } else if (local >= 5.0 && local < 7.6 && boatWorldVisible) {
        _sailBox.set(new THREE.Vector3(-0.34, 0.14, -0.14), new THREE.Vector3(0.34, 0.82, 0.14))
        const r = projectBoxToStagePct(_sailBox, cam, 1.2)
        if (r) {
          const k = `sail:${r.x.toFixed(1)},${r.y.toFixed(1)}`
          if (k !== lastSelKeyRef.current) {
            lastSelKeyRef.current = k
            setSelectionBox({ ...r, label: 'Sail', visible: true })
          }
        }
      } else if (local >= 7.6 && local < 10.2 && boatMap.hasLongTail && boatWorldVisible) {
        _sailBox.set(
          new THREE.Vector3(-0.08, -0.05 + bobY, 0.25),
          new THREE.Vector3(0.24, 0.24 + bobY, 0.36),
        )
        const r = projectBoxToStagePct(_sailBox, cam, 1.0)
        if (r) {
          const k = `lad:${r.x.toFixed(1)},${r.y.toFixed(1)}`
          if (k !== lastSelKeyRef.current) {
            lastSelKeyRef.current = k
            setSelectionBox({ ...r, label: 'Ladder 1', visible: true })
          }
        }
      } else if (lastSelKeyRef.current !== '') {
        lastSelKeyRef.current = ''
        setSelectionBox(null)
      }
    } else if (tMaster >= 30 && tMaster < 42) {
      const local = tMaster - 30
      if (local >= 6.0 && local < 10.5 && surfMap.oldestForgottenRock) {
        const rk = surfMap.oldestForgottenRock
        _rockBox.set(
          new THREE.Vector3(rk.x - rk.scale, rk.y - rk.scale, rk.z - rk.scale),
          new THREE.Vector3(rk.x + rk.scale, rk.y + rk.scale, rk.z + rk.scale),
        )
        const r = projectBoxToStagePct(_rockBox, cam, 1.8)
        if (r) {
          const k = `rock:${r.x.toFixed(1)},${r.y.toFixed(1)}`
          if (k !== lastSelKeyRef.current) {
            lastSelKeyRef.current = k
            setSelectionBox({ ...r, label: surfMap.oldestForgottenLabel, visible: true })
          }
        }
      } else if (local < 1.5 || local >= 10.5) {
        if (lastSelKeyRef.current !== '') {
          lastSelKeyRef.current = ''
          setSelectionBox(null)
        }
      }
    }
  })

  const ladderRungOffsets = useMemo(
    () => Array.from({ length: boatMap.ladderRungs }, (_, i) => -0.07 * (i + 1)),
    [boatMap.ladderRungs],
  )

  return (
    <>
      <color attach="background" args={[sceneId === 'deep' ? '#0B3D4A' : COLORS.ocean]} />
      <fogExp2 attach="fog" args={[COLORS.tealDeep, sceneId === 'deep' ? 0.09 : 0.012]} />

      {/* Volumetric Sunset / Horizon Sky Sphere */}
      <mesh renderOrder={-3}>
        <sphereGeometry args={[500, 36, 24]} />
        <shaderMaterial
          ref={skyMatRef}
          side={THREE.BackSide}
          depthWrite={false}
          uniforms={skyUniforms}
          vertexShader={OCEAN_SKY_VERTEX}
          fragmentShader={OCEAN_SKY_FRAGMENT}
        />
      </mesh>

      {/* Sun + Atmosphere Lights */}
      <directionalLight color="#FFC37A" intensity={2.4} position={[sunDirVec.x * 40, sunDirVec.y * 40, sunDirVec.z * 40]} />
      <hemisphereLight args={['#FFB38A', COLORS.ocean, 0.6]} />
      <directionalLight color="#9FE7E0" intensity={1.2} position={[0, 12, 0]} />

      {/* Three.js Water container */}
      <group ref={waterGroupRef} />

      {/* Underside of water with Snell's Window & shimmering TIR */}
      <mesh ref={underWaterMeshRef} position={[0, -0.002, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={2}>
        <planeGeometry args={[120, 120]} />
        <shaderMaterial
          ref={underSurfaceMatRef}
          side={THREE.DoubleSide}
          transparent
          depthWrite={false}
          uniforms={underSurfaceUniforms}
          vertexShader={UNDERWATER_SURFACE_VERTEX}
          fragmentShader={UNDERWATER_SURFACE_FRAGMENT}
        />
      </mesh>

      {/* Underwater teal enclosure volume (disabled in #deep so Snell's Window shines cleanly overhead) */}
      <mesh ref={underwaterCurtainRef} position={[0, -3.5, 0]} renderOrder={-1}>
        <boxGeometry args={[120, 7.0, 120]} />
        <meshBasicMaterial color={COLORS.tealDeep} side={THREE.BackSide} transparent opacity={0.42} depthWrite={false} />
      </mesh>

      {/* Seabed at y = -6.5 with animated Voronoi caustics */}
      <mesh position={[0, -6.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[60, 60]} />
        <shaderMaterial
          ref={causticsMatRef}
          uniforms={causticsUniforms}
          vertexShader={CAUSTICS_VERTEX}
          fragmentShader={CAUSTICS_FRAGMENT}
        />
      </mesh>

      {/* Empty Long Tail seabed notice */}
      {surfMap.belowCount === 0 && (
        <mesh position={[0, -6.38, -2.5]} rotation={[-Math.PI / 3.2, 0, 0]}>
          <planeGeometry args={[2.8, 1.4]} />
          <meshBasicMaterial ref={emptySignMatRef} />
        </mesh>
      )}

      {/* Hero Paper Boat */}
      <group ref={boatGroupRef} name="hero-boat">
        <mesh name="hull" castShadow={false}>
          <bufferGeometry />
          <meshStandardMaterial
            ref={boatHullMatRef}
            color="#FAF7F0"
            roughness={0.9}
            normalScale={new THREE.Vector2(0.35, 0.35)}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Translucent inverted reflection under the waterline during #surface */}
        <mesh
          name="hull-reflection"
          position={[0, -0.02, 0]}
          scale={[1, -0.72, 1]}
          visible={sceneId === 'surface'}
        >
          <bufferGeometry />
          <meshBasicMaterial
            color="#D9F3F5"
            transparent
            opacity={0.22}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
        <lineSegments ref={creaseLineRef}>
          <bufferGeometry />
          <lineBasicMaterial color="#D8D2C4" />
        </lineSegments>

        {/* Sail Decal on starboard side of central fin */}
        {boatMap.variant !== 'empty' && (
          <mesh position={[0.02, 0.41, 0.068]} rotation={[-0.22, 0.02, 0]}>
            <planeGeometry args={[0.42, 0.42]} />
            <meshBasicMaterial ref={sailDecalMatRef} transparent depthWrite={false} />
          </mesh>
        )}

        {/* Tiny blue #2B66FA flag when no long tail */}
        <mesh ref={flagMeshRef} position={[-0.02, 0.86, 0]} visible={false}>
          <coneGeometry args={[0.06, 0.18, 3]} />
          <meshStandardMaterial color={COLORS.primaryBlue} roughness={0.6} />
        </mesh>

        {/* Starboard Rope Ladder descending from gunwale */}
        <group ref={ladderGroupRef} position={[0.08, 0.22, 0.31]} visible={false}>
          <mesh position={[-0.12, -0.45, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.9, 6]} />
            <meshStandardMaterial color="#8A5A3B" roughness={0.9} />
          </mesh>
          <mesh position={[0.12, -0.45, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.9, 6]} />
            <meshStandardMaterial color="#8A5A3B" roughness={0.9} />
          </mesh>
          {ladderRungOffsets.map((ry, idx) => (
            <mesh key={idx} position={[0, ry, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.006, 0.006, 0.25, 6]} />
              <meshStandardMaterial color="#8A5A3B" roughness={0.9} />
            </mesh>
          ))}
        </group>
      </group>

      {/* Splash droplet Points */}
      <points ref={splashPointsRef}>
        <bufferGeometry />
        <pointsMaterial color="#FFFFFF" size={0.045} sizeAttenuation transparent opacity={0.85} />
      </points>

      {/* Above-water Surface mini boats & Shallows squares */}
      <group ref={surfaceFleetRef}>
        {surfMap.surfaceBoats.map((b, i) => (
          <group
            key={b.mint}
            ref={el => {
              surfaceBoatRefs.current[i] = el
            }}
            position={[b.x, -0.02, b.z]}
            rotation={[0, b.rotY, 0]}
            scale={b.scale}
          >
            <mesh name="mini-boat-hull">
              <bufferGeometry />
              <meshStandardMaterial color={b.tintHex} roughness={0.88} side={THREE.DoubleSide} />
            </mesh>
          </group>
        ))}

        {surfMap.shallowsSquares.map((sq, i) => (
          <mesh
            key={sq.mint}
            name="shallows-sq"
            ref={el => {
              shallowsRefs.current[i] = el
            }}
            position={[sq.x, -0.05, sq.z]}
            rotation={[0, sq.rotY, 0]}
            scale={sq.scale}
          >
            <bufferGeometry />
            <meshStandardMaterial color="#F2EDE3" roughness={0.92} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>

      {/* Instanced Deep Algae Ribbons */}
      {surfMap.algae.length > 0 && (
        <instancedMesh ref={algaeMeshRef} args={[undefined, undefined, surfMap.algae.length]} />
      )}

      {/* Authority risk warning buoys (#E5484D) over flagged algae tips */}
      <group ref={buoysGroupRef} visible={false}>
        {surfMap.algae
          .filter(a => a.hasAuthorityFlag)
          .slice(0, 24)
          .map(a => (
            <mesh key={`buoy-${a.mint}`} position={[a.x, a.y + a.height + 0.14, a.z]}>
              <sphereGeometry args={[0.055, 8, 8]} />
              <meshStandardMaterial
                color={COLORS.red}
                emissive={COLORS.red}
                emissiveIntensity={1.4}
                toneMapped={false}
              />
            </mesh>
          ))}
      </group>

      {/* Instanced Abyss Rocks on seabed */}
      {surfMap.rocks.length > 0 && (
        <instancedMesh ref={rockMeshRef} args={[undefined, undefined, surfMap.rocks.length]}>
          <bufferGeometry />
          <meshStandardMaterial flatShading roughness={0.85} />
        </instancedMesh>
      )}

      {/* Marine Snow rising underwater */}
      <points ref={snowPointsRef}>
        <bufferGeometry />
        <pointsMaterial
          color={COLORS.caustic}
          size={0.035}
          sizeAttenuation
          transparent
          opacity={0.52}
        />
      </points>

      {/* Cast-iron Anchor & swaying stud chain descending from the hero boat during #surface / #deep */}
      <AnchorChain
        masterTimeRef={masterTimeRef}
        reducedMotion={reducedMotion}
        visible={sceneId === 'surface' || sceneId === 'deep'}
      />

      {/* Volumetric Feathered GLSL Sun Shafts cleanly below y = 0 */}
      <group ref={sunShaftsGroupRef} visible={false}>
        {[
          [-3.8, -3.4, -2.2, 1.8],
          [-2.1, -3.5, -3.8, 2.3],
          [-0.4, -3.45, -2.6, 2.6],
          [1.3, -3.55, -4.6, 2.1],
          [3.1, -3.45, -2.9, 1.9],
          [4.6, -3.5, -5.2, 2.2],
          [-1.2, -3.6, -6.2, 2.5],
          [2.2, -3.55, -6.8, 2.3],
        ].map(([x, y, z, w], i) => (
          <mesh key={`shaft-${i}`} position={[x, y, z]} rotation={[0, 0, -0.16]} renderOrder={1}>
            <planeGeometry args={[w, 6.4]} />
            <shaderMaterial
              ref={el => {
                godRayMatRefs.current[i] = el
              }}
              vertexShader={GOD_RAYS_VERTEX}
              fragmentShader={GOD_RAYS_FRAGMENT}
              uniforms={godRayUniformsList[i]}
              transparent
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
      </group>

      {/* Ascending underwater micro-bubbles */}
      <instancedMesh
        ref={bubblesMeshRef}
        args={[undefined, undefined, gpuTier === 'high' ? 84 : 36]}
        visible={sceneId === 'surface' || sceneId === 'deep'}
      >
        <sphereGeometry args={[1, 6, 6]} />
        <meshBasicMaterial color={COLORS.caustic} transparent opacity={0.48} />
      </instancedMesh>

      {gpuTier !== 'low' && (
        <EffectComposer multisampling={gpuTier === 'high' ? 2 : 0}>
          <Bloom
            intensity={sceneId === 'boat' ? 0.9 : 0.75}
            luminanceThreshold={sceneId === 'boat' ? 0.7 : 0.65}
            mipmapBlur
          />
          <Vignette offset={0.28} darkness={sceneId === 'deep' ? 0.6 : 0.48} />
          <Noise opacity={sceneId === 'deep' ? 0.045 : 0.038} premultiply />
          {gpuTier === 'high' && sceneId === 'deep' ? (
            <ChromaticAberration offset={new THREE.Vector2(0.0008, 0.0008)} />
          ) : (
            <Bloom intensity={0} luminanceThreshold={1} />
          )}
        </EffectComposer>
      )}
    </>
  )
}
