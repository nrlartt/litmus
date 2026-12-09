import { formatDate } from '@/src/story/format'
import type { StoryJSON } from '@/src/story/types'

export interface SignatureMapping {
  addressShort: string
  verdictLine: string
  dateDisplay: string
  pattern: StoryJSON['signaturePattern']
  counterValue: number
  counterCaption: string
}

export function mapSignatureData(story: StoryJSON): SignatureMapping {
  return {
    addressShort: story.addressShort,
    verdictLine: story.verdict.line,
    dateDisplay: formatDate(story.generatedAt),
    pattern: story.signaturePattern,
    counterValue: story.counters.signature.value ?? story.totals.tokenCount,
    counterCaption: story.counters.signature.caption,
  }
}
