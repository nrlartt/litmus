'use client'

import { AdaptiveDpr, PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import type { StoryJSON } from '@/src/story/types'
import { ReportFall3D } from './scenes/00-report'
import { TowerScene3D } from './scenes/01-tower'
import { SignatureScene3D } from './scenes/08-signature'
import { OceanWorld } from './scenes/OceanWorld'
import { useFilmStore } from './store'

type CaptureFn = () => HTMLCanvasElement | null
let activeCaptureFn: CaptureFn | null = null

export function captureStageWebGL(): HTMLCanvasElement | null {
  return activeCaptureFn ? activeCaptureFn() : null
}

function PerfMonitorBridge() {
  const { gl, scene, camera } = useThree()
  const debug = useFilmStore(s => s.debug)
  const setPerfStats = useFilmStore(s => s.setPerfStats)
  const accRef = useRef({ frames: 0, elapsed: 0 })

  useEffect(() => {
    activeCaptureFn = () => {
      gl.render(scene, camera)
      return gl.domElement
    }
    return () => {
      activeCaptureFn = null
    }
  }, [gl, scene, camera])

  useFrame((_, delta) => {
    if (!debug) return
    accRef.current.frames += 1
    accRef.current.elapsed += delta
    if (accRef.current.elapsed >= 0.4) {
      const fps = Math.round(accRef.current.frames / accRef.current.elapsed)
      setPerfStats({
        fps,
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        textures: gl.info.memory.textures,
      })
      accRef.current.frames = 0
      accRef.current.elapsed = 0
    }
  })

  return null
}

function SceneMount({
  story,
  masterTimeRef,
}: {
  story: StoryJSON
  masterTimeRef: React.MutableRefObject<number>
}) {
  const sceneId = useFilmStore(s => s.sceneId)
  const sceneLocalTime = useFilmStore(s => s.sceneLocalTime)
  const showReport3D = sceneId === 'report' && sceneLocalTime >= 10.6
  const showTower3D = sceneId === 'tower'
  const showOcean3D = sceneId === 'boat' || sceneId === 'surface' || sceneId === 'deep'
  const showSignature3D = sceneId === 'signature'

  return (
    <>
      <PerfMonitorBridge />
      {showReport3D && <ReportFall3D masterTimeRef={masterTimeRef} />}
      {showTower3D && <TowerScene3D story={story} masterTimeRef={masterTimeRef} />}
      {showOcean3D && <OceanWorld story={story} masterTimeRef={masterTimeRef} />}
      {showSignature3D && <SignatureScene3D story={story} masterTimeRef={masterTimeRef} />}
    </>
  )
}

export default function Stage3D({
  story,
  masterTimeRef,
}: {
  story: StoryJSON
  masterTimeRef: React.MutableRefObject<number>
}) {
  const gpuTier = useFilmStore(s => s.gpuTier)
  const declineTier = useFilmStore(s => s.declineTier)
  const sceneId = useFilmStore(s => s.sceneId)
  const sceneLocalTime = useFilmStore(s => s.sceneLocalTime)

  const [tabVisible, setTabVisible] = useState(true)

  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  const is3DSceneActive =
    (sceneId === 'report' && sceneLocalTime >= 10.6) ||
    sceneId === 'tower' ||
    sceneId === 'boat' ||
    sceneId === 'surface' ||
    sceneId === 'deep' ||
    sceneId === 'signature'

  const dpr: [number, number] | number =
    gpuTier === 'high' ? [1, 2] : gpuTier === 'medium' ? [1, 1.5] : 1

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10"
      style={{
        opacity: is3DSceneActive ? 1 : 0,
      }}
    >
      <Canvas
        dpr={dpr}
        flat={false}
        shadows={gpuTier === 'low' ? false : 'soft'}
        frameloop={tabVisible && is3DSceneActive ? 'always' : 'demand'}
        gl={{
          antialias: false,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
          alpha: false,
        }}
        camera={{ fov: 40, near: 0.1, far: 1200, position: [0, 0, 5] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping
          gl.toneMappingExposure = 1.0
          gl.outputColorSpace = THREE.SRGBColorSpace
        }}
      >
        <PerformanceMonitor onDecline={() => declineTier()} flipflops={3} />
        <AdaptiveDpr />
        <SceneMount story={story} masterTimeRef={masterTimeRef} />
      </Canvas>
    </div>
  )
}
