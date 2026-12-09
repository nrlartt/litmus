import type { Num } from './types'

const MINUS = '\u2212' // U+2212 true minus sign

export function makeNum(raw: number | null | undefined, formatter: (v: number) => string): Num {
  if (raw === null || raw === undefined || !Number.isFinite(raw)) {
    return { raw: null, display: 'unavailable' }
  }
  return { raw, display: formatter(raw) }
}

export function formatUsd(v: number): string {
  const neg = v < 0
  const abs = Math.abs(v)
  const prefix = neg ? `${MINUS}$` : '$'
  if (abs >= 1_000_000_000) return `${prefix}${(abs / 1_000_000_000).toFixed(2)}B`
  if (abs >= 1_000_000) return `${prefix}${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 10_000) return `${prefix}${(abs / 1_000).toFixed(1)}k`
  if (abs >= 1) return `${prefix}${Math.round(abs).toLocaleString('en-US')}`
  if (abs >= 0.01) return `${prefix}${abs.toFixed(2)}`
  if (abs === 0) return '$0'
  return `${neg ? MINUS : ''}<$0.01`
}

export function formatPct(v: number): string {
  const abs = Math.abs(v)
  const str = abs < 10 ? abs.toFixed(1) : Math.round(abs).toString()
  return `${v < 0 ? MINUS : ''}${str}%`
}

export function formatChangePct(v: number): string {
  const abs = Math.abs(v)
  const body = abs < 10 ? abs.toFixed(1) : Math.round(abs).toString()
  if (v > 0) return `+${body}%`
  if (v < 0) return `${MINUS}${body}%`
  return '0.0%'
}

export function formatDecimal(v: number, decimals = 1): string {
  if (Math.abs(v) >= 1000) return Math.round(v).toLocaleString('en-US')
  return v.toFixed(decimals)
}

export function formatCount(v: number): string {
  return Math.round(v).toLocaleString('en-US')
}

export function formatDate(unixSec: number): string {
  return new Date(unixSec * 1000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function formatRelativeTime(unixSec: number | null, nowSec: number): string {
  if (unixSec === null || !Number.isFinite(unixSec)) return 'unavailable'
  const diffSec = Math.round(unixSec - nowSec)
  const absSec = Math.abs(diffSec)
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  if (absSec < 60) return 'just now'
  const mins = Math.round(diffSec / 60)
  if (Math.abs(mins) < 60) return rtf.format(mins, 'minute')
  const hrs = Math.round(diffSec / 3600)
  if (Math.abs(hrs) < 24) return rtf.format(hrs, 'hour')
  const days = Math.round(diffSec / 86400)
  if (Math.abs(days) < 30) return rtf.format(days, 'day')
  const months = Math.round(diffSec / (30 * 86400))
  if (Math.abs(months) < 12) return rtf.format(months, 'month')
  const years = Math.round(diffSec / (365 * 86400))
  return rtf.format(years, 'year')
}

export function formatAddressShort(address: string): string {
  if (address.length <= 10) return address
  return `${address.slice(0, 4)}\u2026${address.slice(-4)}`
}
