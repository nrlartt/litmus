'use client'

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Facade texture: off-white concrete with dark vertical window slits (reference look). */
function createFacadeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 256
  const ctx = c.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#F2EEE7'
    ctx.fillRect(0, 0, 128, 256)
    ctx.fillStyle = '#5E5A55'
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 6; col++) {
        const x = 10 + col * 19
        const y = 14 + row * 30
        ctx.fillRect(x, y, 6, 20)
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.06)'
    ctx.fillRect(0, 252, 128, 4)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

interface Building {
  x: number
  z: number
  w: number
  d: number
  h: number
  red: boolean
}

function buildCity(seed: number, towerH: number, count: number): Building[] {
  const rand = mulberry32(seed || 7)
  const out: Building[] = []
  let guard = 0
  while (out.length < count && guard < count * 20) {
    guard++
    const ang = rand() * Math.PI * 2
    const rad = 6.5 + Math.pow(rand(), 0.7) * 34
    const x = Math.cos(ang) * rad
    const z = Math.sin(ang) * rad
    // Keep the camera corridor (front of the tower) and the staircase lane clear
    if (z > 1.5 && Math.abs(x) < 10) continue
    if (z > -2.2 && z < 2.6 && x < -1.2 && x > -11) continue
    const w = 1.1 + rand() * 1.8
    const d = 1.1 + rand() * 1.8
    // Tall clusters toward the back-right like the reference skyline
    const backBias = z < -6 ? 1.35 : 0.75
    const h = Math.max(0.8, (0.6 + Math.pow(rand(), 2.2) * 1.5) * towerH * 0.55 * backBias)
    const clash = out.some(b => Math.abs(b.x - x) < (b.w + w) * 0.55 && Math.abs(b.z - z) < (b.d + d) * 0.55)
    if (clash) continue
    out.push({ x, z, w, d, h, red: rand() < 0.07 })
  }
  return out
}

export function CityScape({
  seed,
  towerH,
  lowTier,
}: {
  seed: number
  towerH: number
  lowTier: boolean
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const matRef = useRef<THREE.MeshStandardMaterial>(null)
  const buildings = useMemo(() => buildCity(seed, towerH, lowTier ? 70 : 130), [seed, towerH, lowTier])

  useEffect(() => {
    const tex = createFacadeTexture()
    tex.repeat.set(1, 2)
    if (matRef.current) {
      matRef.current.map = tex
      matRef.current.needsUpdate = true
    }
    const mesh = meshRef.current
    if (mesh) {
      const dummy = new THREE.Object3D()
      const white = new THREE.Color('#FFFFFF')
      const red = new THREE.Color('#D2402F')
      buildings.forEach((b, i) => {
        dummy.position.set(b.x, b.h / 2, b.z)
        dummy.scale.set(b.w, b.h, b.d)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
        mesh.setColorAt(i, b.red ? red : white)
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    return () => {
      tex.dispose()
    }
  }, [buildings])

  const mountains = useMemo(() => {
    const rand = mulberry32((seed || 7) + 991)
    return Array.from({ length: 9 }, (_, i) => {
      const ang = -Math.PI * 0.95 + (i / 8) * Math.PI * 0.9 + (rand() - 0.5) * 0.15
      const rad = 70 + rand() * 30
      return {
        x: Math.cos(ang) * rad,
        z: Math.sin(ang) * rad,
        h: 18 + rand() * 22,
        r: 14 + rand() * 12,
        rot: rand() * Math.PI,
      }
    })
  }, [seed])

  return (
    <group>
      <instancedMesh
        ref={meshRef}
        args={[undefined, undefined, buildings.length]}
        castShadow={!lowTier}
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial ref={matRef} roughness={0.88} metalness={0} />
      </instancedMesh>

      {mountains.map((m, i) => (
        <mesh key={i} position={[m.x, m.h / 2 - 0.5, m.z]} rotation={[0, m.rot, 0]}>
          <coneGeometry args={[m.r, m.h, 4, 1]} />
          <meshStandardMaterial color="#E4DED4" roughness={1} flatShading />
        </mesh>
      ))}
    </group>
  )
}

/**
 * One leaning slab per curve point (30 days), rising like dominoes in sync with the chart
 * draw-on. Height follows today's holdings priced on that day, so the staircase IS the data.
 */
export function CurveStaircase({
  values,
  towerH,
  masterTimeRef,
  reducedMotion,
  lowTier,
}: {
  values: number[]
  towerH: number
  masterTimeRef: React.MutableRefObject<number>
  reducedMotion: boolean
  lowTier: boolean
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummyRef = useRef(new THREE.Object3D())

  const slabs = useMemo(() => {
    if (values.length < 2) return []
    const minV = Math.min(...values)
    const maxV = Math.max(...values)
    const span = Math.max(1e-6, maxV - minV)
    const n = values.length
    return values.map((v, i) => {
      const t = i / (n - 1)
      const norm = (v - minV) / span
      return {
        x: -10.4 + t * 8.6,
        h: 0.5 + norm * towerH * 0.82,
      }
    })
  }, [values, towerH])

  useFrame(() => {
    const mesh = meshRef.current
    if (!mesh || slabs.length === 0) return
    const dummy = dummyRef.current
    const local = masterTimeRef.current - 12
    const n = slabs.length
    for (let i = 0; i < n; i++) {
      const s = slabs[i]
      // Stagger: each slab tips upright 0.09s after the previous one (domino rise)
      const start = 1.8 + (i / n) * 3.0
      const p = reducedMotion ? 1 : Math.min(1, Math.max(0, (local - start) / 0.55))
      const eased = p === 1 ? 1 : 1 - Math.pow(2, -10 * p)
      const lean = (1 - eased) * 1.35 + 0.16 // settle into a slight domino lean
      dummy.position.set(s.x, 0, 0.4)
      dummy.rotation.set(0, 0, -lean)
      dummy.scale.set(0.24, Math.max(0.001, s.h * (0.15 + 0.85 * eased)), 1.7)
      dummy.updateMatrix()
      // Pivot at the slab's base: shift geometry up via translate in matrix
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  const geo = useMemo(() => {
    const g = new THREE.BoxGeometry(1, 1, 1)
    g.translate(0, 0.5, 0) // base pivot so slabs tip from the ground
    return g
  }, [])

  useEffect(() => () => geo.dispose(), [geo])

  if (slabs.length === 0) return null

  return (
    <instancedMesh
      ref={meshRef}
      args={[geo, undefined, slabs.length]}
      castShadow={!lowTier}
      receiveShadow
      frustumCulled={false}
    >
      <meshStandardMaterial color="#EFEAE2" roughness={0.82} />
    </instancedMesh>
  )
}
