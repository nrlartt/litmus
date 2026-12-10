import { describe, expect, it } from 'vitest'
import { fmtCompact, fmtPct, fmtPrice, fmtUsd, isValidSolanaMint, shortAddr, toNum } from '@/src/lib/forensics/format'

describe('forensics/format', () => {
  it('validates Solana SPL base58 mint addresses', () => {
    expect(isValidSolanaMint('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN')).toBe(true)
    expect(isValidSolanaMint('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263')).toBe(true)
    expect(isValidSolanaMint('not-a-valid-mint')).toBe(false)
    expect(isValidSolanaMint('0x1234567890abcdef')).toBe(false)
    expect(isValidSolanaMint('')).toBe(false)
  })

  it('parses numbers safely without emitting NaN', () => {
    expect(toNum('123.45')).toBe(123.45)
    expect(toNum(42)).toBe(42)
    expect(toNum('')).toBeNull()
    expect(toNum(null)).toBeNull()
    expect(toNum('NaN')).toBeNull()
    expect(toNum(Infinity)).toBeNull()
  })

  it('formats USD, percentages, prices, and compact values cleanly without em-dashes', () => {
    expect(fmtUsd(1_450_000)).toBe('$1.45M')
    expect(fmtUsd(-25_400)).toBe('-$25.4K')
    expect(fmtUsd(null)).toBe('--')
    expect(fmtCompact(824_806)).toBe('824.8K')
    expect(fmtPct(14.32)).toBe('+14.3%')
    expect(fmtPct(-4.2)).toBe('-4.20%')
    expect(fmtPrice(0.000245)).toBe('$0.000245')
    expect(shortAddr('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN')).toBe('JUPy...DvCN')
  })
})
