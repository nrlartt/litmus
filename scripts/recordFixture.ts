import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

try {
  process.loadEnvFile('.env')
} catch {
  // .env optional
}

async function main() {
  const [, , address, name] = process.argv
  if (!address || !name) {
    console.error('Usage: tsx scripts/recordFixture.ts <solana-address> <fixture-name>')
    process.exit(1)
  }

  const { aggregateWallet } = await import('../src/server/aggregate')
  const { buildStory } = await import('../src/story/buildStory')

  console.log(`Recording fixture "${name}" from ${address}...`)
  const { data, stats } = await aggregateWallet(address)
  const story = buildStory(data, { now: data.fetchedAt })

  const outDir = path.join(process.cwd(), 'fixtures')
  mkdirSync(outDir, { recursive: true })
  const outPath = path.join(outDir, `wallet-${name}.json`)
  writeFileSync(outPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8')

  console.log(
    JSON.stringify(
      {
        wrote: outPath,
        cgCalls: stats.cgCalls,
        rpcCalls: stats.rpcCalls,
        elapsedMs: stats.elapsedMs,
        tokenCount: story.totals.tokenCount,
        totalUsd: story.totals.totalUsd.display,
        longTailCountPct: story.longTail.countPct.display,
        longTailValuePct: story.longTail.valuePctDisplay,
        spamHidden: story.totals.spamHidden,
        verdict: story.verdict,
      },
      null,
      2,
    ),
  )
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
