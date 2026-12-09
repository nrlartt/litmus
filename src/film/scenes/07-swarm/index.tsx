'use client'

import { useEffect, useMemo } from 'react'
import { COLORS } from '@/src/config/constants'
import type { StoryJSON } from '@/src/story/types'
import { type AspectRatio, useFilmStore } from '../../store'
import { solveThreeSegmentArm } from './ikArm'
import { mapSwarmData } from './mapping'

const PAPER_BG = '#F7F4EC'

interface SwarmAspectLayout {
  vw: number
  vh: number
  cx: number
  cy: number
  cardSize: number
  redArmBase: { x: number; y: number }
  yellowArmBase: { x: number; y: number }
}

function buildSwarmLayout(aspect: AspectRatio): SwarmAspectLayout {
  if (aspect === '9:16') {
    return {
      vw: 1080,
      vh: 1920,
      cx: 540,
      cy: 900,
      cardSize: 210,
      redArmBase: { x: 80, y: 1470 },
      yellowArmBase: { x: 1000, y: 240 },
    }
  }
  if (aspect === '1:1') {
    return {
      vw: 1080,
      vh: 1080,
      cx: 540,
      cy: 520,
      cardSize: 210,
      redArmBase: { x: 65, y: 865 },
      yellowArmBase: { x: 1020, y: 80 },
    }
  }
  return {
    vw: 1920,
    vh: 1080,
    cx: 960,
    cy: 525,
    cardSize: 220,
    redArmBase: { x: 90, y: 845 },
    yellowArmBase: { x: 1770, y: 70 },
  }
}

function renderArcSegment(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
): string {
  const s = (startDeg * Math.PI) / 180
  const e = (endDeg * Math.PI) / 180
  const x1 = cx + Math.cos(s) * r
  const y1 = cy + Math.sin(s) * r
  const x2 = cx + Math.cos(e) * r
  const y2 = cy + Math.sin(e) * r
  const diff = ((endDeg - startDeg) % 360 + 360) % 360
  const largeArc = diff > 180 ? 1 : 0
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
}

function renderSignatureGlyph(
  cellValue: number,
  col: number,
  row: number,
  cellSize: number,
  palette: string[],
) {
  const glyph = (cellValue >> 4) & 7
  if (glyph === 0) return null
  const rot = ((cellValue >> 2) & 3) * 90
  const color = palette[cellValue & 3] ?? COLORS.ink

  const x = col * cellSize
  const y = row * cellSize
  const cx = x + cellSize * 0.5
  const cy = y + cellSize * 0.5
  const s = cellSize * 0.82
  const hs = s * 0.5

  let shape: React.ReactNode = null
  if (glyph === 1) {
    // Quarter circle
    shape = (
      <path
        d={`M ${-hs} ${-hs} L ${hs} ${-hs} A ${s} ${s} 0 0 1 ${-hs} ${hs} Z`}
        fill={color}
      />
    )
  } else if (glyph === 2) {
    // Half circle
    shape = (
      <path
        d={`M ${-hs} 0 A ${hs} ${hs} 0 0 1 ${hs} 0 Z`}
        fill={color}
      />
    )
  } else if (glyph === 3) {
    // Full circle
    shape = <circle cx={0} cy={0} r={hs * 0.88} fill={color} />
  } else if (glyph === 4) {
    // Square
    shape = <rect x={-hs * 0.86} y={-hs * 0.86} width={s * 0.86} height={s * 0.86} fill={color} />
  } else {
    // Triangle
    shape = (
      <polygon
        points={`0,${(-hs * 0.9).toFixed(1)} ${(hs * 0.9).toFixed(1)},${(hs * 0.9).toFixed(1)} ${(-hs * 0.9).toFixed(1)},${(hs * 0.9).toFixed(1)}`}
        fill={color}
      />
    )
  }

  return (
    <g key={`${row}-${col}`} transform={`translate(${cx.toFixed(2)}, ${cy.toFixed(2)}) rotate(${rot})`}>
      {shape}
    </g>
  )
}

function backOut(t: number, overshoot = 1.4): number {
  const u = Math.max(0, Math.min(1, t))
  const c3 = overshoot + 1
  return 1 + c3 * Math.pow(u - 1, 3) + overshoot * Math.pow(u - 1, 2)
}

function expoOut(t: number): number {
  const u = Math.max(0, Math.min(1, t))
  return u === 1 ? 1 : 1 - Math.pow(2, -10 * u)
}

function sineInOut(t: number): number {
  const u = Math.max(0, Math.min(1, t))
  return -(Math.cos(Math.PI * u) - 1) / 2
}

