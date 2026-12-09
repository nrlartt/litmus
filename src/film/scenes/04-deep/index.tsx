'use client'

import { useEffect, useMemo, useRef } from 'react'
import { COLORS } from '@/src/config/constants'
import type { StoryJSON } from '@/src/story/types'
import { TextCursor } from '../../overlay/TextCursor'
import { useFilmStore } from '../../store'
import { clamp01 } from '../../utils/color'
import { mapDeepData } from './mapping'

function easeExpoOut(t: number): number {
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t)
}

function easeExpoInOut(t: number): number {
  if (t <= 0) return 0
  if (t >= 1) return 1
  return t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2
}

export function DeepOverlay2D({ story }: { story: StoryJSON }) {
  const sceneId = useFilmStore(s => s.sceneId)
  const localTime = useFilmStore(s => s.sceneLocalTime)
  const aspect = useFilmStore(s => s.aspect)
  const reducedMotion = useFilmStore(s => s.reducedMotion)
  const setSelectionBox = useFilmStore(s => s.setSelectionBox)

  const mapped = useMemo(() => mapDeepData(story), [story])
  const pctSpanRef = useRef<HTMLSpanElement | null>(null)

  const words = useMemo(() => {
    if (mapped.variant === 'empty') {
      return [
        { text: '0%', isPct: true },
        { text: 'of', isPct: false },
        { text: 'your', isPct: false },
        { text: 'tokens', isPct: false },
        { text: 'live', isPct: false },
        { text: 'below', isPct: false },
        { text: 'the', isPct: false },
        { text: 'surface.', isPct: false },
        { text: 'Everything', isPct: false },
        { text: 'you', isPct: false },
        { text: 'own', isPct: false },
        { text: 'can', isPct: false },
        { text: 'find', isPct: false },
        { text: 'a', isPct: false },
        { text: 'buyer.', isPct: false },
      ]
    }
    return [
      { text: mapped.longTailPctDisplay, isPct: true },
      { text: 'of', isPct: false },
      { text: 'your', isPct: false },
      { text: 'tokens', isPct: false },
      { text: 'live', isPct: false },
      { text: 'below', isPct: false },
      { text: 'the', isPct: false },
      { text: 'surface.', isPct: false },
    ]
  }, [mapped])

  // SelectionBox around percentage at 2.4s -> 7.8s
  useEffect(() => {
    if (sceneId !== 'deep') return
    if (localTime >= 2.4 && localTime < 7.8 && pctSpanRef.current) {
      const stage = pctSpanRef.current.closest('.stage-frame')
      if (!stage) return
      const sr = stage.getBoundingClientRect()
      const pr = pctSpanRef.current.getBoundingClientRect()
      if (sr.width > 0 && sr.height > 0) {
        setSelectionBox({
          x: ((pr.left - sr.left - 8) / sr.width) * 100,
          y: ((pr.top - sr.top - 6) / sr.height) * 100,
          w: ((pr.width + 16) / sr.width) * 100,
          h: ((pr.height + 12) / sr.height) * 100,
          label: 'Text 1',
          visible: true,
        })
      }
    } else if (localTime >= 7.8) {
      setSelectionBox(null)
    }
  }, [sceneId, localTime, aspect, setSelectionBox])

  const subOpacity = reducedMotion ? 1 : easeExpoOut(clamp01((localTime - 3.0) / 0.8))

  // Circular Snell's-window wipe into salmon (#F28B82) over 8.2s -> 9.0s (§10.4)
  const wipeT = clamp01((localTime - 8.2) / 0.8)
  const wipeRadius = reducedMotion ? (localTime >= 8.4 ? 150 : 0) : 150 * easeExpoInOut(wipeT)

  const secondClauses: string[] = []
  if (mapped.under1kCount > 0) {
    secondClauses.push(
      `${mapped.under1kCount} ${mapped.under1kCount === 1 ? 'has' : 'have'} less than $1,000 of liquidity.`,
    )
  }
  if (mapped.oldestSymbol && mapped.oldestLastTrade) {
    secondClauses.push(
      `The oldest forgotten one: ${mapped.oldestSymbol}, last traded ${mapped.oldestLastTrade}.`,
    )
  }

  return (
    <div data-testid="scene-deep-2d" className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
      {/* Centred editorial copy over dark ocean glass panel (#06282E >= 12:1 contrast) */}
      <div
        className="mx-auto rounded-2xl px-6 py-5 text-center backdrop-blur-md"
        style={{
          backgroundColor: 'rgba(6, 40, 46, 0.72)',
          maxWidth: aspect === '9:16' ? '88%' : aspect === '1:1' ? '80%' : '70%',
          opacity: wipeT > 0.35 ? Math.max(0, 1 - (wipeT - 0.35) / 0.35) : 1,
        }}
      >
        <h2
          className="text-white"
          style={{
            fontFamily: 'var(--font-serif)',
            fontSize:
              aspect === '9:16'
                ? 'clamp(32px, calc(72 / 1080 * 100cqw), 66px)'
                : 'clamp(34px, calc(88 / 1920 * 100cqw), 88px)',
            lineHeight: 1.04,
            textShadow: '0 2px 24px rgba(0, 15, 20, 0.55)',
          }}
        >
          {words.map((w, idx) => {
            const p = reducedMotion ? 1 : easeExpoOut(clamp01((localTime - 1.2 - idx * 0.06) / 0.9))
            return (
              <span
                key={`${w.text}-${idx}`}
                ref={w.isPct ? pctSpanRef : undefined}
                className="inline-block"
                style={{
                  opacity: p,
                  transform: `translateY(${(1 - p) * 24}px)`,
                  marginRight: idx < words.length - 1 ? '0.24em' : 0,
                }}
              >
                {w.text}
              </span>
            )
          })}
          {localTime >= 2.4 && <TextCursor tone="dark" typing={false} />}
        </h2>

        {mapped.variant === 'normal' && secondClauses.length > 0 && (
          <div
            className="mx-auto mt-5 inline-block rounded-xl px-5 py-3 text-[#E6FAFA]"
            style={{
              backgroundColor: 'rgba(6, 40, 46, 0.62)',
              backdropFilter: 'blur(8px)',
              opacity: subOpacity,
              fontSize:
                aspect === '9:16'
                  ? 'clamp(13px, calc(20 / 1080 * 100cqw), 18px)'
                  : 'clamp(14px, calc(22 / 1920 * 100cqw), 22px)',
              lineHeight: 1.5,
            }}
          >
            {secondClauses.join(' ')}
          </div>
        )}
      </div>

      {/* Snell's-window circular SVG wipe into #F28B82 salmon (#gauge) */}
      {wipeRadius > 0 && (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 z-30 h-full w-full"
        >
          <circle cx="50" cy="36" r={wipeRadius} fill={COLORS.salmon} />
        </svg>
      )}
    </div>
  )
}
