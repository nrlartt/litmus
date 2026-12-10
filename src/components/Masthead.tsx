'use client'

import { fmtPct, fmtPrice, fmtUsd, isValidSolanaMint } from '@/src/lib/forensics/format'
import type { SearchTokenResult } from '@/src/lib/forensics/types'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'
import { LitmusLogo } from './LitmusLogo'
import { ThemeToggle } from './ThemeProvider'

export interface TickerItem {
  mint: string
  symbol: string
  quickScore: number
  priceChange24h: number
}

interface MastheadProps {
  solSpot?: {
    priceUsd: number
    change24h: number
    marketCapUsd: number
  }
  tickerItems?: TickerItem[]
  asOf?: string
  activePath?: 'wire' | 'token' | 'compare' | 'wallet' | 'docs' | 'about' | 'methodology'
}

export function Masthead({
  solSpot,
  tickerItems = [],
  asOf,
  activePath = 'wire',
}: MastheadProps) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchTokenResult[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const keyHandler = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', handler)
    document.addEventListener('keydown', keyHandler)
    return () => {
      document.removeEventListener('mousedown', handler)
      document.removeEventListener('keydown', keyHandler)
    }
  }, [])

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2 || isValidSolanaMint(q)) {
      return
    }
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`)
        if (res.ok) {
          const json = (await res.json()) as { results?: SearchTokenResult[] }
          setResults(json.results ?? [])
          setOpen(true)
        }
      } catch {
        // ignore transient search errors
      } finally {
        setLoading(false)
      }
    }, 260)
    return () => clearTimeout(timer)
  }, [query])

  function handleQueryChange(val: string) {
    setQuery(val)
    const trimmed = val.trim()
    if (trimmed.length < 2 || isValidSolanaMint(trimmed)) {
      setResults([])
      setOpen(false)
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    const q = query.trim()
    if (!q) return
    if (isValidSolanaMint(q)) {
      setOpen(false)
      router.push(`/token/${q}`)
      return
    }
    if (results.length > 0) {
      setOpen(false)
      router.push(`/token/${results[0].mint}`)
    }
  }

  const utcStamp = asOf
    ? new Date(asOf).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
    : 'LIVE'

  const navLinks: Array<{ id: MastheadProps['activePath']; href: string; label: string }> = [
    { id: 'wire', href: '/', label: "Today's Desk" },
    { id: 'compare', href: '/compare', label: 'Compare' },
    { id: 'wallet', href: '/wallet', label: 'Wallet Check' },
    { id: 'docs', href: '/docs', label: 'Docs' },
    { id: 'about', href: '/about', label: 'About' },
  ]

  const loopItems = tickerItems.length > 0 ? [...tickerItems, ...tickerItems] : []

  return (
    <header className="relative z-40 w-full border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
      {/* Full-Width Scrolling Live Market Tape Ribbon */}
      <div className="w-full overflow-hidden bg-[#101211] px-4 py-1.5 text-[11px] text-[#A6A39B] sm:px-6 lg:px-8 xl:px-10">
        <div className="flex w-full items-center justify-between gap-3 sm:gap-4">
          {/* Left fixed SOL status */}
          <div className="flex shrink-0 items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold uppercase tracking-wider text-[#F5F3EE]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
              SOLANA WIRE
            </span>
            <span className="hidden text-[#2A2F2C] sm:inline">|</span>
            <span className="font-mono-tabular hidden sm:inline">{utcStamp}</span>
            {solSpot && solSpot.priceUsd > 0 && (
              <span className="font-mono-tabular border-l border-[#2A2F2C] pl-3">
                SOL <strong className="text-[#F5F3EE]">{fmtPrice(solSpot.priceUsd)}</strong>{' '}
                <span className={solSpot.change24h >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'}>
                  {fmtPct(solSpot.change24h)}
                </span>
              </span>
            )}
          </div>

          {/* Center Continuous Scrolling Marquee */}
          {loopItems.length > 0 && (
            <div className="hidden min-w-0 flex-1 overflow-hidden md:block">
              <div className="tape-marquee flex items-center gap-6">
                {loopItems.map((t, idx) => (
                  <Link
                    key={`${t.mint}-${idx}`}
                    href={`/token/${t.mint}`}
                    className="inline-flex shrink-0 items-center gap-1.5 font-mono-tabular text-[11px] text-[#D7D4CC] transition hover:text-white"
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        t.quickScore >= 68
                          ? 'bg-[#34D399]'
                          : t.quickScore >= 46
                            ? 'bg-[#FBBF24]'
                            : 'bg-[#F87171]'
                      }`}
                    />
                    <span className="font-semibold text-[#F5F3EE]">{t.symbol}</span>
                    <span
                      className={
                        t.quickScore >= 68
                          ? 'text-[#34D399]'
                          : t.quickScore >= 46
                            ? 'text-[#FBBF24]'
                            : 'text-[#F87171]'
                      }
                    >
                      {t.quickScore}/100
                    </span>
                    <span className="text-[#78746C]">({fmtPct(t.priceChange24h)})</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Right attribution (full bar already attributes on every section & footer on mobile) */}
          <div className="hidden shrink-0 sm:block">
            <CoinGeckoAttribution compact inverted />
          </div>
        </div>
      </div>

      {/* Full-Width Navigation + Search + Theme Toggle */}
      <div className="flex w-full flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8 xl:px-10">
        <div className="flex flex-wrap items-center justify-between gap-4 lg:gap-8">
          <Link href="/" className="shrink-0">
            <LitmusLogo />
          </Link>

          <nav className="flex flex-wrap items-center gap-3 text-xs font-medium sm:gap-5 sm:text-sm">
            {navLinks.map(n => (
              <Link
                key={n.id}
                href={n.href}
                className={
                  activePath === n.id
                    ? 'border-b-2 border-[var(--text-primary)] pb-0.5 font-semibold text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex w-full items-center gap-2 lg:w-auto">
          {/* Live Search Combobox */}
          <div ref={containerRef} className="relative flex-1 lg:w-[360px]">
            <form onSubmit={onSubmit} className="flex items-center">
              <div className="relative flex-1">
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={e => handleQueryChange(e.target.value)}
                  onFocus={() => {
                    if (results.length > 0) setOpen(true)
                  }}
                  placeholder="Audit Solana symbol or mint..."
                  aria-label="Search Solana token or mint address"
                  className="h-9 w-full rounded-l-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] pl-3.5 pr-8 text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-secondary)] focus:border-[var(--text-primary)] focus:outline-none"
                />
                {!query && (
                  <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                    /
                  </kbd>
                )}
              </div>
              <button
                type="submit"
                className="h-9 rounded-r-md border border-l-0 border-[#101211] bg-[#101211] px-4 text-xs sm:text-sm font-semibold text-[#F5F3EE] transition hover:bg-[#252926]"
              >
                {loading ? '...' : 'Audit'}
              </button>
            </form>

            {open && results.length > 0 && (
              <div className="absolute right-0 left-0 z-50 mt-1.5 max-h-80 overflow-y-auto rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl">
                {results.map(item => (
                  <Link
                    key={item.mint}
                    href={`/token/${item.mint}`}
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between border-b border-[var(--border-hairline)] px-3.5 py-2.5 text-sm hover:bg-[var(--bg-subtle)] last:border-b-0"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {item.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.imageUrl}
                          alt={item.symbol}
                          className="h-6 w-6 rounded-full border border-[var(--border-hairline)] object-cover"
                        />
                      ) : (
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E8EFF8] text-[10px] font-bold text-[#1E4D8C]">
                          {item.symbol.slice(0, 2)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[var(--text-primary)]">
                          {item.symbol}{' '}
                          <span className="font-normal text-[var(--text-secondary)]">
                            | {item.name}
                          </span>
                        </div>
                        <div className="font-mono-tabular truncate text-[11px] text-[var(--text-secondary)]">
                          {item.mint}
                        </div>
                      </div>
                    </div>
                    <div className="font-mono-tabular shrink-0 pl-2 text-right text-xs">
                      <div className="font-semibold text-[var(--text-primary)]">
                        {fmtPrice(item.priceUsd)}
                      </div>
                      <div className="text-[var(--text-secondary)]">Vol {fmtUsd(item.volume24h)}</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}
