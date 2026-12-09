'use client'

import { MeshReflectorMaterial } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Bloom, DepthOfField, EffectComposer, Noise, Vignette } from '@react-three/postprocessing'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { COLORS } from '@/src/config/constants'
import type { StoryJSON } from '@/src/story/types'
import { aspectToNumber, fitCamera } from '../../camera/fitCamera'
import { useFilmStore } from '../../store'
import { resolveCssFontFamily } from '../00-report/slideCanvas'
import { mapSignatureData } from './mapping'
import { drawSignatureSlide, getSignatureCanvasDims } from './signatureCanvas'
import { evalSignaturePhase } from './timeline'

let rectLightInit = false

export function SignatureScene3D({
  story,
  masterTimeRef,
}: {
  story: StoryJSON
  masterTimeRef: React.MutableRefObject<number>
}) {
  const aspect = useFilmStore(s => s.aspect)
  const gpuTier = useFilmStore(s => s.gpuTier)
  const reducedMotion = useFilmStore(s => s.reducedMotion)
  const sealedSig = useFilmStore(s => s.sealedSig)
  const setSelectionBox = useFilmStore(s => s.setSelectionBox)

  const slideGroupRef = useRef<THREE.Group>(null)
  const slideMatRef = useRef<THREE.MeshStandardMaterial>(null)
  const lowFloorMatRef = useRef<THREE.MeshStandardMaterial>(null)
  const rectLightRef = useRef<THREE.RectAreaLight>(null)
  const slideTexRef = useRef<{ canvas: HTMLCanvasElement; tex: THREE.CanvasTexture } | null>(null)
  const lastDrawKeyRef = useRef<string>('')
  const fontsRef = useRef({ inter: 'system-ui, sans-serif', serif: 'Georgia, serif', ready: false })

  const mapped = useMemo(() => mapSignatureData(story), [story])

  useEffect(() => {
    setSelectionBox(null)
    if (!rectLightInit) {
      RectAreaLightUniformsLib.init()
      rectLightInit = true
    }
  }, [setSelectionBox])

  const slideW = aspect === '9:16' ? 2.7 : 4.8
  const slideH = aspect === '9:16' ? 4.8 : 2.7
  const baseRotY = aspect === '1:1' ? 0.3 : 0.42

  useEffect(() => {
    const c = document.createElement('canvas')
    const dims = getSignatureCanvasDims(aspect)
    c.width = dims.width
    c.height = dims.height
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    slideTexRef.current = { canvas: c, tex: t }
    lastDrawKeyRef.current = ''
    if (slideMatRef.current) {
      slideMatRef.current.map = t
      slideMatRef.current.needsUpdate = true
    }
    return () => {
      t.dispose()
      slideTexRef.current = null
    }
  }, [aspect])

  // Subtle baked floor radial gradient texture for low tier
  useEffect(() => {
    if (gpuTier !== 'low') return
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 512
    const ctx = c.getContext('2d')
    if (ctx) {
      const grad = ctx.createRadialGradient(256, 256, 16, 256, 256, 250)
      grad.addColorStop(0, '#2C364F')
      grad.addColorStop(0.42, '#161923')
      grad.addColorStop(0.75, '#0D0E12')
      grad.addColorStop(1, '#08080A')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, 512, 512)
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    if (lowFloorMatRef.current) {
      lowFloorMatRef.current.map = t
      lowFloorMatRef.current.needsUpdate = true
    }
    return () => {
      t.dispose()
    }
  }, [gpuTier])

  useEffect(() => {
    let alive = true
    const initFonts = () => {
      if (!alive) return
      fontsRef.current = {
        inter: resolveCssFontFamily('--font-inter', 'system-ui, sans-serif'),
        serif: resolveCssFontFamily('--font-serif', 'Georgia, serif'),
        ready: true,
      }
      lastDrawKeyRef.current = ''
    }
    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.ready.then(initFonts)
    } else {
      initFonts()
    }
    return () => {
      alive = false
    }
  }, [])

  // Compute fitted camera parameters for current aspect so slide & reflective floor both read cleanly
  const camFit = useMemo(() => {
    const box = new THREE.Box3(
      new THREE.Vector3(-slideW * 0.52, 0.2, -0.5),
      new THREE.Vector3(slideW * 0.52, 1.95 + slideH * 0.52, 0.5),
    )
    return fitCamera(box, aspectToNumber(aspect), 32, aspect === '9:16' ? 1.38 : 1.32)
  }, [aspect, slideW, slideH])

  useFrame(state => {
    const localTime = Math.max(0, Math.min(10, masterTimeRef.current - 80))
    const phase = evalSignaturePhase(localTime, mapped.verdictLine.length, reducedMotion)

    // Redraw Slide CanvasTexture only when typed chars, blink state, seal, or aspect changes
    const blinkOn = phase.typingActive || Math.floor(localTime / 0.53) % 2 === 0
    const drawKey = `${aspect}:${phase.typedCount}:${blinkOn ? 1 : 0}:${sealedSig ? 1 : 0}:${fontsRef.current.ready ? 1 : 0}`
    if (drawKey !== lastDrawKeyRef.current && slideTexRef.current) {
      lastDrawKeyRef.current = drawKey
      drawSignatureSlide(slideTexRef.current.canvas, {
        aspect,
        addressShort: mapped.addressShort,
        verdictLine: mapped.verdictLine,
        typedCount: phase.typedCount,
        cursorVisible: localTime >= 2.4 && blinkOn,
        dateDisplay: mapped.dateDisplay,
        sealed: Boolean(sealedSig),
        pattern: mapped.pattern,
        interFamily: fontsRef.current.inter,
        serifFamily: fontsRef.current.serif,
      })
      slideTexRef.current.tex.needsUpdate = true
    }

    // Float ±0.03m with 4s period from master time
    const slideY = aspect === '9:16' ? 2.6 : 1.85
    if (slideGroupRef.current) {
      const floatY = reducedMotion
        ? 0
        : Math.sin((masterTimeRef.current / 4) * Math.PI * 2) * 0.03
      slideGroupRef.current.position.set(0, slideY + floatY, 0)
      slideGroupRef.current.rotation.set(-0.12, baseRotY, 0.03)
    }

    // Smooth camera dolly showing floating slide + studio floor reflection below
    const persp = state.camera as THREE.PerspectiveCamera
    if (Math.abs(persp.fov - camFit.fov) > 0.05) {
      persp.fov = camFit.fov
      persp.updateProjectionMatrix()
    }
    const endDist = Math.max(7.2, camFit.distance)
    const startDist = endDist + 3.0
    const cx = THREE.MathUtils.lerp(0, aspect === '9:16' ? 0.6 : 1.5, phase.camProgress)
    const cy = THREE.MathUtils.lerp(2.1, aspect === '9:16' ? 2.5 : 1.9, phase.camProgress)
    const cz = THREE.MathUtils.lerp(startDist, endDist, phase.camProgress)
    persp.position.set(cx, cy, cz)
    persp.lookAt(0, aspect === '9:16' ? 1.85 : 1.35, 0)

    if (rectLightRef.current) {
      rectLightRef.current.lookAt(0, 1.55, 0)
    }
  })

  const reflectorRes = gpuTier === 'high' ? 1024 : 512

  return (
    <>
      <color attach="background" args={[COLORS.stageBlack]} />

      {/* Studio lights per §10.8 */}
      <ambientLight intensity={0.22} />
      <rectAreaLight
        ref={rectLightRef}
        args={['#FFFFFF', 4, 6, 2]}
        position={[0.8, 3.8, 3.4]}
      />
      <spotLight
        color="#FFFFFF"
        intensity={30}
        angle={0.5}
        penumbra={0.8}
        position={[-4, 5, 4]}
        decay={1.4}
      />
      <pointLight color={COLORS.skyZenith} intensity={0.8} position={[2, 2, -2]} />

      {/* 40x40 dark reflective studio floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[40, 40]} />
        {gpuTier === 'low' ? (
          <meshStandardMaterial ref={lowFloorMatRef} color="#0E0E0E" roughness={0.35} />
        ) : (
          <MeshReflectorMaterial
            resolution={reflectorRes}
            mirror={0.85}
            blur={[300, 80]}
            mixBlur={0.8}
            mixStrength={2.2}
            roughness={0.25}
            depthScale={1.1}
            minDepthThreshold={0.4}
            maxDepthThreshold={1.4}
            color="#0B0B0C"
            metalness={0.5}
            dithering
          />
        )}
      </mesh>

      {/* Floating verdict slide */}
      <group ref={slideGroupRef} position={[0, 1.55, 0]} rotation={[-0.12, baseRotY, 0.03]}>
        {/* 0.02 m white slab edge */}
        <mesh>
          <boxGeometry args={[slideW, slideH, 0.02]} />
          <meshStandardMaterial color={COLORS.paper} roughness={0.4} />
        </mesh>
        {/* Front textured canvas face */}
        <mesh position={[0, 0, 0.011]}>
          <planeGeometry args={[slideW, slideH]} />
          <meshStandardMaterial ref={slideMatRef} roughness={0.4} />
        </mesh>
      </group>

      {gpuTier === 'high' && (
        <EffectComposer multisampling={2}>
          <Bloom intensity={0.35} luminanceThreshold={0.9} mipmapBlur />
          <Vignette offset={0.25} darkness={0.75} />
          <Noise opacity={0.03} premultiply />
          <DepthOfField target={[0, 1.55, 0]} focusRange={2.5} bokehScale={1.5} />
        </EffectComposer>
      )}
      {gpuTier === 'medium' && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={0.35} luminanceThreshold={0.9} mipmapBlur />
          <Vignette offset={0.25} darkness={0.75} />
          <Noise opacity={0.03} premultiply />
        </EffectComposer>
      )}
    </>
  )
}
