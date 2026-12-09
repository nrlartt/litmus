import { formatDate } from '@/src/story/format'
import type { StoryJSON } from '@/src/story/types'

export interface ReportMapping {
  addressShort: string
  generatedDate: string
  staleNote: string | null
  counterValue: number
  counterCaption: string
}

export function mapReportData(story: StoryJSON): ReportMapping {
  const ageMin = Math.max(1, Math.round((story.generatedAt - story.dataAsOf) / 60))
  return {
    addressShort: story.addressShort,
    generatedDate: formatDate(story.generatedAt),
    staleNote: story.meta.stale ? `Data from ${ageMin} min ago` : null,
    counterValue: story.counters.report.value ?? 0,
    counterCaption: story.counters.report.caption,
  }
}
