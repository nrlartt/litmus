import { CANONICAL_MINTS } from '@/src/config/mints'
import type { HiddenTokenEntry, Holding } from './types'

const S1_PATTERN =
  /(https?:|www\.|\.com|\.io|\.xyz|\.net|\.org|t\.me|claim|airdrop|visit|reward|voucher|gift|free\s|bonus|\$\d)/i

const CONTROL_OR_ZW = /[\u0000-\u001F\u007F\u200B-\u200D\uFEFF\u2060]/

// Confusable non-Latin characters mapped to ASCII lookalikes (Cyrillic + Greek)
const HOMOGLYPHS = new Set<string>([
  'а', 'А', 'е', 'Е', 'о', 'О', 'р', 'Р', 'с', 'С', 'у', 'У', 'х', 'Х', 'і', 'І', 'к', 'К', 'м', 'М', 'т', 'Т', 'в', 'В', 'н', 'Н',
  'ο', 'Ο', 'α', 'Α', 'ε', 'Ε', 'ι', 'Ι', 'ρ', 'Ρ', 'κ', 'Κ', 'ν', 'Ν', 'τ', 'Τ', 'χ', 'Χ',
])

const STRIP_EMOJI = /[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu

export function sanitizeSymbol(raw: string, fallbackMint: string): string {
  const cleaned = raw.replace(STRIP_EMOJI, '').replace(/\s+/g, ' ').trim()
  const base = cleaned || fallbackMint.slice(0, 4)
  return base.length > 10 ? `${base.slice(0, 10)}\u2026` : base
}

export function sanitizeName(raw: string, fallbackSymbol: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim()
  const base = cleaned || fallbackSymbol
  return base.length > 18 ? `${base.slice(0, 18)}\u2026` : base
}

function hasExcessiveHomoglyphs(text: string): boolean {
  const letters = Array.from(text.replace(/[^a-zA-Z\u0370-\u03FF\u0400-\u04FF]/g, ''))
  if (letters.length === 0) return false
  let homo = 0
  let latin = 0
  for (const ch of letters) {
    if (HOMOGLYPHS.has(ch)) homo++
    else if (/[a-zA-Z]/.test(ch)) latin++
  }
  // Flag mixed Latin+homoglyph impersonation when >30% are confusables
  return homo > 0 && latin > 0 && homo / letters.length > 0.3
}

function normalizeSymbolKey(sym: string): string {
  return sym.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '')
}

export interface SpamFilterResult {
  kept: Holding[]
  spamHidden: number
  dustCount: number
  hiddenTokens: HiddenTokenEntry[]
}

