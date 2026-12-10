import type { RegimeId } from '@/src/lib/forensics/types'
import { REGIME_META } from '@/src/lib/forensics/scoring'

const TONE_CLASSES: Record<'emerald' | 'cobalt' | 'ochre' | 'vermilion', string> = {
  emerald: 'bg-[var(--emerald-bg)] text-[var(--emerald)] border-[var(--emerald)]/30',
  cobalt: 'bg-[var(--cobalt-bg)] text-[var(--cobalt)] border-[var(--cobalt)]/30',
  ochre: 'bg-[var(--ochre-bg)] text-[var(--ochre)] border-[var(--ochre)]/30',
  vermilion: 'bg-[var(--vermilion-bg)] text-[var(--vermilion)] border-[var(--vermilion)]/30',
}

export function RegimeBadge({
  regime,
  short = false,
}: {
  regime: RegimeId
  short?: boolean
}) {
  const meta = REGIME_META[regime]
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase ${TONE_CLASSES[meta.tone]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {short ? meta.shortLabel : meta.label}
    </span>
  )
}
