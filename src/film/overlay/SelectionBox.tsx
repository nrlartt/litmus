'use client'

import gsap from 'gsap'
import { useEffect, useRef } from 'react'
import { useFilmStore } from '../store'
import { registerFilmEases } from '../timeline'

const SELECT_BLUE = '#2B5CFF'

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
        rotate: box.rotationDeg ?? 0,
      })
      gsap.fromTo(
        el,
        { opacity: 0, scale: reducedMotion ? 1 : 0.94 },
        {
          opacity: 1,
          scale: 1,
          duration: reducedMotion ? 0.05 : 0.35,
          ease: reducedMotion ? 'none' : 'back.out(2.2)',
        },
      )
    } else {
      gsap.to(el, {
        left: `${box.x}%`,
        top: `${box.y}%`,
        width: `${box.w}%`,
        height: `${box.h}%`,
        rotate: box.rotationDeg ?? 0,
        opacity: 1,
        duration: reducedMotion ? 0.05 : 0.55,
        ease: reducedMotion ? 'none' : 'editor',
      })
    }
  }, [box, sceneId, reducedMotion])

  const borderPx = box?.thickness ?? 2.4

  return (
    <div
      ref={elRef}
      aria-hidden="true"
      className="pointer-events-none absolute z-30 opacity-0"
      style={{
        border: `${borderPx}px solid ${SELECT_BLUE}`,
        backgroundColor: box?.fill ? 'rgba(43, 92, 255, 0.10)' : 'transparent',
        transformOrigin: 'center center',
      }}
    >
      {box?.showLabel && box.label && (
        <div
          className="absolute -top-6 left-0 whitespace-nowrap font-semibold text-white"
          style={{
            backgroundColor: SELECT_BLUE,
            fontSize: 'clamp(11px, calc(16 / 1920 * 100cqw), 14px)',
            lineHeight: 1.2,
            padding: '2px 6px',
            borderRadius: '3px',
          }}
        >
          {box.label}
        </div>
      )}
      {/* Top-center Keynote rotation lollipop handle (60 px scaled cleanly on stage) */}
      <span
        aria-hidden="true"
        className="absolute left-1/2 block"
        style={{
          width: `${Math.max(2, borderPx * 0.85)}px`,
          height: 'clamp(22px, calc(60 / 1080 * 100cqh), 60px)',
          bottom: '100%',
          transform: 'translateX(-50%)',
          backgroundColor: SELECT_BLUE,
        }}
      />
      <span
        aria-hidden="true"
        className="absolute left-1/2 block rounded-full bg-white"
        style={{
          width: 'clamp(8px, calc(11 / 1920 * 100cqw), 12px)',
          height: 'clamp(8px, calc(11 / 1920 * 100cqw), 12px)',
          bottom: 'calc(100% + clamp(22px, calc(60 / 1080 * 100cqh), 60px))',
          transform: 'translate(-50%, 50%)',
          border: `2px solid ${SELECT_BLUE}`,
        }}
      />
      {HANDLES.map((pos, i) => (
        <span
          key={i}
          className="absolute block bg-white"
          style={{
            width: 'clamp(8px, calc(10 / 1920 * 100cqw), 11px)',
            height: 'clamp(8px, calc(10 / 1920 * 100cqw), 11px)',
            left: pos.left,
            top: pos.top,
            transform: 'translate(-50%, -50%)',
            border: `2px solid ${SELECT_BLUE}`,
          }}
        />
      ))}
    </div>
  )
}
