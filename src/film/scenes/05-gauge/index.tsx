'use client'

import { useEffect, useMemo } from 'react'
import { COLORS } from '@/src/config/constants'
import type { StoryJSON } from '@/src/story/types'
import { useFilmStore } from '../../store'
import { clamp01 } from '../../utils/color'
import { mapGaugeData } from './mapping'

function easeBackOut(t: number, overshoot = 1.6): number {
  const c1 = overshoot
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

function easePower3Out(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

function easeExpoIn(t: number): number {
  return t === 0 ? 0 : Math.pow(2, 10 * t - 10)
}

/**
 * Generates an SVG arc path centered at (cx, cy), starting from left (-180deg = Math.PI)
 * sweeping clockwise across the top semicircle by `sweepDeg` (0..180).
 */
function describeArc(cx: number, cy: number, r: number, sweepDeg: number): string {
  const clamped = Math.max(0.01, Math.min(179.99, sweepDeg))
  const startAngle = Math.PI
  const endAngle = Math.PI + (clamped * Math.PI) / 180
  const x0 = cx + r * Math.cos(startAngle)
  const y0 = cy + r * Math.sin(startAngle)
  const x1 = cx + r * Math.cos(endAngle)
  const y1 = cy + r * Math.sin(endAngle)
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
}

/**
 * Generates a filled fan wedge path from center pivot (cx, cy) across `sweepDeg`.
 */
function describeFanWedge(cx: number, cy: number, r: number, sweepDeg: number): string {
  if (sweepDeg <= 0.1) return ''
  const clamped = Math.max(0.5, Math.min(179.99, sweepDeg))
  const startAngle = Math.PI
  const endAngle = Math.PI + (clamped * Math.PI) / 180
  const x0 = cx + r * Math.cos(startAngle)
  const y0 = cy + r * Math.sin(startAngle)
  const x1 = cx + r * Math.cos(endAngle)
  const y1 = cy + r * Math.sin(endAngle)
  return `M ${cx} ${cy} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`
}

function miniGearPath(cx: number, cy: number, r: number, teeth: number): string {
  const rRoot = r * 0.86
  const step = (Math.PI * 2) / teeth
  const pts: string[] = []
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step
    const a1 = a0 + step * 0.2
    const a2 = a0 + step * 0.45
    const a3 = a0 + step * 0.7
    pts.push(
      `${i === 0 ? 'M' : 'L'} ${(cx + rRoot * Math.cos(a0)).toFixed(1)} ${(cy + rRoot * Math.sin(a0)).toFixed(1)}`,
      `L ${(cx + r * Math.cos(a1)).toFixed(1)} ${(cy + r * Math.sin(a1)).toFixed(1)}`,
      `L ${(cx + r * Math.cos(a2)).toFixed(1)} ${(cy + r * Math.sin(a2)).toFixed(1)}`,
      `L ${(cx + rRoot * Math.cos(a3)).toFixed(1)} ${(cy + rRoot * Math.sin(a3)).toFixed(1)}`,
    )
  }
  return `${pts.join(' ')} Z`
}

export function GaugeScene2D({ story }: { story: StoryJSON }) {
  const sceneId = useFilmStore(s => s.sceneId)
  const localTime = useFilmStore(s => s.sceneLocalTime)
  const masterTime = useFilmStore(s => s.masterTime)
  const aspect = useFilmStore(s => s.aspect)
  const reducedMotion = useFilmStore(s => s.reducedMotion)
  const setSelectionBox = useFilmStore(s => s.setSelectionBox)
  const setDebugMapping = useFilmStore(s => s.setDebugMapping)

  const mapped = useMemo(() => mapGaugeData(story), [story])

  useEffect(() => {
    setDebugMapping(mapped.debugText)
  }, [mapped.debugText, setDebugMapping])

  // Hand-authored viewBox coordinates per aspect (§10.5 & §13.3)
  const layout = useMemo(() => {
    if (aspect === '1:1') {
      return {
        vbW: 1080,
        vbH: 1080,
        pivotX: 540,
        pivotY: 660,
        radius: 280,
        headX: 70,
        headY: 110,
        headFs: 56,
        legendX: 250,
        legendY: 790,
        monitorX: 790,
        monitorY: 880,
        showMonitor: true,
        zoomOrigin: '73% 81%',
      }
    }
    if (aspect === '9:16') {
      return {
        vbW: 1080,
        vbH: 1920,
        pivotX: 540,
        pivotY: 1020,
        radius: 260,
        headX: 72,
        headY: 350,
        headFs: 46,
        legendX: 210,
        legendY: 1210,
        monitorX: 820,
        monitorY: 1580,
        showMonitor: false, // monitor hidden on 9:16 per §13.3
        zoomOrigin: '50% 60%',
      }
    }
    return {
      vbW: 1920,
      vbH: 1080,
      pivotX: 760,
      pivotY: 760,
      radius: 300,
      headX: 110,
      headY: 96,
      headFs: 68,
      legendX: 430,
      legendY: 890,
      monitorX: 1640,
      monitorY: 840,
      showMonitor: true,
      zoomOrigin: '85.4% 77.7%',
    }
  }, [aspect])

  // SelectionBox progression: headline (2.0s) -> second line (5.0s) -> monitor (8.2s)
  useEffect(() => {
    if (sceneId !== 'gauge') return
    if (localTime < 2.0 || localTime >= 9.0) {
      setSelectionBox(null)
      return
    }
    if (localTime < 5.0) {
      setSelectionBox(
        aspect === '9:16'
          ? { x: 6, y: 18.0, w: 86, h: 9.0, label: 'Headline', visible: true }
          : aspect === '1:1'
            ? { x: 6, y: 9.5, w: 72, h: 15.0, label: 'Headline', visible: true }
            : { x: 5.2, y: 8.0, w: 58, h: 16.0, label: 'Headline', visible: true },
      )
    } else if (localTime < 8.0 || !layout.showMonitor) {
      setSelectionBox(
        aspect === '9:16'
          ? { x: 6, y: 22.1, w: 82, h: 3.8, label: 'Value share', visible: true }
          : aspect === '1:1'
            ? { x: 6, y: 18.2, w: 68, h: 6.2, label: 'Value share', visible: true }
            : { x: 5.2, y: 19.0, w: 54, h: 6.8, label: 'Value share', visible: true },
      )
    } else {
      setSelectionBox(
        aspect === '1:1'
          ? { x: 61, y: 73, w: 24, h: 17, label: 'Monitor', visible: true }
          : { x: 78.5, y: 69.5, w: 14.5, h: 18, label: 'Monitor', visible: true },
      )
    }
  }, [sceneId, localTime, aspect, layout.showMonitor, setSelectionBox])

  // Keyframe progress values
  const shapeEnter = (idx: number) =>
    reducedMotion ? 1 : easeBackOut(clamp01((localTime - 0.6 - idx * 0.08) / 0.55), 1.6)
  const arcAP = reducedMotion ? 1 : easePower3Out(clamp01((localTime - 1.2) / 1.6))
  const arcBP = reducedMotion ? 1 : easePower3Out(clamp01((localTime - 2.4) / 1.2))
  const wipeP = reducedMotion ? 1 : clamp01((localTime - 3.4) / 0.4)

  const zoomOutP =
    localTime >= 9.0 && !reducedMotion ? easeExpoIn(clamp01((localTime - 9.0) / 1.0)) : 0
  const svgScale = 1 + 6 * zoomOutP

  const curCountPct = mapped.countPctRaw * arcAP
  const sweepA = (curCountPct / 100) * 180
  const rawSweepB = (mapped.valuePctRaw / 100) * 180
  const targetSweepB =
    mapped.valuePctRaw > 0 ? Math.max(1.5, rawSweepB) : mapped.variant === 'empty' ? 0 : 0
  const sweepB = targetSweepB * arcBP

  // 10% tick marks
  const ticks = useMemo(() => {
    const out: Array<{ x0: number; y0: number; x1: number; y1: number }> = []
    for (let p = 0; p <= 10; p++) {
      const ang = Math.PI + (p / 10) * Math.PI
      const rIn = layout.radius + 16
      const rOut = layout.radius + 32
      out.push({
        x0: layout.pivotX + rIn * Math.cos(ang),
        y0: layout.pivotY + rIn * Math.sin(ang),
        x1: layout.pivotX + rOut * Math.cos(ang),
        y1: layout.pivotY + rOut * Math.sin(ang),
      })
    }
    return out
  }, [layout.pivotX, layout.pivotY, layout.radius])

  // Fan spoke lines every 10deg inside Arc A for rich editorial depth
  const fanSpokes = useMemo(() => {
    const spokes: Array<{ x2: number; y2: number }> = []
    for (let deg = 10; deg < sweepA; deg += 10) {
      const ang = Math.PI + (deg * Math.PI) / 180
      spokes.push({
        x2: layout.pivotX + (layout.radius - 32) * Math.cos(ang),
        y2: layout.pivotY + (layout.radius - 32) * Math.sin(ang),
      })
    }
    return spokes
  }, [layout.pivotX, layout.pivotY, layout.radius, sweepA])

  const miniRotA = ((masterTime * mapped.omegaA * 180) / Math.PI) % 360
  const miniRotB = ((-masterTime * mapped.omegaA * 1.5 * 180) / Math.PI) % 360

  return (
    <div
      data-testid="scene-gauge-2d"
      className="absolute inset-0 overflow-hidden"
      style={{ backgroundColor: COLORS.salmon }}
    >
      <svg
        viewBox={`0 0 ${layout.vbW} ${layout.vbH}`}
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full"
        style={{
          transformOrigin: layout.zoomOrigin,
          transform: `scale(${svgScale})`,
          willChange: 'transform',
        }}
      >
        <rect width={layout.vbW} height={layout.vbH} fill={COLORS.salmon} />

        {/* Decorative Bauhaus flat shapes (§10.5) */}
        <g aria-hidden="true">
          {/* Yellow circle top-right */}
          <g
            transform={`translate(${layout.vbW - 180}, 190) rotate(${mapped.shapeSeeds[0] * 0.4}) scale(${shapeEnter(0)})`}
          >
            <circle cx="0" cy="0" r="140" fill={COLORS.yellow} />
          </g>

          {/* Blue quarter circle bottom-left */}
          <g transform={`translate(0, ${layout.vbH}) scale(${shapeEnter(1)})`}>
            <path d="M 0 0 L 260 0 A 260 260 0 0 0 0 -260 Z" fill={COLORS.primaryBlue} />
          </g>

          {/* Red triangle mid-right */}
          <g
            transform={`translate(${layout.vbW - 210}, ${layout.vbH * 0.48}) rotate(${mapped.shapeSeeds[1]}) scale(${shapeEnter(2)})`}
          >
            <polygon points="-80,70 0,-80 80,70" fill={COLORS.red} />
          </g>

          {/* 3 White strips */}
          <g
            transform={`translate(${layout.vbW * 0.62}, ${layout.vbH * 0.24}) rotate(${mapped.shapeSeeds[2] * 0.5}) scale(${shapeEnter(3)})`}
          >
            <rect x="0" y="0" width="120" height="24" rx="4" fill={COLORS.paper} opacity="0.92" />
            <rect x="24" y="42" width="120" height="24" rx="4" fill={COLORS.paper} opacity="0.72" />
            <rect x="-14" y="84" width="120" height="24" rx="4" fill={COLORS.paper} opacity="0.52" />
          </g>

          {/* 6x4 Dot grid */}
          <g
            transform={`translate(${layout.vbW - 440}, 110) scale(${shapeEnter(4)})`}
            opacity="0.25"
          >
            {Array.from({ length: 24 }, (_, idx) => (
              <circle
                key={idx}
                cx={(idx % 6) * 26}
                cy={Math.floor(idx / 6) * 26}
                r="4"
                fill={COLORS.ink}
              />
            ))}
          </g>
        </g>

        {/* Left Headline with #FFFFFF highlight block wipe */}
        <g transform={`translate(${layout.headX}, ${layout.headY})`}>
          {mapped.variant === 'empty' ? (
            <text
              x="0"
              y="62"
              fill={COLORS.ink}
              fontSize={layout.headFs}
              fontWeight={800}
              letterSpacing="-0.02em"
            >
              No long tail. A tidy wallet.
            </text>
          ) : (
            <>
              <rect
                x="-8"
                y="6"
                width={Math.round(layout.headFs * 2.75 * wipeP)}
                height={layout.headFs * 1.18}
                rx="6"
                fill={COLORS.paper}
              />
              <text
                x="0"
                y={layout.headFs * 0.92}
                fill={COLORS.ink}
                fontSize={layout.headFs}
                fontWeight={800}
                letterSpacing="-0.02em"
              >
                {mapped.countPctDisplay} of your tokens.
              </text>

              <rect
                x="-8"
                y={layout.headFs * 1.65}
                width={Math.round(layout.headFs * 3.4 * wipeP)}
                height={layout.headFs * 1.18}
                rx="6"
                fill={COLORS.paper}
              />
              <text
                x="0"
                y={layout.headFs * 2.52}
                fill={COLORS.ink}
                fontSize={layout.headFs}
                fontWeight={800}
                letterSpacing="-0.02em"
              >
                {mapped.valuePctDisplay} of your money.
              </text>
            </>
          )}
        </g>

        {/* Slim vertical left indicator (references Cy2d8Vn63CnzCtonA1LSah step_125!) */}
        {mapped.variant === 'normal' && (
          <g transform={`translate(${Math.max(96, layout.pivotX - layout.radius - 230)}, ${layout.pivotY - 220})`}>
            <rect x="0" y="0" width="16" height="200" rx="8" fill={COLORS.paper} opacity="0.45" />
            <rect
              x="0"
              y={200 - Math.max(8, (mapped.valuePctRaw / 100) * 200 * arcBP)}
              width="16"
              height={Math.max(8, (mapped.valuePctRaw / 100) * 200 * arcBP)}
              rx="8"
              fill={COLORS.down}
            />
            <circle cx="8" cy="222" r="14" fill={COLORS.paper} />
            <text x="34" y="28" fill={COLORS.ink} fontSize="22" fontWeight={700}>
              {mapped.valuePctDisplay}
            </text>
            <text x="34" y="54" fill={COLORS.ink} fontSize="15" fontWeight={500} opacity="0.82">
              {mapped.firstActivityLabel}
            </text>
          </g>
        )}

        {/* Fan Gauge */}
        <g>
          {/* Decorative dashed outer rim */}
          <path
            d={describeArc(layout.pivotX, layout.pivotY, layout.radius + 42, 180)}
            fill="none"
            stroke={COLORS.ink}
            strokeWidth="3"
            strokeDasharray="10 10"
            opacity="0.35"
          />

          {/* Semicircle track */}
          <path
            d={describeArc(layout.pivotX, layout.pivotY, layout.radius, 180)}
            fill="none"
            stroke={COLORS.paper}
            strokeOpacity="0.4"
            strokeWidth="64"
            strokeLinecap="butt"
          />

          {/* Wedge fill behind Arc A */}
          {sweepA > 0.5 && (
            <path
              d={describeFanWedge(layout.pivotX, layout.pivotY, layout.radius - 32, sweepA)}
              fill={COLORS.primaryBlue}
              opacity="0.92"
            />
          )}
          {fanSpokes.map((s, idx) => (
            <line
              key={idx}
              x1={layout.pivotX}
              y1={layout.pivotY}
              x2={s.x2}
              y2={s.y2}
              stroke="#FFFFFF"
              strokeOpacity="0.16"
              strokeWidth="2"
            />
          ))}

          {/* Arc A (#2B66FA stroke 64) */}
          {sweepA > 0.5 && (
            <path
              d={describeArc(layout.pivotX, layout.pivotY, layout.radius, sweepA)}
              fill="none"
              stroke={COLORS.primaryBlue}
              strokeWidth="64"
            />
          )}

          {/* Arc B (#FFC93C stroke 24, r = radius - 64) */}
          {sweepB > 0.2 && (
            <path
              d={describeArc(layout.pivotX, layout.pivotY, layout.radius - 64, sweepB)}
              fill="none"
              stroke={COLORS.yellow}
              strokeWidth="24"
            />
          )}

          {/* 10% ticks */}
          {ticks.map((tk, idx) => (
            <line
              key={idx}
              x1={tk.x0}
              y1={tk.y0}
              x2={tk.x1}
              y2={tk.y1}
              stroke={COLORS.ink}
              strokeWidth="2.5"
            />
          ))}

          {/* Bold synced countPct readout centered inside fan */}
          <text
            x={layout.pivotX}
            y={layout.pivotY - layout.radius * 0.42}
            textAnchor="middle"
            fill={COLORS.paper}
            fontSize={aspect === '9:16' ? '74' : '88'}
            fontWeight={800}
            className="tabular-nums"
          >
            {`${Math.round(curCountPct)}%`}
          </text>

          {/* Pivot circle (match cut from Snell window) */}
          <circle cx={layout.pivotX} cy={layout.pivotY} r="46" fill={COLORS.ink} />
          <circle cx={layout.pivotX} cy={layout.pivotY} r="20" fill={COLORS.red} />

          {/* End date labels */}
          <text
            x={layout.pivotX - layout.radius - 10}
            y={layout.pivotY + 42}
            fill={COLORS.ink}
            fontSize="16"
            fontWeight={600}
            fontFamily="var(--font-mono)"
            textAnchor="middle"
          >
            {mapped.firstActivityLabel}
          </text>
          <text
            x={layout.pivotX + layout.radius + 10}
            y={layout.pivotY + 42}
            fill={COLORS.ink}
            fontSize="16"
            fontWeight={600}
            fontFamily="var(--font-mono)"
            textAnchor="middle"
          >
            {mapped.todayLabel}
          </text>
        </g>

        {/* 2-swatch Legend */}
        <g transform={`translate(${layout.legendX}, ${layout.legendY})`}>
          <rect x="0" y="0" width="18" height="18" rx="4" fill={COLORS.primaryBlue} />
          <text x="28" y="15" fill={COLORS.ink} fontSize="18" fontWeight={600}>
            share of tokens (count)
          </text>
          <rect x="290" y="0" width="18" height="18" rx="4" fill={COLORS.yellow} />
          <text x="318" y="15" fill={COLORS.ink} fontSize="18" fontWeight={600}>
            share of value (USD)
          </text>
        </g>

        {/* Bottom-right Small Monitor Teaser with fanned deck (hidden on 9:16 per §13.3) */}
        {layout.showMonitor && (
          <g transform={`translate(${layout.monitorX - 110}, ${layout.monitorY - 75})`}>
            {/* Fanned colourful cards behind monitor */}
            <rect x="26" y="-22" width="170" height="110" rx="8" fill={COLORS.red} transform="rotate(-14 110 75)" />
            <rect x="28" y="-20" width="170" height="110" rx="8" fill={COLORS.yellow} transform="rotate(-7 110 75)" />
            <rect x="30" y="-18" width="170" height="110" rx="8" fill={COLORS.primaryBlue} transform="rotate(6 110 75)" />

            {/* Bezel 220x150 */}
            <rect x="0" y="0" width="220" height="150" rx="14" fill={COLORS.ink} />
            <rect x="12" y="12" width="196" height="126" rx="8" fill={COLORS.mint} />

            {/* Two live meshing mini gears */}
            <g transform={`rotate(${miniRotA} 76 78)`}>
              <path d={miniGearPath(76, 78, 36, 12)} fill={COLORS.ink} />
              <circle cx="76" cy="78" r="10" fill={COLORS.red} />
            </g>
            <g transform={`rotate(${miniRotB} 142 78)`}>
              <path d={miniGearPath(142, 78, 28, 10)} fill={COLORS.red} />
              <circle cx="142" cy="78" r="8" fill={COLORS.yellow} />
            </g>
          </g>
        )}
      </svg>
    </div>
  )
}
