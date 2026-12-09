'use client'

import { useEffect, useMemo } from 'react'
import { COLORS } from '@/src/config/constants'
import type { StoryJSON } from '@/src/story/types'
import { type AspectRatio, useFilmStore } from '../../store'
import { buildGearPath, solveMeshedRotation } from './gearPath'
import { mapGearsData } from './mapping'

interface MonitorLayout {
  x: number
  y: number
  w: number
  h: number
}

interface GearsAspectLayout {
  vw: number
  vh: number
  headlineX: number
  headlineY: number
  headlineSize: number
  headlineMaxCharsPerLine: number
  statsX: number
  statsY: number
  statsSize: number
  gearACenter: [number, number]
  gearAngleAB: number
  gearAngleBC: number
  gearScale: number
  monitor: MonitorLayout
  beltY: number
  beltX: number
  beltW: number
  selectionHeadline: { x: number; y: number; w: number; h: number }
  selectionMonitor: { x: number; y: number; w: number; h: number }
}

const DIST_AB = (220 + 150) * 0.96 // 355.2
const DIST_BC = (150 + 110) * 0.96 // 249.6

function buildLayout(aspect: AspectRatio): GearsAspectLayout {
  if (aspect === '9:16') {
    const aX = 430
    const aY = 740
    const angAB = -0.35
    const angBC = 0.65
    return {
      vw: 1080,
      vh: 1920,
      headlineX: 72,
      headlineY: 260,
      headlineSize: 64,
      headlineMaxCharsPerLine: 20,
      statsX: 72,
      statsY: 420,
      statsSize: 22,
      gearACenter: [aX, aY],
      gearAngleAB: angAB,
      gearAngleBC: angBC,
      gearScale: 0.8,
      monitor: { x: 390, y: 1120, w: 300, h: 200 },
      beltY: 1470,
      beltX: 60,
      beltW: 960,
      selectionHeadline: { x: 5.5, y: 10.5, w: 89, h: 9.5 },
      selectionMonitor: { x: 35.5, y: 58.0, w: 29.0, h: 11.2 },
    }
  }

  if (aspect === '1:1') {
    const aX = 330
    const aY = 540
    const angAB = -0.38
    const angBC = 0.72
    return {
      vw: 1080,
      vh: 1080,
      headlineX: 70,
      headlineY: 145,
      headlineSize: 62,
      headlineMaxCharsPerLine: 28,
      statsX: 70,
      statsY: 230,
      statsSize: 19,
      gearACenter: [aX, aY],
      gearAngleAB: angAB,
      gearAngleBC: angBC,
      gearScale: 0.86,
      monitor: { x: 695, y: 540, w: 300, h: 200 },
      beltY: 855,
      beltX: 65,
      beltW: 950,
      selectionHeadline: { x: 5.5, y: 8.2, w: 86, h: 8.5 },
      selectionMonitor: { x: 63.8, y: 49.5, w: 28.8, h: 19.6 },
    }
  }

  // 16:9 default desktop frame (1920x1080)
  const aX = 470
  const aY = 550
  const angAB = -0.28
  const angBC = 0.62
  return {
    vw: 1920,
    vh: 1080,
    headlineX: 96,
    headlineY: 155,
    headlineSize: 76,
    headlineMaxCharsPerLine: 44,
    statsX: 96,
    statsY: 215,
    statsSize: 20,
    gearACenter: [aX, aY],
    gearAngleAB: angAB,
    gearAngleBC: angBC,
    gearScale: 1,
    monitor: { x: 1480, y: 490, w: 300, h: 200 },
    beltY: 885,
    beltX: 96,
    beltW: 1728,
    selectionHeadline: { x: 4.5, y: 7.4, w: 66, h: 9.8 },
    selectionMonitor: { x: 76.6, y: 44.8, w: 16.5, h: 19.8 },
  }
}

