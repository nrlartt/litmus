'use client'

import { fmtPct, fmtPrice, fmtUsd, isValidSolanaMint } from '@/src/lib/forensics/format'
import type { PoolSignal, SearchTokenResult } from '@/src/lib/forensics/types'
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

interface WireCacheEntry {
  solSpot?: {
    priceUsd: number
    change24h: number
    marketCapUsd: number
  }
  tickerItems: TickerItem[]
  asOf?: string
}

let cachedWire: WireCacheEntry | null = null

function buildTickerItemsFromPools(pools: PoolSignal[], rwaPools: PoolSignal[]): TickerItem[] {
  const toItem = (p: PoolSignal): TickerItem => ({
    mint: p.mint,
    symbol: p.symbol,
    quickScore: p.quickScore,
    priceChange24h: p.priceChange24h,
  })
  const organic = pools.filter(p => p.regime === 'ORGANIC_CONVICTION').slice(0, 4)
  const mirage = pools.filter(p => p.regime === 'MIRAGE_WASH_RISK').slice(0, 4)
  const seen = new Set<string>()
  const out: TickerItem[] = []
  for (const p of [...organic, ...rwaPools.slice(0, 4), ...mirage]) {
    if (!seen.has(p.mint)) {
      seen.add(p.mint)
      out.push(toItem(p))
    }
  }
  return out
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
  const [fetchedWire, setFetchedWire] = useState<WireCacheEntry | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const liveTicker = tickerItems.length > 0 ? tickerItems : (fetchedWire?.tickerItems ?? [])
  const liveSolSpot = solSpot ?? fetchedWire?.solSpot
  const liveAsOf = asOf ?? fetchedWire?.asOf

  useEffect(() => {
    if (tickerItems.length > 0) {
      cachedWire = { solSpot, tickerItems, asOf }
      return
    }

    let cancelled = false
    if (cachedWire && cachedWire.tickerItems.length > 0) {
      Promise.resolve().then(() => {
        if (!cancelled && cachedWire) setFetchedWire(cachedWire)
      })
      return () => {
        cancelled = true
      }
    }

    fetch('/api/wire')
      .then(res => (res.ok ? res.json() : null))
      .then(
        (
          json: {
            asOf?: string
            solSpot?: MastheadProps['solSpot']
            pools?: PoolSignal[]
            rwaPools?: PoolSignal[]
          } | null,
        ) => {
          if (cancelled || !json?.pools?.length) return
          const items = buildTickerItemsFromPools(json.pools, json.rwaPools ?? [])
          if (items.length === 0) return
          const entry: WireCacheEntry = {
            solSpot: json.solSpot,
            tickerItems: items,
            asOf: json.asOf,
          }
          cachedWire = entry
          setFetchedWire(entry)
        },
      )
      .catch(() => {
        // non-blocking masthead background hydrate
      })

    return () => {
      cancelled = true
    }
  }, [tickerItems, solSpot, asOf])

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

  const utcStamp = liveAsOf
    ? new Date(liveAsOf).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
    : 'LIVE'

  const navLinks: Array<{ id: MastheadProps['activePath']; href: string; label: string }> = [
    { id: 'wire', href: '/', label: "Today's Desk" },
    { id: 'compare', href: '/compare', label: 'Compare' },
    { id: 'wallet', href: '/wallet', label: 'Wallet Check' },
    { id: 'docs', href: '/docs', label: 'Docs' },
    { id: 'about', href: '/about', label: 'About' },
  ]

  const loopItems = liveTicker.length > 0 ? [...liveTicker, ...liveTicker] : []

  return (
    <header className="relative z-40 w-full border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
      {/* Full-Width Scrolling Live Market Tape Ribbon (Theme-Adaptive) */}
      <div className="w-full overflow-hidden border-b border-[var(--wire-border)] bg-[var(--wire-bg)] px-4 py-1.5 text-[11px] text-[var(--text-secondary)] sm:px-6 lg:px-8 xl:px-10">
        <div className="flex w-full items-center justify-between gap-3 sm:gap-4">
          {/* Left fixed SOL status */}
          <div className="flex shrink-0 items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--emerald)]" />
              SOLANA WIRE
            </span>
            <span className="hidden text-[var(--border-hairline)] sm:inline">|</span>
            <span className="font-mono-tabular hidden sm:inline">{utcStamp}</span>
            {liveSolSpot && liveSolSpot.priceUsd > 0 && (
              <span className="font-mono-tabular border-l border-[var(--border-hairline)] pl-3">
                SOL <strong className="text-[var(--text-primary)]">{fmtPrice(liveSolSpot.priceUsd)}</strong>{' '}
                <span className={liveSolSpot.change24h >= 0 ? 'text-[var(--emerald)]' : 'text-[var(--vermilion)]'}>
                  {fmtPct(liveSolSpot.change24h)}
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
                    prefetch={false}
                    className="inline-flex shrink-0 items-center gap-1.5 font-mono-tabular text-[11px] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        t.quickScore >= 68
                          ? 'bg-[var(--emerald)]'
                          : t.quickScore >= 46
                            ? 'bg-[var(--ochre)]'
                            : 'bg-[var(--vermilion)]'
                      }`}
                    />
                    <span className="font-semibold text-[var(--text-primary)]">{t.symbol}</span>
                    <span
                      className={
                        t.quickScore >= 68
                          ? 'text-[var(--emerald)]'
                          : t.quickScore >= 46
                            ? 'text-[var(--ochre)]'
                            : 'text-[var(--vermilion)]'
                      }
                    >
                      {t.quickScore}/100
                    </span>
                    <span className="text-[var(--text-secondary)]">({fmtPct(t.priceChange24h)})</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Right attribution (full bar already attributes on every section & footer on mobile) */}
          <div className="hidden shrink-0 sm:block">
            <CoinGeckoAttribution compact />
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
                className="h-9 rounded-r-md border border-l-0 border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] px-4 text-xs sm:text-sm font-semibold text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)]"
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
