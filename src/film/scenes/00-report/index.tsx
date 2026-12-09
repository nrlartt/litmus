'use client'

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { COLORS } from '@/src/config/constants'
import type { StoryJSON } from '@/src/story/types'
import { TextCursor } from '../../overlay/TextCursor'
import { GRADIENT_SKY_FRAGMENT, GRADIENT_SKY_VERTEX } from '../../shaders/gradientSky.glsl'
import { useFilmStore } from '../../store'
import { mapReportData } from './mapping'
import { drawReportSlide2, getSlide2Dimensions, resolveCssFontFamily } from './slideCanvas'
import { evalReportPhase } from './timeline'

const AGENDA_ITEMS = [
  '1. Total value',
  '2. Biggest holding',
  '3. The long tail',
  '4. Activity',
  '5. Conclusions',
]

export function ReportScene2D({
  story,
  masterTimeRef,
}: {
  story: StoryJSON
  masterTimeRef: React.MutableRefObject<number>
}) {
  const localTime = useFilmStore(s => s.sceneLocalTime)
  const sceneId = useFilmStore(s => s.sceneId)
  const aspect = useFilmStore(s => s.aspect)
  const reducedMotion = useFilmStore(s => s.reducedMotion)
  const setSelectionBox = useFilmStore(s => s.setSelectionBox)

  const stageRef = useRef<HTMLDivElement | null>(null)
  const titleRef = useRef<HTMLHeadingElement | null>(null)
  const agendaRef = useRef<HTMLDivElement | null>(null)
  const slide2CanvasRef = useRef<HTMLCanvasElement | null>(null)
  const [fontsReady, setFontsReady] = useState(false)
  const slide2BoxRef = useRef({ x: 18, y: 40, w: 64, h: 20 })

  const data = useMemo(() => mapReportData(story), [story])
  const phase = evalReportPhase(localTime, reducedMotion)

  useEffect(() => {
    let alive = true
    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.ready.then(() => {
        if (alive) setFontsReady(true)
      })
    } else {
      const id = setTimeout(() => alive && setFontsReady(true), 0)
      return () => {
        clearTimeout(id)
        alive = false
      }
    }
    return () => {
      alive = false
    }
  }, [])

  // Draw pixel-identical Slide 2 onto DOM canvas
  useEffect(() => {
    const canvas = slide2CanvasRef.current
    if (!canvas || !fontsReady) return
    const serif = resolveCssFontFamily('--font-serif', 'Georgia, serif')
    slide2BoxRef.current = drawReportSlide2(canvas, aspect, phase.underlineProgress, serif)
  }, [aspect, phase.underlineProgress, fontsReady])

  // Drive SelectionBox targets per §10.0 timing
  useEffect(() => {
    if (sceneId !== 'report') return
    if (localTime >= 7.2 || localTime < 1.0) {
      setSelectionBox(null)
      return
    }

    const measureEl = (el: HTMLElement | null) => {
      const parent = stageRef.current
      if (!el || !parent) return null
      const pr = parent.getBoundingClientRect()
      const er = el.getBoundingClientRect()
      if (pr.width <= 0 || pr.height <= 0) return null
      return {
        x: ((er.left - pr.left - 8) / pr.width) * 100,
        y: ((er.top - pr.top - 8) / pr.height) * 100,
        w: ((er.width + 16) / pr.width) * 100,
        h: ((er.height + 16) / pr.height) * 100,
      }
    }

    if (localTime < 3.2) {
      const r = measureEl(titleRef.current)
      if (r) setSelectionBox({ ...r, label: 'Text 1', visible: true })
    } else if (localTime < 4.4) {
      const r = measureEl(agendaRef.current)
      if (r) setSelectionBox({ ...r, label: 'Agenda', visible: true })
    } else if (localTime >= 5.4) {
      setSelectionBox({ ...slide2BoxRef.current, label: 'Text 1', visible: true })
    } else {
      setSelectionBox(null)
    }
  }, [sceneId, localTime, aspect, setSelectionBox])

  void masterTimeRef

  const lineOpacity = (idx: number) => {
    if (reducedMotion) return 1
    const t = Math.max(0, Math.min(1, (localTime - idx * 0.12) / 0.35))
    return t
  }
  const lineTranslate = (idx: number) => {
    if (reducedMotion) return 0
    const t = Math.max(0, Math.min(1, (localTime - idx * 0.12) / 0.35))
    return 8 * (1 - t)
  }

  // Once 3D canvas takes over at 7.1s, hide the 2D white DOM slide cleanly
  if (phase.is3dTakeover) {
    return <div ref={stageRef} className="pointer-events-none absolute inset-0" />
  }

  return (
    <div
      ref={stageRef}
      data-testid="scene-report-2d"
      className="absolute inset-0 overflow-hidden bg-white text-[#111111]"
    >
      {/* Slide 1 */}
      <div
        className="absolute inset-0 bg-white"
        style={{
          transform: `translateX(${-phase.slide2Push * 100}%)`,
          willChange: 'transform',
        }}
      >
        {/* Top-right static clip-art 3-bar chart (#C9CED6) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 120 100"
          className="absolute"
          style={{
            top: aspect === '9:16' ? '14%' : '18%',
            right: aspect === '9:16' ? '6%' : '8%',
            width: aspect === '9:16' ? '14cqw' : 'clamp(48px, calc(120 / 1920 * 100cqw), 120px)',
            height: 'auto',
            opacity: lineOpacity(1),
          }}
        >
          <rect x="6" y="46" width="24" height="46" rx="2" fill={COLORS.clip} />
          <rect x="44" y="22" width="24" height="70" rx="2" fill={COLORS.clip} />
          <rect x="82" y="8" width="24" height="84" rx="2" fill={COLORS.clip} />
          <line x1="0" y1="96" x2="114" y2="96" stroke={COLORS.rule} strokeWidth="2" />
        </svg>

        <div
          className="absolute"
          style={{
            left: aspect === '9:16' ? '6%' : '8%',
            right: aspect === '9:16' ? '6%' : '12%',
            top: aspect === '9:16' ? '22%' : '22%',
          }}
        >
          <h1
            ref={titleRef}
            className="inline-block font-bold tracking-[-0.02em] text-[#111111]"
            style={{
              fontSize:
                aspect === '9:16'
                  ? 'clamp(28px, calc(56 / 1080 * 100cqw), 56px)'
                  : 'clamp(28px, calc(76 / 1920 * 100cqw), 76px)',
              lineHeight: 1.05,
              opacity: lineOpacity(0),
              transform: `translateY(${lineTranslate(0)}px)`,
            }}
          >
            Wallet Report
          </h1>

          <p
            className="mt-3 text-[#3D3D3D]"
            style={{
              fontSize:
                aspect === '9:16'
                  ? 'clamp(14px, calc(22 / 1080 * 100cqw), 24px)'
                  : 'clamp(14px, calc(30 / 1920 * 100cqw), 30px)',
              lineHeight: 1.4,
              opacity: lineOpacity(1),
              transform: `translateY(${lineTranslate(1)}px)`,
            }}
          >
            An overview
            {localTime >= 1.8 && <TextCursor tone="light" typing={false} />} of{' '}
            <span style={{ fontFamily: 'var(--font-mono)' }}>{data.addressShort}</span>
          </p>

          <hr
            className="my-6 border-0"
            style={{
              height: '1px',
              backgroundColor: COLORS.rule,
              opacity: lineOpacity(2),
            }}
          />

          <div
            ref={agendaRef}
            className="inline-flex flex-wrap gap-x-5 gap-y-2 text-[#222222]"
            style={{
              fontSize:
                aspect === '9:16'
                  ? 'clamp(12px, calc(20 / 1080 * 100cqw), 22px)'
                  : 'clamp(12px, calc(24 / 1920 * 100cqw), 24px)',
              lineHeight: 1.7,
              opacity: lineOpacity(3),
              transform: `translateY(${lineTranslate(3)}px)`,
            }}
          >
            {AGENDA_ITEMS.map((item, idx) => (
              <span key={item}>
                {item}
                {idx < AGENDA_ITEMS.length - 1 && (
                  <span aria-hidden="true" className="ml-5 text-[#C9CED6]">
                    &middot;
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>

        {/* Slide 1 corporate metadata row */}
        <div
          className="absolute flex items-center justify-between text-[#595959]"
          style={{
            left: aspect === '9:16' ? '6%' : '8%',
            right: aspect === '9:16' ? '6%' : '8%',
            bottom: aspect === '9:16' ? '22%' : '16%',
            fontSize: 'clamp(11px, calc(16 / 1920 * 100cqw), 15px)',
            opacity: lineOpacity(4),
          }}
        >
          <span>
            <span style={{ fontFamily: 'var(--font-mono)' }}>1</span>
            <span className="mx-3 text-[#E3E5E8]">|</span>
            Confidential &middot; Generated {data.generatedDate}
            {data.staleNote ? ` · ${data.staleNote}` : ''}
          </span>
        </div>
      </div>

      {/* Slide 2 ("This slide is boring.") pushed in from right at 4.4s */}
      <div
        className="absolute inset-0 bg-white"
        style={{
          transform: `translateX(${(1 - phase.slide2Push) * 100}%)`,
          willChange: 'transform',
        }}
      >
        <canvas
          ref={slide2CanvasRef}
          aria-label="This slide is boring."
          className="block h-full w-full"
        />
      </div>
    </div>
  )
}

