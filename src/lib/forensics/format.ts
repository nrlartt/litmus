import bs58 from 'bs58'

export function toNum(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') {
    const trimmed = v.trim()
    if (!trimmed) return null
    const parsed = Number(trimmed)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

export function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min
  return Math.max(min, Math.min(max, n))
}

export function isValidSolanaMint(addr: string): boolean {
  const trimmed = addr.trim()
  if (trimmed.length < 32 || trimmed.length > 44) return false
  try {
    const bytes = bs58.decode(trimmed)
    return bytes.length === 32
  } catch {
    return false
  }
}

export function shortAddr(addr: string, head = 4, tail = 4): string {
  if (!addr || addr.length <= head + tail + 3) return addr
  return `${addr.slice(0, head)}...${addr.slice(-tail)}`
}

export function fmtUsd(n: number | null | undefined, compact = true): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '--'
  const sign = n < 0 ? '-' : ''
  const abs = Math.abs(n)
  if (!compact) {
    return `${sign}$${abs.toLocaleString('en-US', { maximumFractionDigits: abs >= 100 ? 0 : 2 })}`
  }
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}M`
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`
  if (abs >= 1) return `${sign}$${abs.toFixed(2)}`
  return `${sign}$${abs.toFixed(4)}`
}

export function fmtCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '--'
  const sign = n < 0 ? '-' : ''
  const abs = Math.abs(n)
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`
  return `${sign}${Math.round(abs).toLocaleString('en-US')}`
}

export function fmtPct(n: number | null | undefined, showPlus = true): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '--'
  const prefix = n > 0 && showPlus ? '+' : ''
  const decimals = Math.abs(n) >= 100 ? 0 : Math.abs(n) >= 10 ? 1 : 2
  return `${prefix}${n.toFixed(decimals)}%`
}

export function fmtPrice(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '--'
  if (n === 0) return '$0.00'
  if (n >= 1000) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
  if (n >= 1) return `$${n.toFixed(3)}`
  if (n >= 0.01) return `$${n.toFixed(4)}`
  if (n >= 0.0001) return `$${n.toFixed(6)}`
  return `$${n.toExponential(2)}`
}

export function fmtRatio(n: number | null | undefined, suffix = 'x'): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '--'
  if (n >= 1000) return `${fmtCompact(n)}${suffix}`
  if (n >= 100) return `${Math.round(n)}${suffix}`
  if (n >= 10) return `${n.toFixed(1)}${suffix}`
  return `${n.toFixed(2)}${suffix}`
}