export function filterHoldings(rawHoldings: Holding[]): SpamFilterResult {
  // Build dynamic canonical map extended from wallet tokens with coingeckoId + highest liquidity
  const canonicalBySymbol = new Map<string, string>(
    Object.entries(CANONICAL_MINTS).map(([k, v]) => [k.toUpperCase(), v]),
  )
  const bestCgBySymbol = new Map<string, { mint: string; liq: number }>()
  for (const h of rawHoldings) {
    if (!h.coingeckoId) continue
    const symUp = h.symbol.normalize('NFKC').trim().toUpperCase()
    if (!symUp || canonicalBySymbol.has(symUp)) continue
    const liq = h.liquidityUsd ?? 0
    const prev = bestCgBySymbol.get(symUp)
    if (!prev || liq > prev.liq) {
      bestCgBySymbol.set(symUp, { mint: h.mint, liq })
    }
  }
  for (const [symUp, { mint }] of bestCgBySymbol) {
    canonicalBySymbol.set(symUp, mint)
  }

  const hiddenTokens: HiddenTokenEntry[] = []
  let spamHidden = 0
  let dustCount = 0

  // First pass: S1 (keywords/URLs) and S2 (canonical impostor)
  const afterS2: Holding[] = []
  for (const h of rawHoldings) {
    const symNorm = h.symbol.normalize('NFKC')
    const nameNorm = h.name.normalize('NFKC')

    if (S1_PATTERN.test(symNorm) || S1_PATTERN.test(nameNorm)) {
      spamHidden++
      hiddenTokens.push({ mint: h.mint, symbol: h.symbol, name: h.name, reason: 'spam (promo/URL pattern)', kind: 'spam' })
      continue
    }

    const symUp = symNorm.trim().toUpperCase()
    const canonical = canonicalBySymbol.get(symUp)
    if (canonical && h.mint !== canonical) {
      // Allow two real high-liquidity tokens unless impersonating a hardcoded canonical symbol (SOL/USDC/USDT/JUP/BONK)
      const hardcoded = CANONICAL_MINTS[symUp]
      if (hardcoded || (h.liquidityUsd ?? 0) < 50_000) {
        spamHidden++
        hiddenTokens.push({ mint: h.mint, symbol: h.symbol, name: h.name, reason: `spam (impostor ${symUp})`, kind: 'spam' })
        continue
      }
    }

    afterS2.push(h)
  }

  // Group remaining tokens by normalized alphanumeric symbol for S3 duplicate check
  const dupGroups = new Map<string, Holding[]>()
  for (const h of afterS2) {
    const key = normalizeSymbolKey(h.symbol)
    if (!key) continue
    const arr = dupGroups.get(key)
    if (arr) arr.push(h)
    else dupGroups.set(key, [h])
  }

  const dupWinnerByKey = new Map<string, Set<string>>()
  for (const [key, list] of dupGroups) {
    if (list.length <= 1) continue
    const sorted = [...list].sort((a, b) => {
      const liqDiff = (b.liquidityUsd ?? -1) - (a.liquidityUsd ?? -1)
      if (liqDiff !== 0) return liqDiff
      const cgDiff = (b.coingeckoId ? 1 : 0) - (a.coingeckoId ? 1 : 0)
      if (cgDiff !== 0) return cgDiff
      return (b.valueUsd ?? -1) - (a.valueUsd ?? -1)
    })
    const winners = new Set<string>([sorted[0].mint])
    const allHighLiq = sorted.every(t => (t.liquidityUsd ?? 0) >= 50_000)
    if (allHighLiq) {
      for (const item of sorted) winners.add(item.mint)
    }
    dupWinnerByKey.set(key, winners)
  }

  // Remaining checks S3 -> S4 -> S5 -> S6 -> S7
  const kept: Holding[] = []
  for (const h of afterS2) {
    const key = normalizeSymbolKey(h.symbol)
    const winners = key ? dupWinnerByKey.get(key) : undefined
    if (winners && !winners.has(h.mint)) {
      spamHidden++
      hiddenTokens.push({ mint: h.mint, symbol: h.symbol, name: h.name, reason: 'spam (duplicate symbol)', kind: 'spam' })
      continue
    }

    if (h.info?.honeypot === 'yes') {
      spamHidden++
      hiddenTokens.push({ mint: h.mint, symbol: h.symbol, name: h.name, reason: 'spam (honeypot)', kind: 'spam' })
      continue
    }

    if (h.priceUsd === null && h.liquidityUsd === null && h.coingeckoId === null && !h.info) {
      spamHidden++
      hiddenTokens.push({ mint: h.mint, symbol: h.symbol, name: h.name, reason: 'spam (unknown unpriced)', kind: 'spam' })
      continue
    }

    if (h.valueUsd !== null && h.valueUsd < 0.01) {
      dustCount++
      hiddenTokens.push({ mint: h.mint, symbol: h.symbol, name: h.name, reason: 'dust (<$0.01)', kind: 'dust' })
      continue
    }

    if (
      CONTROL_OR_ZW.test(h.symbol) ||
      CONTROL_OR_ZW.test(h.name) ||
      hasExcessiveHomoglyphs(h.symbol) ||
      hasExcessiveHomoglyphs(h.name)
    ) {
      spamHidden++
      hiddenTokens.push({ mint: h.mint, symbol: h.symbol, name: h.name, reason: 'spam (homoglyph/control chars)', kind: 'spam' })
      continue
    }

    const nsfw = h.info?.nsfw === true
    const cleanSym = nsfw ? 'NSFW token' : sanitizeSymbol(h.symbol, h.mint)
    const cleanName = nsfw ? 'NSFW token' : sanitizeName(h.name, cleanSym)

    kept.push({
      ...h,
      symbol: cleanSym,
      name: cleanName,
    })
  }

  return { kept, spamHidden, dustCount, hiddenTokens }
}