export function ReportFall3D({
  masterTimeRef,
}: {
  masterTimeRef: React.MutableRefObject<number>
}) {
  const aspect = useFilmStore(s => s.aspect)
  const reducedMotion = useFilmStore(s => s.reducedMotion)

  const planeRef = useRef<THREE.Mesh>(null)
  const planeMatRef = useRef<THREE.MeshBasicMaterial>(null)
  const skyMatRef = useRef<THREE.ShaderMaterial>(null)
  const texRef = useRef<{ canvas: HTMLCanvasElement; tex: THREE.CanvasTexture } | null>(null)
  const skyUniforms = useMemo(
    () => ({
      uZenithColor: { value: new THREE.Color(COLORS.skyZenith) },
      uHorizonColor: { value: new THREE.Color(COLORS.skyHorizon) },
      uOpacity: { value: 0 },
    }),
    [],
  )

  useEffect(() => {
    let cancelled = false
    const canvas = document.createElement('canvas')
    const dims = getSlide2Dimensions(aspect)
    canvas.width = dims.width
    canvas.height = dims.height
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.minFilter = THREE.LinearFilter
    tex.magFilter = THREE.LinearFilter
    texRef.current = { canvas, tex }

    if (planeMatRef.current) {
      planeMatRef.current.map = tex
      planeMatRef.current.needsUpdate = true
    }

    const render = () => {
      if (cancelled || !texRef.current) return
      const serif = resolveCssFontFamily('--font-serif', 'Georgia, serif')
      drawReportSlide2(texRef.current.canvas, aspect, 1, serif)
      texRef.current.tex.needsUpdate = true
    }
    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.ready.then(render)
    } else {
      render()
    }
    return () => {
      cancelled = true
      tex.dispose()
      texRef.current = null
    }
  }, [aspect])

  useFrame(state => {
    const t = Math.max(0, Math.min(9, masterTimeRef.current))
    const phase = evalReportPhase(t, reducedMotion)
    const cam = state.camera as THREE.PerspectiveCamera
    const viewAspect = state.size.width / Math.max(1, state.size.height)

    // Keep exact pixel framing at t = 7.1s before fall starts at 7.2s
    const camZ = 5
    const vFov = 40
    if (Math.abs(cam.fov - vFov) > 0.01) {
      cam.fov = vFov
      cam.updateProjectionMatrix()
    }
    cam.position.set(0, 0, camZ)
    cam.rotation.set(phase.camPitchRad, 0, 0)

    const visH = 2 * camZ * Math.tan(THREE.MathUtils.degToRad(vFov) / 2)
    const visW = visH * viewAspect

    if (planeRef.current) {
      planeRef.current.scale.set(visW, visH, 1)
      planeRef.current.position.set(0, -4.5 * phase.fallProgress, -3.0 * phase.fallProgress)
      planeRef.current.rotation.set(-1.35 * phase.fallProgress, 0, 0.18 * phase.fallProgress)
    }
    if (skyMatRef.current) {
      skyMatRef.current.uniforms.uOpacity.value = phase.skyOpacity
    }
  })

  return (
    <>
      <color attach="background" args={['#FFFFFF']} />
      {/* Sky gradient sphere fading in behind falling slide */}
      <mesh renderOrder={-1}>
        <sphereGeometry args={[500, 32, 24]} />
        <shaderMaterial
          ref={skyMatRef}
          side={THREE.BackSide}
          transparent
          depthWrite={false}
          uniforms={skyUniforms}
          vertexShader={GRADIENT_SKY_VERTEX}
          fragmentShader={GRADIENT_SKY_FRAGMENT}
        />
      </mesh>

      {/* Unlit pixel-matched Slide 2 plane */}
      <mesh ref={planeRef}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial ref={planeMatRef} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </>
  )
}
