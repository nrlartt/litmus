import { createPrng } from './seed'
import type { StoryJSON, TokenCard } from './types'

interface RuleMatch {
  id: string
  short: string
  templates: string[]
}

const MAX_VERDICT_LEN = 64

function interpolate(
  tpl: string,
  vars: Record<string, string>,
): string {
  return tpl.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) => vars[k] ?? '')
}

export function generateVerdict(
  story: Omit<StoryJSON, 'verdict' | 'hash'>,
  allCards: TokenCard[],
  nowSec: number,
): StoryJSON['verdict'] {
  const totalUsd = story.totals.totalUsd.raw ?? 0
  const stableSum = allCards.filter(c => c.isStable).reduce((a, c) => a + (c.valueUsd.raw ?? 0), 0)
  const solSum = allCards.filter(c => c.isNative).reduce((a, c) => a + (c.valueUsd.raw ?? 0), 0)
  const stablePct = totalUsd > 0 ? (stableSum / totalUsd) * 100 : 0
  const solPct = totalUsd > 0 ? (solSum / totalUsd) * 100 : 0
  const topNonStable = allCards.find(c => !c.isStable)?.symbol ?? 'token'

  const lastActivitySec = story.activity.lastActivityAt
  const monthsIdle =
    lastActivitySec !== null ? Math.max(1, Math.round((nowSec - lastActivitySec) / (30 * 86400))) : 0
  const lastActivityDisplay =
    lastActivitySec !== null
      ? new Date(lastActivitySec * 1000).toLocaleDateString('en-US', {
          month: 'short',
          year: 'numeric',
          timeZone: 'UTC',
        })
      : 'ages ago'

  const anchorSym = story.anchor?.symbol ?? 'SOL'
  const vars: Record<string, string> = {
    monthsIdle: String(monthsIdle),
    lastActivityDisplay,
    tokenCount: String(story.totals.tokenCount),
    topNonStable,
    anchorSym,
    longTailCount: String(story.longTail.count),
    valuePctDisplay: story.longTail.valuePctDisplay,
    valuePct: story.longTail.valuePct.display,
    top1Pct: story.concentration.top1Pct.display,
    txPerDay: story.activity.txPerDay.display,
    busiestHourUtc:
      story.activity.busiestHourUtc !== null
        ? String(story.activity.busiestHourUtc).padStart(2, '0')
        : '00',
    distinctSwapped30d: story.activity.distinctSwapped30d.display,
    abyssCount: String(story.tierCounts.abyss),
    change30dPct: story.totals.change30dPct.display,
    walletAgeDays: story.activity.walletAgeDays.display,
    realizedUsd: story.pnl?.realizedUsd.display ?? '$0',
  }

  const matches: RuleMatch[] = []
  const tokenCount = story.totals.tokenCount
  const tx30d = story.activity.tx30d.raw
  const ltCountPct = story.longTail.countPct.raw ?? 0
  const ltValPct = story.longTail.valuePct.raw ?? 0
  const anchorIsStableOrSol = Boolean(story.anchor && (story.anchor.isStable || story.anchor.isNative))

  // R01 empty
  if (tokenCount === 0 && (tx30d === null || tx30d === 0)) {
    matches.push({
      id: 'R01',
      short: 'pure potential',
      templates: [
        'A blank canvas. Nothing to report. Yet.',
        'Zero tokens. Zero drama. Pure potential.',
      ],
    })
  }
  // R02 ghost
  if (tokenCount > 0 && lastActivitySec !== null && nowSec - lastActivitySec > 180 * 86400) {
    matches.push({
      id: 'R02',
      short: 'quiet museum',
      templates: [
        "Hasn't moved in {monthsIdle} months. A museum, not a wallet.",
        'Last seen {lastActivityDisplay}. The tokens are still waiting.',
      ],
    })
  }
  // R03 whale
  if (totalUsd >= 1_000_000) {
    matches.push({
      id: 'R03',
      short: 'heavyweight',
      templates: [
        'Seven figures, {tokenCount} tokens, zero chill.',
        'Big tower. Bigger shadow.',
      ],
    })
  }
  // R04 stable_bunker
  if (stablePct >= 70) {
    matches.push({
      id: 'R04',
      short: 'dollar bunker',
      templates: [
        'Mostly dollars. This wallet sleeps well.',
        'A stablecoin bunker with a {topNonStable} window.',
      ],
    })
  }
  // R05 sol_maxi
  if (solPct >= 80) {
    matches.push({
      id: 'R05',
      short: 'SOL purist',
      templates: [
        'Mostly SOL, and proud of it.',
        'One coin, one sail: SOL.',
      ],
    })
  }
  // R06 archaeologist
  if (ltCountPct >= 50 && ltValPct < 5 && tokenCount > 0) {
    matches.push({
      id: 'R06',
      short: 'meme archaeologist',
      templates: [
        'Mostly {anchorSym}, secretly a meme archaeologist.',
        '{longTailCount} forgotten tokens, {valuePctDisplay} of the money.',
      ],
    })
  }
  // R07 deep_diver
  if (ltValPct >= 40) {
    matches.push({
      id: 'R07',
      short: 'deep diver',
      templates: [
        'Lives below the surface. {valuePct} in the long tail.',
        'Allergic to blue chips.',
      ],
    })
  }
  // R08 all_in
  if (story.concentration.label === 'all-in' && story.anchor && !anchorIsStableOrSol) {
    matches.push({
      id: 'R08',
      short: 'true believer',
      templates: [
        'All in on {anchorSym}. No lifeboat.',
        '{top1Pct} in one token. Brave or busy?',
      ],
    })
  }
  // R09 scattered
  if (story.concentration.label === 'scattered' && tokenCount >= 25) {
    matches.push({
      id: 'R09',
      short: 'collector',
      templates: [
        '{tokenCount} tokens, no favourites.',
        'A little bit of everything, a lot of nothing.',
      ],
    })
  }
  // R10 speed_trader
  if ((story.activity.txPerDay.raw ?? 0) >= 50) {
    matches.push({
      id: 'R10',
      short: 'nonstop engine',
      templates: [
        '{txPerDay} transactions a day. Do you sleep?',
        'The gears never stop.',
      ],
    })
  }
  // R11 night_owl
  if (
    story.activity.busiestHourUtc !== null &&
    story.activity.busiestHourUtc >= 0 &&
    story.activity.busiestHourUtc <= 4 &&
    (tx30d ?? 0) >= 30
  ) {
    matches.push({
      id: 'R11',
      short: 'night shift',
      templates: ['Busiest at {busiestHourUtc}:00 UTC. A night shift wallet.'],
    })
  }
  // R12 swap_collector
  if ((story.activity.distinctSwapped30d.raw ?? 0) >= 20) {
    matches.push({
      id: 'R12',
      short: 'swap collector',
      templates: ["Swapped {distinctSwapped30d} tokens this month. Collector's itch."],
    })
  }
  // R13 diamond
  if (
    tx30d !== null &&
    tx30d <= 2 &&
    story.activity.walletAgeDays.raw !== null &&
    story.activity.walletAgeDays.raw >= 365
  ) {
    matches.push({
      id: 'R13',
      short: 'quiet hands',
      templates: [
        'Old wallet, quiet hands.',
        'Bought, held, forgot the password? Respect.',
      ],
    })
  }
  // R14 graveyard
  if (story.tierCounts.abyss >= 10) {
    matches.push({
      id: 'R14',
      short: 'calm sea, deep floor',
      templates: ['A {abyssCount}-token graveyard under a calm sea.'],
    })
  }
  // R15 healthy_tail
  if ((story.longTail.medianGtScore.raw ?? 0) >= 65 && story.longTail.count >= 5) {
    matches.push({
      id: 'R15',
      short: 'picky degen',
      templates: ['Long tail, but a healthy one. Picky degen.'],
    })
  }
  // R16 moon30
  if ((story.totals.change30dPct.raw ?? -Infinity) >= 25) {
    matches.push({
      id: 'R16',
      short: 'climbing tower',
      templates: ['Up {change30dPct} in 30 days. The tower grew.'],
    })
  }
  // R17 rough30
  if ((story.totals.change30dPct.raw ?? Infinity) <= -25) {
    matches.push({
      id: 'R17',
      short: 'still standing',
      templates: ['Down {change30dPct} in 30 days. Still standing.'],
    })
  }
  // R18 fresh
  if (story.activity.walletAgeDays.raw !== null && story.activity.walletAgeDays.raw < 30) {
    matches.push({
      id: 'R18',
      short: 'fresh mint',
      templates: ['{walletAgeDays} days old and already interesting.'],
    })
  }
  // R19 profit
  if ((story.pnl?.realizedUsd.raw ?? -Infinity) >= 10_000) {
    matches.push({
      id: 'R19',
      short: 'took profits',
      templates: ['Realised {realizedUsd}. Took profits like an adult.'],
    })
  }
  // R20 bag_holder
  if ((story.pnl?.unrealizedUsd.raw ?? Infinity) <= -10_000) {
    matches.push({
      id: 'R20',
      short: 'heavy anchor',
      templates: ['Holding the bag, beautifully.'],
    })
  }
  // R21 default
  matches.push({
    id: 'R21',
    short: 'quiet signature',
    templates: [
      'A wallet with {tokenCount} stories. This was one of them.',
      story.anchor
        ? 'Mostly {anchorSym}, a little bit of everything else.'
        : 'A quiet Solana wallet with a story to tell.',
    ],
  })

  const primary = matches[0]
  const secondary = matches.length > 1 ? matches[1] : null
  const rng = createPrng(story.seed ^ 0x71c9d3a1)
  const variantIdx = Math.floor(rng() * primary.templates.length)

  let line = interpolate(primary.templates[variantIdx], vars).trim()

  if (line.length > MAX_VERDICT_LEN) {
    line = interpolate(primary.templates[0], vars).trim()
  }
  if (line.length > MAX_VERDICT_LEN) {
    line = `${line.slice(0, MAX_VERDICT_LEN - 1)}\u2026`
  }

  // Try secondary short suffix if room allows and it ends nicely
  if (secondary && secondary.id !== 'R21') {
    const baseNoPeriod = line.endsWith('.') ? line.slice(0, -1) : line
    if (!/[!?]$/.test(baseNoPeriod)) {
      const combined = `${baseNoPeriod}, ${secondary.short}.`
      if (combined.length <= MAX_VERDICT_LEN) {
        line = combined
      }
    }
  }

  const ruleIds = secondary && secondary.id !== 'R21' ? [primary.id, secondary.id] : [primary.id]

  return {
    id: primary.id,
    line,
    ruleIds,
  }
}
