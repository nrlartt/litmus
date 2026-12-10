'use client'

import { fmtPct, fmtPrice, fmtUsd, isValidSolanaMint } from '@/src/lib/forensics/format'
import type { SearchTokenResult } from '@/src/lib/forensics/types'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'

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
    : 'LIVE WIRE'

  const navLinks: Array<{ id: MastheadProps['activePath']; href: string; label: string }> = [
    { id: 'wire', href: '/', label: "Today's Desk" },
    { id: 'compare', href: '/compare', label: 'Compare' },
    { id: 'wallet', href: '/wallet', label: 'Wallet Check' },
    { id: 'docs', href: '/docs', label: 'Docs' },
    { id: 'about', href: '/about', label: 'About' },
  ]

  return (
    <header className="relative z-40 border-b border-[#E2DDD2] bg-white">
      {/* Obsidian Live Wire Strip */}
      <div className="bg-[#101211] px-4 py-1.5 text-[11px] text-[#A6A39B] sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 overflow-x-auto">
            <span className="inline-flex shrink-0 items-center gap-1.5 font-mono-tabular font-semibold uppercase tracking-wider text-[#F5F3EE]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
              Solana Wire
            </span>
            <span className="hidden text-[#2A2F2C] sm:inline">|</span>
            <span className="font-mono-tabular hidden shrink-0 sm:inline">{utcStamp}</span>

            {tickerItems.length > 0 && (
              <div className="hidden items-center gap-3 pl-2 xl:flex">
                <span className="text-[#2A2F2C]">|</span>
                {tickerItems.slice(0, 5).map(t => (
                  <Link
                    key={t.mint}
                    href={`/token/${t.mint}`}
                    className="inline-flex items-center gap-1 font-mono-tabular text-[11px] hover:text-[#F5F3EE]"
                  >
                    <span className="font-semibold text-[#E5E2DA]">{t.symbol}</span>
                    <span
                      className={
                        t.quickScore >= 68
                          ? 'text-[#34D399]'
                          : t.quickScore >= 46
                            ? 'text-[#FBBF24]'
                            : 'text-[#F87171]'
                      }
                    >
                      {t.quickScore}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-4 font-mono-tabular">
            {solSpot && solSpot.priceUsd > 0 && (
              <span>
                SOL <strong className="text-[#F5F3EE]">{fmtPrice(solSpot.priceUsd)}</strong>{' '}
                <span className={solSpot.change24h >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'}>
                  {fmtPct(solSpot.change24h)}
                </span>
              </span>
            )}
            <CoinGeckoAttribution compact inverted />
          </div>
        </div>
      </div>

      {/* Main Editorial Navigation & Instant Audit Search */}
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <Link href="/" className="group flex items-baseline gap-2.5 shrink-0">
            <span className="font-serif-display text-3xl font-bold tracking-tight text-[#111210]">
              LITMUS
            </span>
            <span className="hidden rounded border border-[#E2DDD2] bg-[#F5F3EE] px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[#5C5952] sm:inline">
              Flow Desk
            </span>
          </Link>

          <nav className="flex flex-wrap items-center gap-3 text-xs font-medium sm:gap-5 sm:text-sm">
            {navLinks.map(n => (
              <Link
                key={n.id}
                href={n.href}
                className={
                  activePath === n.id
                    ? 'border-b-2 border-[#111210] pb-0.5 font-semibold text-[#111210]'
                    : 'text-[#5C5952] hover:text-[#111210]'
                }
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>

        {/* Live Search Combobox with `/` hotkey */}
        <div ref={containerRef} className="relative w-full lg:w-[370px]">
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
                placeholder="Audit Solana symbol or mint address..."
                aria-label="Search Solana token or mint address"
                className="w-full rounded-l-md border border-[#E2DDD2] bg-[#F5F3EE] py-2 pl-3.5 pr-8 text-xs sm:text-sm text-[#111210] placeholder-[#5C5952] focus:border-[#111210] focus:bg-white focus:outline-none"
              />
              {!query && (
                <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-[#D4CFC2] bg-white px-1.5 py-0.5 font-mono-tabular text-[10px] text-[#5C5952]">
                  /
                </kbd>
              )}
            </div>
            <button
              type="submit"
              className="rounded-r-md border border-l-0 border-[#101211] bg-[#101211] px-4 py-2 text-xs sm:text-sm font-semibold text-[#F5F3EE] transition hover:bg-[#252926]"
            >
              {loading ? '...' : 'Audit'}
            </button>
          </form>

          {open && results.length > 0 && (
            <div className="absolute right-0 left-0 z-50 mt-1.5 max-h-80 overflow-y-auto rounded-md border border-[#111210]/20 bg-white shadow-xl">
              {results.map(item => (
                <Link
                  key={item.mint}
                  href={`/token/${item.mint}`}
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-between border-b border-[#E2DDD2]/60 px-3.5 py-2.5 text-sm hover:bg-[#F5F3EE] last:border-b-0"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {item.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.imageUrl}
                        alt={item.symbol}
                        className="h-6 w-6 rounded-full border border-[#E2DDD2] object-cover"
                      />
                    ) : (
                      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E8EFF8] text-[10px] font-bold text-[#1E4D8C]">
                        {item.symbol.slice(0, 2)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[#111210]">
                        {item.symbol}{' '}
                        <span className="font-normal text-[#5C5952]">| {item.name}</span>
                      </div>
                      <div className="font-mono-tabular truncate text-[11px] text-[#5C5952]">
                        {item.mint}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-tabular shrink-0 pl-2 text-right text-xs">
                    <div className="font-semibold text-[#111210]">{fmtPrice(item.priceUsd)}</div>
                    <div className="text-[#5C5952]">Vol {fmtUsd(item.volume24h)}</div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
