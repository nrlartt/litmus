import type { StoryJSON } from '@/src/story/types'

export interface DeepMapping {
  variant: 'normal' | 'empty'
  longTailPctDisplay: string
  under1kCount: number
  oldestSymbol: string | null
  oldestLastTrade: string | null
  debugText: string
}

export function mapDeepData(story: StoryJSON): DeepMapping {
  const isEmpty = story.longTail.count === 0
  return {
    variant: isEmpty ? 'empty' : 'normal',
    longTailPctDisplay: story.longTail.countPct.display,
    under1kCount: story.longTail.under1kLiquidityCount,
    oldestSymbol: story.longTail.oldestForgotten?.symbol ?? null,
    oldestLastTrade: story.longTail.oldestForgotten?.lastTradeDisplay ?? null,
    debugText: `deep longTail=${story.longTail.countPct.display} (${story.longTail.count} tok) | <$1k=${story.longTail.under1kLiquidityCount}`,
  }
}
