'use client'

import gsap from 'gsap'
import { useEffect, useRef } from 'react'
import { COLORS } from '@/src/config/constants'
import { useFilmStore } from '../store'
import { registerFilmEases } from '../timeline'

const HANDLES: Array<{ left: string; top: string }> = [
  { left: '0%', top: '0%' },
  { left: '50%', top: '0%' },
  { left: '100%', top: '0%' },
  { left: '100%', top: '50%' },
  { left: '100%', top: '100%' },
  { left: '50%', top: '100%' },
  { left: '0%', top: '100%' },
  { left: '0%', top: '50%' },
]

export function SelectionBox() {
  const box = useFilmStore(s => s.selectionBox)
  const sceneId = useFilmStore(s => s.sceneId)
  const reducedMotion = useFilmStore(s => s.reducedMotion)
  const elRef = useRef<HTMLDivElement | null>(null)
  const wasVisible = useRef(false)
  const lastSceneRef = useRef(sceneId)

  useEffect(() => {
    registerFilmEases()
  }, [])

  useEffect(() => {
    const el = elRef.current
    if (!el) return

    const sceneSwitched = lastSceneRef.current !== sceneId
    lastSceneRef.current = sceneId

    if (!box || !box.visible) {
      gsap.killTweensOf(el)
      if (wasVisible.current && !sceneSwitched) {
        gsap.to(el, {
          opacity: 0,
          duration: reducedMotion ? 0.05 : 0.25,
          ease: 'power2.out',
        })
      } else {
        gsap.set(el, { opacity: 0 })
      }
      wasVisible.current = false
      return
    }

    gsap.killTweensOf(el)
    if (!wasVisible.current) {
      wasVisible.current = true
      gsap.set(el, {
        left: `${box.x}%`,
        top: `${box.y}%`,
        width: `${box.w}%`,
        height: `${box.h}%`,
      })
      gsap.fromTo(
        el,
        { opacity: 0, scale: reducedMotion ? 1 : 0.96 },
        {
          opacity: 1,
          scale: 1,
          duration: reducedMotion ? 0.05 : 0.35,
          ease: 'power3.out',
        },
      )
    } else {
      gsap.to(el, {
        left: `${box.x}%`,
        top: `${box.y}%`,
        width: `${box.w}%`,
        height: `${box.h}%`,
        opacity: 1,
        duration: reducedMotion ? 0.05 : 0.6,
        ease: reducedMotion ? 'none' : 'editor',
      })
    }
  }, [box, sceneId, reducedMotion])

  return (
    <div
      ref={elRef}
      aria-hidden="true"
      className="pointer-events-none absolute z-30 opacity-0"
      style={{
        border: `1.5px solid ${COLORS.select}`,
        transformOrigin: 'center center',
      }}
    >
      {box?.label && (
        <div
          className="absolute -top-6 left-0 whitespace-nowrap font-semibold text-white"
          style={{
            backgroundColor: COLORS.select,
            fontSize: 'clamp(11px, calc(18 / 1920 * 100cqw), 14px)',
            lineHeight: 1.2,
            padding: '2px 6px',
            borderRadius: '3px',
          }}
        >
          {box.label}
        </div>
      )}
      {/* Top-center Keynote rotation lollipop handle */}
      <span
        aria-hidden="true"
        className="absolute left-1/2 block"
        style={{
          width: '1.5px',
          height: '14px',
          top: '-14px',
          transform: 'translateX(-50%)',
          backgroundColor: COLORS.select,
        }}
      />
      <span
        aria-hidden="true"
        className="absolute left-1/2 block rounded-full bg-white"
        style={{
          width: '8px',
          height: '8px',
          top: '-17px',
          transform: 'translateX(-50%)',
          border: `1.5px solid ${COLORS.select}`,
        }}
      />
      {HANDLES.map((pos, i) => (
        <span
          key={i}
          className="absolute block rounded-full bg-white"
          style={{
            width: '8px',
            height: '8px',
            left: pos.left,
            top: pos.top,
            transform: 'translate(-50%, -50%)',
            border: `1.5px solid ${COLORS.select}`,
          }}
        />
      ))}
    </div>
  )
}
