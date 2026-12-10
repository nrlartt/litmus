export function ScoreGauge({
  score,
  label = 'Integrity Index',
  size = 156,
  surface = 'auto',
  toneOverride,
}: {
  score: number
  label?: string
  size?: number
  surface?: 'auto' | 'dark' | 'light'
  toneOverride?: 'emerald' | 'cobalt' | 'amber' | 'vermilion'
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)))
  const tone =
    toneOverride ??
    (clamped >= 67 ? 'emerald' : clamped >= 46 ? 'amber' : 'vermilion')

  const strokeColor =
    surface === 'auto'
      ? tone === 'emerald'
        ? 'var(--emerald)'
        : tone === 'cobalt'
          ? 'var(--cobalt)'
          : tone === 'amber'
            ? 'var(--ochre)'
            : 'var(--vermilion)'
      : tone === 'emerald'
        ? surface === 'dark'
          ? '#34D399'
          : '#0E7650'
        : tone === 'cobalt'
          ? surface === 'dark'
            ? '#60A5FA'
            : '#1E4D8C'
          : tone === 'amber'
            ? surface === 'dark'
              ? '#FBBF24'
              : '#B5680A'
            : surface === 'dark'
              ? '#F87171'
              : '#C12E26'

  const trackColor =
    surface === 'auto' ? 'var(--panel-track)' : surface === 'dark' ? '#2A2F2C' : '#E2DDD2'
  const textColor =
    surface === 'auto' ? 'var(--text-primary)' : surface === 'dark' ? '#F5F3EE' : '#111210'
  const mutedColor =
    surface === 'auto' ? 'var(--text-secondary)' : surface === 'dark' ? '#9C988E' : '#5C5952'

  const r = 42
  const cx = 60
  const cy = 58
  // 240 degree sweep from 150deg to 390deg
  const startAngle = (150 * Math.PI) / 180
  const totalSweep = (240 * Math.PI) / 180
  const activeSweep = (clamped / 100) * totalSweep

  function arcPath(sweep: number): string {
    const endAngle = startAngle + sweep
    const x1 = cx + r * Math.cos(startAngle)
    const y1 = cy + r * Math.sin(startAngle)
    const x2 = cx + r * Math.cos(endAngle)
    const y2 = cy + r * Math.sin(endAngle)
    const largeArc = sweep > Math.PI ? 1 : 0
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
  }

  return (
    <div className="inline-flex flex-col items-center">
      <svg
        width={size}
        height={Math.round(size * 0.78)}
        viewBox="0 0 120 94"
        aria-label={`${label}: ${clamped} out of 100`}
      >
        <path
          d={arcPath(totalSweep)}
          fill="none"
          stroke={trackColor}
          strokeWidth={8.5}
          strokeLinecap="round"
        />
        {clamped > 0 && (
          <path
            d={arcPath(activeSweep)}
            fill="none"
            stroke={strokeColor}
            strokeWidth={8.5}
            strokeLinecap="round"
          />
        )}
        <text
          x={cx}
          y={57}
          textAnchor="middle"
          fill={textColor}
          style={{ fontFamily: 'var(--font-mono)', fontSize: '28px', fontWeight: 800 }}
        >
          {clamped}
        </text>
        <text
          x={cx}
          y={73}
          textAnchor="middle"
          fill={mutedColor}
          style={{ fontFamily: 'var(--font-mono)', fontSize: '8px', letterSpacing: '0.1em' }}
        >
          / 100
        </text>
      </svg>
      <span
        className="font-mono-tabular -mt-1 text-[10px] font-semibold uppercase tracking-widest"
        style={{ color: mutedColor }}
      >
        {label}
      </span>
    </div>
  )
}
