import { execSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const PATTERNS: Array<{ name: string; re: RegExp }> = [
  { name: 'CoinGecko API key literal (CG-...)', re: /\bCG-[A-Za-z0-9_-]{12,}\b/g },
  { name: 'Hardcoded x-cg-pro-api-key header value', re: /x-cg-pro-api-key["']?\s*[:=]\s*["'][A-Za-z0-9_-]{10,}["']/gi },
  { name: 'Populated COINGECKO_API_KEY=', re: /^COINGECKO_API_KEY=[A-Za-z0-9_-]{6,}/m },
  { name: 'Populated HELIUS_API_KEY=', re: /^HELIUS_API_KEY=[A-Za-z0-9_-]{6,}/m },
  { name: 'Populated CNFT_TREE_AUTHORITY_SECRET=', re: /^CNFT_TREE_AUTHORITY_SECRET=[1-9A-HJ-NP-Za-km-z]{20,}/m },
  { name: 'Base58 64-byte Solana secret key', re: /\b[1-9A-HJ-NP-Za-km-z]{87,88}\b/g },
]

function getTrackedFiles(): string[] {
  const out = execSync('git ls-files --cached --others --exclude-standard', { encoding: 'utf8' })
  return out
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(s => s && !s.startsWith('.env') && !s.startsWith('legacy/'))
}

function walkClientBundles(dir: string, acc: string[] = []): string[] {
  if (!existsSync(dir)) return acc
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) walkClientBundles(full, acc)
    else if (/\.(js|mjs|css|html|json|txt)$/.test(name)) acc.push(full)
  }
  return acc
}

function main() {
  const files = [...getTrackedFiles(), ...walkClientBundles(path.join(process.cwd(), '.next', 'static'))]
  const hits: Array<{ file: string; pattern: string; sample: string }> = []

  for (const file of files) {
    if (!existsSync(file) || file.endsWith('secretScan.ts') || file.endsWith('.png') || file.endsWith('.jpg')) {
      continue
    }
    const st = statSync(file)
    if (st.isDirectory() || st.size > 5 * 1024 * 1024) continue

    const text = readFileSync(file, 'utf8')
    for (const p of PATTERNS) {
      p.re.lastIndex = 0
      let m: RegExpExecArray | null
      while ((m = p.re.exec(text)) !== null) {
        // Ignore public Solana explorer transaction links (signatures are also 87-88 base58 chars)
        const ctxStart = Math.max(0, m.index - 32)
        const ctx = text.slice(ctxStart, m.index)
        if (p.name.includes('Base58') && ctx.includes('explorer.solana.com/tx/')) {
          continue
        }
        hits.push({ file, pattern: p.name, sample: `${m[0].slice(0, 12)}...` })
        break
      }
    }
  }

  if (hits.length > 0) {
    console.error('[secretScan] FAILED! Potential secrets detected:')
    for (const h of hits) {
      console.error(`  - ${h.file} [${h.pattern}]: ${h.sample}`)
    }
    process.exit(1)
  }
  console.log(`[secretScan] OK (${files.length} tracked files & static bundles scanned, 0 leaks).`)
}

main()