export function GearsScene2D({ story }: { story: StoryJSON }) {
  const aspect = useFilmStore((s) => s.aspect)
  const localT = useFilmStore((s) => s.sceneLocalTime)
  const masterTime = useFilmStore((s) => s.masterTime)
  const reducedMotion = useFilmStore((s) => s.reducedMotion)
  const setSelectionBox = useFilmStore((s) => s.setSelectionBox)
  const setDebugMapping = useFilmStore((s) => s.setDebugMapping)

  const mapping = useMemo(() => mapGearsData(story), [story])
  const layout = useMemo(() => buildLayout(aspect), [aspect])

  // Precompute static SVG tooth paths for Gears A, B, C
  const gearPaths = useMemo(
    () => ({
      a: buildGearPath({ radius: 220, teeth: 18 }),
      b: buildGearPath({ radius: 150, teeth: 12 }),
      c: buildGearPath({ radius: 110, teeth: 10 }),
    }),
    [],
  )

  useEffect(() => {
    setDebugMapping(mapping.debugText)
  }, [mapping.debugText, setDebugMapping])

  // Selection box choreography: typing headline at 0.3s -> Monitor 1 at 5.5s
  useEffect(() => {
    if (localT >= 9.0) {
      setSelectionBox(null)
    } else if (localT >= 5.5) {
      setSelectionBox({
        label: 'Monitor 1',
        x: layout.selectionMonitor.x,
        y: layout.selectionMonitor.y,
        w: layout.selectionMonitor.w,
        h: layout.selectionMonitor.h,
        visible: true,
      })
    } else if (localT >= 0.3) {
      setSelectionBox({
        label: 'Headline',
        x: layout.selectionHeadline.x,
        y: layout.selectionHeadline.y,
        w: layout.selectionHeadline.w,
        h: layout.selectionHeadline.h,
        visible: true,
      })
    } else {
      setSelectionBox(null)
    }
    return () => setSelectionBox(null)
  }, [localT, layout, setSelectionBox])

  // Typing animation: 45 ms per char starting at t=0.25s
  const typedCount = reducedMotion
    ? mapping.headlineText.length
    : Math.max(0, Math.min(mapping.headlineText.length, Math.floor((localT - 0.25) / 0.045)))
  const visibleHeadline = mapping.headlineText.slice(0, typedCount)
  const isTyping = typedCount < mapping.headlineText.length
  const cursorVisible = isTyping || Math.floor(localT * 2) % 2 === 0

  // Wrap headline for 9:16 portrait cleanly
  const headlineLines = useMemo(() => {
    if (visibleHeadline.length <= layout.headlineMaxCharsPerLine) return [visibleHeadline]
    const splitAt = mapping.headlineText.indexOf('wallet ') + 7
    if (splitAt > 0 && visibleHeadline.length > splitAt) {
      return [
        visibleHeadline.slice(0, splitAt).trimEnd(),
        visibleHeadline.slice(splitAt),
      ]
    }
    return [visibleHeadline]
  }, [visibleHeadline, mapping.headlineText, layout.headlineMaxCharsPerLine])

  // Meshed gear rotations derived deterministically from masterTime
  const tMotion = reducedMotion ? 0 : masterTime
  const rotA = mapping.startPhaseA + mapping.omegaA * tMotion
  const rotB = solveMeshedRotation(rotA, 18, 12, layout.gearAngleAB)
  const rotC = solveMeshedRotation(rotB, 12, 10, layout.gearAngleBC)

  const [ax, ay] = layout.gearACenter
  const bx = ax + Math.cos(layout.gearAngleAB) * DIST_AB
  const by = ay + Math.sin(layout.gearAngleAB) * DIST_AB
  const cx = bx + Math.cos(layout.gearAngleBC) * DIST_BC
  const cy = by + Math.sin(layout.gearAngleBC) * DIST_BC

  // Transition out (9.0 - 10.0s): expo.in scale 1 -> 6 into monitor screen centre
  const monCenterX = layout.monitor.x + layout.monitor.w * 0.5
  const monCenterY = layout.monitor.y + layout.monitor.h * 0.5
  const zoomP = reducedMotion ? 0 : Math.max(0, Math.min(1, (localT - 9.0) / 1.0))
  const zoomExpo = zoomP === 0 ? 0 : Math.pow(2, 10 * zoomP - 10)
  const stageScale = 1 + 5 * zoomExpo

  // Conveyor belt spacing & deterministic scroll offset
  const beltSpacing = 90
  const beltTravel = mapping.beltSpeedPx * tMotion
  const rollerStep = 120
  const rollerCount = Math.ceil(layout.beltW / rollerStep) + 1
  const beltOffset = beltTravel % (beltSpacing * Math.max(1, mapping.beltItems.length))

  // Fade bars in sequentially (0.8..2.6s)
  const barReveal = Math.max(0, Math.min(1, (localT - 0.8) / 1.5))

  const holesA = Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI * 2) / 6
    return { cx: Math.cos(a) * 128, cy: Math.sin(a) * 128 }
  })

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 6,
        backgroundColor: COLORS.mint,
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    >
      <svg
        viewBox={`0 0 ${layout.vw} ${layout.vh}`}
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
        style={{
          display: 'block',
          transform: `scale(${stageScale.toFixed(4)})`,
          transformOrigin: `${((monCenterX / layout.vw) * 100).toFixed(2)}% ${((monCenterY / layout.vh) * 100).toFixed(2)}%`,
          willChange: 'transform',
        }}
      >
        <defs>
          <clipPath id="gears-belt-clip">
            <rect
              x={layout.beltX}
              y={layout.beltY - 58}
              width={layout.beltW}
              height={124}
              rx={16}
            />
          </clipPath>
          <clipPath id="gears-monitor-screen">
            <rect
              x={layout.monitor.x + 14}
              y={layout.monitor.y + 14}
              width={layout.monitor.w - 28}
              height={layout.monitor.h - 28}
              rx={8}
            />
          </clipPath>
        </defs>

        {/* Typing headline + 4px cobalt cursor */}
        <g>
          {headlineLines.map((line, idx) => (
            <text
              key={idx}
              x={layout.headlineX}
              y={layout.headlineY + idx * (layout.headlineSize * 1.15)}
              fill={COLORS.ink}
              fontFamily="var(--font-sans)"
              fontWeight={800}
              fontSize={layout.headlineSize}
              letterSpacing="-0.03em"
            >
              {line}
              {idx === headlineLines.length - 1 && cursorVisible && (
                <tspan fill={COLORS.primaryBlue} fontWeight={400}>
                  |
                </tspan>
              )}
            </text>
          ))}
        </g>

        {/* Stats strip */}
        <text
          x={layout.statsX}
          y={layout.statsY}
          fill={COLORS.ink}
          fontFamily="var(--font-sans)"
          fontWeight={500}
          fontSize={layout.statsSize}
          opacity={localT >= 0.9 ? 0.9 : 0}
        >
          {mapping.statsStripText}
        </text>

        {/* Meshed Spur Gears (desaturated when tx30d === 0) */}
        <g
          transform={`translate(${ax}, ${ay}) scale(${layout.gearScale}) translate(${-ax}, ${-ay})`}
          style={mapping.isStatic ? { filter: 'saturate(0.3)' } : undefined}
        >
          {/* Gear A: 18t, r=220, #111111 + red #E5484D hub r=60 + 6 lightening holes */}
          <g transform={`translate(${ax}, ${ay}) rotate(${(rotA * 180) / Math.PI})`}>
            <path d={gearPaths.a} fill={COLORS.ink} />
            {holesA.map((h, i) => (
              <circle key={i} cx={h.cx} cy={h.cy} r={22} fill={COLORS.mint} />
            ))}
            <circle cx={0} cy={0} r={60} fill={COLORS.red} />
            <circle cx={0} cy={0} r={16} fill={COLORS.ink} />
          </g>

          {/* Gear B: 12t, r=150, #FFC93C */}
          <g transform={`translate(${bx}, ${by}) rotate(${(rotB * 180) / Math.PI})`}>
            <path d={gearPaths.b} fill={COLORS.yellow} />
            <circle cx={0} cy={0} r={42} fill={COLORS.ink} />
            <circle cx={0} cy={0} r={14} fill={COLORS.yellow} />
          </g>

          {/* Gear C: 10t, r=110, #2B66FA with #FFC93C centre */}
          <g transform={`translate(${cx}, ${cy}) rotate(${(rotC * 180) / Math.PI})`}>
            <path d={gearPaths.c} fill={COLORS.primaryBlue} />
            <circle cx={0} cy={0} r={34} fill={COLORS.yellow} />
            <circle cx={0} cy={0} r={10} fill={COLORS.ink} />
          </g>
        </g>

        {/* Right Monitor: 300x200 bezel #111111 radius 16, screen #0A0A0A */}
        <g>
          <rect
            x={layout.monitor.x}
            y={layout.monitor.y}
            width={layout.monitor.w}
            height={layout.monitor.h}
            rx={16}
            fill={COLORS.ink}
          />
          <rect
            x={layout.monitor.x + 12}
            y={layout.monitor.y + 12}
            width={layout.monitor.w - 24}
            height={layout.monitor.h - 24}
            rx={8}
            fill={COLORS.stageBlack}
          />

          <g clipPath="url(#gears-monitor-screen)">
            {/* Header inside monitor */}
            <text
              x={layout.monitor.x + 24}
              y={layout.monitor.y + 38}
              fill={COLORS.paper}
              fontFamily="var(--font-mono)"
              fontSize={14}
              fontWeight={600}
            >
              {mapping.busiestUtcLabel}
            </text>
            {mapping.busiestLocalLabel && (
              <text
                x={layout.monitor.x + 24}
                y={layout.monitor.y + 56}
                fill={COLORS.mint}
                fontFamily="var(--font-mono)"
                fontSize={12}
                opacity={0.85}
              >
                {mapping.busiestLocalLabel}
              </text>
            )}

            {/* 24-hour UTC histogram bars */}
            {mapping.histogramNorm.map((val, hr) => {
              const plotX = layout.monitor.x + 24
              const plotBaseY = layout.monitor.y + 162
              const maxH = 88
              const barW = 7
              const barGap = 3.5
              const bxPos = plotX + hr * (barW + barGap)
              const h = Math.max(3, val * maxH * barReveal)
              const isPeak = mapping.busiestUtcHour === hr && val > 0
              return (
                <rect
                  key={hr}
                  x={bxPos}
                  y={plotBaseY - h}
                  width={barW}
                  height={h}
                  rx={1.5}
                  fill={isPeak ? COLORS.yellow : COLORS.mint}
                  opacity={val > 0 ? 0.95 : 0.25}
                />
              )
            })}

            {/* Axis ticks: 0, 6, 12, 18 */}
            {[0, 6, 12, 18].map((tick) => {
              const tickX = layout.monitor.x + 24 + tick * 10.5
              return (
                <text
                  key={tick}
                  x={tickX}
                  y={layout.monitor.y + 178}
                  fill={COLORS.paper}
                  fontFamily="var(--font-mono)"
                  fontSize={10}
                  opacity={0.65}
                >
                  {tick}
                </text>
              )
            })}
          </g>
        </g>

        {/* Bottom Conveyor Belt + Swapped Token Discs */}
        <g style={mapping.isStatic ? { filter: 'saturate(0.3)' } : undefined}>
          {/* Belt track: 44px rounded rect #111111 */}
          <rect
            x={layout.beltX}
            y={layout.beltY}
            width={layout.beltW}
            height={44}
            rx={22}
            fill={COLORS.ink}
          />

          {/* Rollers every 120px with rotating crosshair mark */}
          {Array.from({ length: rollerCount }, (_, i) => {
            const rx = layout.beltX + 36 + i * rollerStep
            if (rx > layout.beltX + layout.beltW - 36) return null
            const rollerRotDeg = ((beltTravel / 14) * 180) / Math.PI
            return (
              <g
                key={i}
                transform={`translate(${rx}, ${layout.beltY + 22}) rotate(${rollerRotDeg})`}
              >
                <circle cx={0} cy={0} r={14} fill={COLORS.paper} />
                <line x1={-8} y1={0} x2={8} y2={0} stroke={COLORS.ink} strokeWidth={2.5} />
              </g>
            )
          })}

          {/* Swapped Token Discs (r=26, spacing 90px) or unavailable/empty note */}
          {mapping.swapsUnavailable || mapping.beltItems.length === 0 ? (
            <text
              x={layout.beltX + layout.beltW / 2}
              y={layout.beltY - 18}
              textAnchor="middle"
              fill={COLORS.ink}
              fontFamily="var(--font-mono)"
              fontSize={16}
              fontWeight={600}
              opacity={0.75}
            >
              {mapping.isStatic
                ? 'Belt stopped \u00B7 no transactions in 30 days'
                : 'Swap history unavailable for this wallet.'}
            </text>
          ) : (
            <g clipPath="url(#gears-belt-clip)">
              {mapping.beltItems.map((item, idx) => {
                const cycleW = beltSpacing * mapping.beltItems.length
                const rawX =
                  ((idx * beltSpacing - beltOffset) % cycleW + cycleW) % cycleW
                const drawX = layout.beltX + rawX - 40
                if (drawX < layout.beltX - 40 || drawX > layout.beltX + layout.beltW + 40) {
                  return null
                }
                return (
                  <g key={idx} transform={`translate(${drawX}, ${layout.beltY - 28})`}>
                    <circle
                      cx={0}
                      cy={0}
                      r={26}
                      fill={item.fill}
                      stroke={item.stroke ?? 'none'}
                      strokeWidth={item.stroke ? 2 : 0}
                    />
                    <text
                      x={0}
                      y={4}
                      textAnchor="middle"
                      fill={item.textColor}
                      fontFamily="var(--font-mono)"
                      fontWeight={600}
                      fontSize={12}
                    >
                      {item.symbol}
                    </text>
                  </g>
                )
              })}
            </g>
          )}
        </g>
      </svg>
    </div>
  )
}
