'use client'

import gsap from 'gsap'
import { useEffect, useRef, useState } from 'react'
import type { StoryJSON } from '@/src/story/types'
import { useFilmStore } from '../store'
import { getSceneById } from '../timeline'

export function Counter({ story }: { story: StoryJSON }) {
  const sceneId = useFilmStore(s => s.sceneId)
  const aspect = useFilmStore(s => s.aspect)
  const reducedMotion = useFilmStore(s => s.reducedMotion)
  const sceneLocalTime = useFilmStore(s => s.sceneLocalTime)

  const entry = story.counters[sceneId]
  const sceneDef = getSceneById(sceneId)
  // Report becomes dark sky after 7.2s fall
  const isDarkSurface = sceneDef.isDark || (sceneId === 'report' && sceneLocalTime >= 7.2)

  const [displayNum, setDisplayNum] = useState<string>(
    entry.value !== null ? Math.round(entry.value).toLocaleString('en-US') : '\u2014',
  )
  const valRef = useRef<{ n: number }>({ n: entry.value ?? 0 })

  useEffect(() => {
    if (entry.value === null || reducedMotion) return
    const target = entry.value
    const tween = gsap.to(valRef.current, {
      n: target,
      duration: 0.65,
      ease: 'power2.out',
      onUpdate: () => {
        setDisplayNum(Math.round(valRef.current.n).toLocaleString('en-US'))
      },
      onComplete: () => {
        setDisplayNum(Math.round(target).toLocaleString('en-US'))
      },
    })
    return () => {
      tween.kill()
    }
  }, [entry.value, reducedMotion, sceneId])

  const renderedNum =
    entry.value === null
      ? '\u2014'
      : reducedMotion
        ? Math.round(entry.value).toLocaleString('en-US')
        : displayNum

  const posStyle =
    aspect === '9:16'
      ? { top: 'var(--safe-top)', right: 'var(--safe-x)' }
      : { bottom: 'calc(var(--safe-bottom) * 0.45)', right: 'var(--safe-x)' }

  return (
    <div
      data-testid="film-counter"
      className="pointer-events-none absolute z-30 text-right transition-colors duration-400"
      style={{
        ...posStyle,
        color: isDarkSurface ? '#F5F5F5' : '#111111',
      }}
    >
      <div
        className={`inline-block rounded-lg px-2.5 py-1.5 transition-colors duration-400 ${
          isDarkSurface ? 'bg-[#0A0A0C]/65 backdrop-blur-sm' : 'bg-transparent'
        }`}
      >
        <div
          className="tabular-nums font-semibold tracking-tight"
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize:
              aspect === '9:16'
                ? 'clamp(16px, calc(26 / 1080 * 100cqw), 28px)'
                : 'clamp(14px, calc(28 / 1920 * 100cqw), 30px)',
            lineHeight: 1,
          }}
        >
          {renderedNum}
        </div>
        <div
          className="mt-1 font-medium uppercase"
          style={{
            fontSize: 'clamp(11px, calc(13 / 1920 * 100cqw), 13px)',
            letterSpacing: '0.06em',
            lineHeight: 1.2,
            opacity: isDarkSurface ? 0.92 : 0.78,
          }}
        >
          {entry.caption}
        </div>
      </div>
    </div>
  )
}
