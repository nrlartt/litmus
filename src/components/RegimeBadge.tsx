import type { RegimeId } from '@/src/lib/forensics/types'
import { REGIME_META } from '@/src/lib/forensics/scoring'

const TONE_CLASSES: Record<'emerald' | 'cobalt' | 'ochre' | 'vermilion', string> = {
  emerald: 'bg-[#E4F3EC] text-[#0E7650] border-[#0E7650]/30',
  cobalt: 'bg-[#E8EFF8] text-[#1E4D8C] border-[#1E4D8C]/30',
  ochre: 'bg-[#FAF0DF] text-[#B5680A] border-[#B5680A]/30',
  vermilion: 'bg-[#FCEAE8] text-[#C12E26] border-[#C12E26]/30',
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