export function SwarmScene2D({ story }: { story: StoryJSON }) {
  const aspect = useFilmStore((s) => s.aspect)
  const localT = useFilmStore((s) => s.sceneLocalTime)
  const masterTime = useFilmStore((s) => s.masterTime)
  const reducedMotion = useFilmStore((s) => s.reducedMotion)
  const setSelectionBox = useFilmStore((s) => s.setSelectionBox)
  const setDebugMapping = useFilmStore((s) => s.setDebugMapping)

  const layout = useMemo(() => buildSwarmLayout(aspect), [aspect])
  const mapping = useMemo(
    () => mapSwarmData(story, aspect, layout.cx, layout.cy),
    [story, aspect, layout.cx, layout.cy],
  )

  useEffect(() => {
    setDebugMapping(mapping.debugText)
  }, [mapping.debugText, setDebugMapping])

  // SelectionBox around centre card from 2.5s -> clears on exit lift at 7.8s
  useEffect(() => {
    if (localT >= 2.5 && localT < 7.8) {
      const wPct = ((layout.cardSize + 14) / layout.vw) * 100
      const hPct = ((layout.cardSize + 14) / layout.vh) * 100
      setSelectionBox({
        label: 'Signature 1',
        x: (layout.cx / layout.vw) * 100 - wPct * 0.5,
        y: (layout.cy / layout.vh) * 100 - hPct * 0.5,
        w: wPct,
        h: hPct,
        visible: true,
      })
    } else {
      setSelectionBox(null)
    }
    return () => setSelectionBox(null)
  }, [localT, layout, setSelectionBox])

  // Centre card rotateY entrance (1.6s .. 2.4s, back.out(1.4))
  const cardEnterP = reducedMotion ? 1 : Math.max(0, Math.min(1, (localT - 1.6) / 0.8))
  const cardFlipDeg = cardEnterP <= 0 ? 90 : (1 - backOut(cardEnterP, 1.4)) * 90
  const cardScaleX = Math.max(0.001, Math.cos((cardFlipDeg * Math.PI) / 180))

  // Exit transition (7.8 .. 9.0s): card lifts and scales; 8.1..9.0s dark stage crossfade
  const exitP = reducedMotion ? 0 : Math.max(0, Math.min(1, (localT - 7.8) / 1.2))
  const exitEase = sineInOut(exitP)
  const exitCardScale = 1 + exitEase * 0.9
  const exitCardLiftY = -exitEase * 36
  const fadeDarkAlpha = reducedMotion ? 0 : Math.max(0, Math.min(1, (localT - 8.1) / 0.85))

  // Retarget IK mechanical arms every 2.2s toward ring label anchors / rings
  const tMotion = reducedMotion ? 0 : masterTime
  const segIndex = Math.floor(localT / 2.2)
  const segT = sineInOut((localT % 2.2) / 2.2)

  const anchorA0 = mapping.labels[0]
    ? { x: mapping.labels[0].anchorX, y: mapping.labels[0].anchorY }
    : { x: layout.cx - 210, y: layout.cy + 80 }
  const anchorA1 = mapping.labels[2]
    ? { x: mapping.labels[2].anchorX, y: mapping.labels[2].anchorY }
    : { x: layout.cx - 170, y: layout.cy - 110 }

  const anchorB0 = mapping.labels[1]
    ? { x: mapping.labels[1].anchorX, y: mapping.labels[1].anchorY }
    : { x: layout.cx + 210, y: layout.cy - 90 }
  const anchorB1 = mapping.labels[3]
    ? { x: mapping.labels[3].anchorX, y: mapping.labels[3].anchorY }
    : { x: layout.cx + 180, y: layout.cy + 100 }

  const redStart = segIndex % 2 === 0 ? anchorA0 : anchorA1
  const redEnd = segIndex % 2 === 0 ? anchorA1 : anchorA0
  const redTarget = {
    x: redStart.x + (redEnd.x - redStart.x) * segT,
    y: redStart.y + (redEnd.y - redStart.y) * segT,
  }

  const yellowStart = segIndex % 2 === 0 ? anchorB0 : anchorB1
  const yellowEnd = segIndex % 2 === 0 ? anchorB1 : anchorB0
  const yellowTarget = {
    x: yellowStart.x + (yellowEnd.x - yellowStart.x) * segT,
    y: yellowStart.y + (yellowEnd.y - yellowStart.y) * segT,
  }

  const redArm = solveThreeSegmentArm(layout.redArmBase, redTarget, -1)
  const yellowArm = solveThreeSegmentArm(layout.yellowArmBase, yellowTarget, 1)

  const gridPad = 14
  const cellSize = (layout.cardSize - gridPad * 2) / mapping.cols

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 6,
        backgroundColor: PAPER_BG,
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    >
      <svg
        viewBox={`0 0 ${layout.vw} ${layout.vh}`}
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
        style={{ display: 'block' }}
      >
        <defs>
          {/* Thin #111111 scanline overlay at alpha 0.04 */}
          <pattern
            id="swarm-scanlines"
            width={4}
            height={4}
            patternUnits="userSpaceOnUse"
          >
            <line
              x1={0}
              y1={0}
              x2={4}
              y2={0}
              stroke={COLORS.ink}
              strokeOpacity={0.04}
              strokeWidth={1}
            />
          </pattern>
        </defs>

        {/* Scanline paper texture */}
        <rect x={0} y={0} width={layout.vw} height={layout.vh} fill="url(#swarm-scanlines)" />

        {/* Empty wallet variant: dashed outer ring */}
        {mapping.variant === 'empty' && (
          <circle
            cx={layout.cx}
            cy={layout.cy}
            r={235}
            fill="none"
            stroke={COLORS.ink}
            strokeWidth={3}
            strokeDasharray="10 10"
            opacity={0.45}
          />
        )}

        {/* Concentric notched rings, drawn center-out with 0.07s stagger */}
        {mapping.rings.map((ring) => {
          const delay = ring.drawOrderIndex * 0.07 + 0.15
          const p = reducedMotion ? 1 : expoOut((localT - delay) / 0.9)
          if (p <= 0.001) return null

          const rotDeg = ((ring.startAngleRad + ring.speedRadPerSec * tMotion) * 180) / Math.PI
          const [n1, n2Raw] = ring.notchAnglesDeg
          const n2 = n2Raw <= n1 ? n2Raw + 360 : n2Raw
          const gapHalf = 4 // 8 deg total gap per notch
          const seg1 = renderArcSegment(layout.cx, layout.cy, ring.radius, n1 + gapHalf, n2 - gapHalf)
          const seg2 = renderArcSegment(layout.cx, layout.cy, ring.radius, n2 + gapHalf, n1 + 360 - gapHalf)

          const span1Deg = Math.max(10, n2 - n1 - 8)
          const span2Deg = Math.max(10, 360 - (n2 - n1) - 8)
          const len1 = (ring.radius * span1Deg * Math.PI) / 180
          const len2 = (ring.radius * span2Deg * Math.PI) / 180

          return (
            <g
              key={ring.id}
              transform={`rotate(${rotDeg.toFixed(2)} ${layout.cx} ${layout.cy})`}
            >
              {ring.hasOutline && (
                <>
                  <path
                    d={seg1}
                    fill="none"
                    stroke={COLORS.ink}
                    strokeWidth={ring.thickness + 3}
                    strokeDasharray={len1}
                    strokeDashoffset={len1 * (1 - p)}
                  />
                  <path
                    d={seg2}
                    fill="none"
                    stroke={COLORS.ink}
                    strokeWidth={ring.thickness + 3}
                    strokeDasharray={len2}
                    strokeDashoffset={len2 * (1 - p)}
                  />
                </>
              )}
              <path
                d={seg1}
                fill="none"
                stroke={ring.fill}
                strokeWidth={ring.thickness}
                strokeDasharray={len1}
                strokeDashoffset={len1 * (1 - p)}
              />
              <path
                d={seg2}
                fill="none"
                stroke={ring.fill}
                strokeWidth={ring.thickness}
                strokeDasharray={len2}
                strokeDashoffset={len2 * (1 - p)}
              />
            </g>
          )
        })}

        {/* Leader labels (top 6 on 16:9/1:1, top 4 on 9:16), mono 14px */}
        {localT >= 0.7 &&
          mapping.labels.map((lbl) => (
            <g key={lbl.id} opacity={Math.min(1, (localT - 0.7) / 0.5)}>
              <polyline
                points={`${lbl.anchorX.toFixed(1)},${lbl.anchorY.toFixed(1)} ${lbl.elbowX.toFixed(1)},${lbl.elbowY.toFixed(1)} ${lbl.labelX.toFixed(1)},${lbl.labelY.toFixed(1)}`}
                fill="none"
                stroke={COLORS.ink}
                strokeWidth={1.5}
              />
              <circle cx={lbl.anchorX} cy={lbl.anchorY} r={3.5} fill={COLORS.ink} />
              <text
                x={lbl.side === 'left' ? lbl.labelX - 8 : lbl.labelX + 8}
                y={lbl.labelY + 4}
                textAnchor={lbl.side === 'left' ? 'end' : 'start'}
                fill={COLORS.ink}
                fontFamily="var(--font-mono)"
                fontSize={14}
                fontWeight={600}
              >
                {`${lbl.symbol} ${lbl.shareLabel}`}
              </text>
            </g>
          ))}

        {/* Two mechanical 3-segment IK arms + 2-finger grippers */}
        {[
          { pose: redArm, color: COLORS.red },
          { pose: yellowArm, color: COLORS.yellow },
        ].map(({ pose, color }, idx) => {
          const deg = (pose.gripperAngleRad * 180) / Math.PI
          return (
            <g key={idx}>
              <line
                x1={pose.base.x}
                y1={pose.base.y}
                x2={pose.elbow.x}
                y2={pose.elbow.y}
                stroke={color}
                strokeWidth={22}
                strokeLinecap="round"
              />
              <line
                x1={pose.elbow.x}
                y1={pose.elbow.y}
                x2={pose.wrist.x}
                y2={pose.wrist.y}
                stroke={color}
                strokeWidth={22}
                strokeLinecap="round"
              />
              <line
                x1={pose.wrist.x}
                y1={pose.wrist.y}
                x2={pose.tip.x}
                y2={pose.tip.y}
                stroke={color}
                strokeWidth={22}
                strokeLinecap="round"
              />
              <circle cx={pose.base.x} cy={pose.base.y} r={14} fill={COLORS.ink} />
              <circle cx={pose.elbow.x} cy={pose.elbow.y} r={14} fill={COLORS.ink} />
              <circle cx={pose.wrist.x} cy={pose.wrist.y} r={14} fill={COLORS.ink} />
              {/* 2-finger gripper */}
              <g transform={`translate(${pose.tip.x.toFixed(1)}, ${pose.tip.y.toFixed(1)}) rotate(${deg.toFixed(1)})`}>
                <path
                  d="M 0 -10 L 18 -14 L 26 -6 M 0 10 L 18 14 L 26 6"
                  fill="none"
                  stroke={COLORS.ink}
                  strokeWidth={6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            </g>
          )
        })}

        {/* Centre Wallet Signature Card (220x220 white #FFFFFF, 2px #111111 border, radius 10) */}
        {cardEnterP > 0.01 && (
          <g
            transform={`translate(${layout.cx}, ${layout.cy + exitCardLiftY}) scale(${(cardScaleX * exitCardScale).toFixed(4)}, ${exitCardScale.toFixed(4)})`}
          >
            <rect
              x={-layout.cardSize * 0.5}
              y={-layout.cardSize * 0.5}
              width={layout.cardSize}
              height={layout.cardSize}
              rx={10}
              fill={COLORS.paper}
              stroke={COLORS.ink}
              strokeWidth={2}
            />
            <g transform={`translate(${-layout.cardSize * 0.5 + gridPad}, ${-layout.cardSize * 0.5 + gridPad})`}>
              {mapping.patternCells.map((cell, idx) => {
                const row = Math.floor(idx / mapping.cols)
                const col = idx % mapping.cols
                return renderSignatureGlyph(cell, col, row, cellSize, mapping.palette)
              })}
            </g>
            <rect
              x={-110}
              y={layout.cardSize * 0.5 + 16}
              width={220}
              height={20}
              rx={4}
              fill={PAPER_BG}
              opacity={0.95}
            />
            <text
              x={0}
              y={layout.cardSize * 0.5 + 30}
              textAnchor="middle"
              fill={COLORS.ink}
              fontFamily="var(--font-mono)"
              fontSize={12}
              fontWeight={600}
            >
              {mapping.cardCaption}
            </text>
            {mapping.singleRingCaption && (
              <text
                x={0}
                y={layout.cardSize * 0.5 + 46}
                textAnchor="middle"
                fill={COLORS.ink}
                fontFamily="var(--font-sans)"
                fontSize={16}
                fontWeight={600}
              >
                {mapping.singleRingCaption}
              </text>
            )}
          </g>
        )}

        {/* Transition crossfade to dark #0A0A0A stage for Scene 8 #signature */}
        {fadeDarkAlpha > 0 && (
          <rect
            x={0}
            y={0}
            width={layout.vw}
            height={layout.vh}
            fill={COLORS.stageBlack}
            opacity={fadeDarkAlpha}
          />
        )}
      </svg>
    </div>
  )
}
