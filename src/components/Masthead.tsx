'use client'

import { fmtPct, fmtPrice, fmtUsd, isValidSolanaMint } from '@/src/lib/forensics/format'
import type { SearchTokenResult } from '@/src/lib/forensics/types'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'

interface MastheadProps {
  solSpot?: {
    priceUsd: number
    change24h: number
    marketCapUsd: number
  }
  asOf?: string
  activePath?: 'wire' | 'token' | 'compare' | 'wallet' | 'methodology'
}

export function Masthead({ solSpot, asOf, activePath = 'wire' }: MastheadProps) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchTokenResult[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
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
    { id: 'methodology', href: '/methodology', label: 'Methodology' },
  ]

  return (
    <header className="border-b border-[#DDD7CA] bg-[#FDFBF7]">
      {/* Top Broadsheet Utility Strip */}
      <div className="border-b border-[#DDD7CA]/70 bg-[#F6F3EC] px-4 py-1.5 text-[11px] text-[#5C5952] sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold uppercase tracking-wider text-[#141412]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#0E7650]" />
              Solana Market Wire
            </span>
            <span className="hidden text-[#DDD7CA] sm:inline">|</span>
            <span className="font-mono-tabular hidden sm:inline">{utcStamp}</span>
          </div>
          <div className="flex items-center gap-4 font-mono-tabular">
            {solSpot && solSpot.priceUsd > 0 && (
              <span>
                SOL <strong className="text-[#141412]">{fmtPrice(solSpot.priceUsd)}</strong>{' '}
                <span className={solSpot.change24h >= 0 ? 'text-[#0E7650]' : 'text-[#C12E26]'}>
                  {fmtPct(solSpot.change24h)}
                </span>
              </span>
            )}
            <CoinGeckoAttribution compact />
          </div>
        </div>
      </div>

      {/* Main Masthead */}
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3.5 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <Link href="/" className="group flex items-baseline gap-2.5 shrink-0">
            <span className="font-serif-display text-3xl font-bold tracking-tight text-[#141412]">
              LITMUS
            </span>
            <span className="hidden text-[11px] font-semibold uppercase tracking-[0.2em] text-[#5C5952] group-hover:text-[#141412] sm:inline">
              Flow Desk
            </span>
          </Link>

          <nav className="flex flex-wrap items-center gap-3.5 text-xs font-medium sm:gap-5 sm:text-sm">
            {navLinks.map(n => (
              <Link
                key={n.id}
                href={n.href}
                className={
                  activePath === n.id
                    ? 'border-b-2 border-[#141412] pb-0.5 font-semibold text-[#141412]'
                    : 'text-[#5C5952] hover:text-[#141412]'
                }
              >
                {n.label}
              </Link>
            ))}
          </nav>
        </div>

        {/* Live Search Combobox */}
        <div ref={containerRef} className="relative w-full lg:w-[380px]">
          <form onSubmit={onSubmit} className="flex items-center">
            <input
              type="text"
              value={query}
              onChange={e => handleQueryChange(e.target.value)}
              onFocus={() => {
                if (results.length > 0) setOpen(true)
              }}
              placeholder="Audit Solana symbol or paste mint address..."
              aria-label="Search Solana token or mint address"
              className="w-full rounded-l border border-[#DDD7CA] bg-[#F6F3EC] px-3.5 py-2 text-sm text-[#141412] placeholder-[#5C5952] focus:border-[#141412] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-r border border-l-0 border-[#141412] bg-[#141412] px-4 py-2 text-sm font-semibold text-[#FDFBF7] transition hover:bg-[#2a2a26]"
            >
              {loading ? '...' : 'Audit'}
            </button>
          </form>

          {open && results.length > 0 && (
            <div className="absolute right-0 left-0 z-50 mt-1 max-h-80 overflow-y-auto rounded border border-[#141412]/20 bg-[#FDFBF7] shadow-lg">
              {results.map(item => (
                <Link
                  key={item.mint}
                  href={`/token/${item.mint}`}
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-between border-b border-[#DDD7CA]/60 px-3.5 py-2.5 text-sm hover:bg-[#F6F3EC] last:border-b-0"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {item.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.imageUrl}
                        alt={item.symbol}
                        className="h-6 w-6 rounded-full border border-[#DDD7CA] object-cover"
                      />
                    ) : (
                      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E8EFF8] text-[10px] font-bold text-[#1E4D8C]">
                        {item.symbol.slice(0, 2)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[#141412]">
                        {item.symbol}{' '}
                        <span className="font-normal text-[#5C5952]">| {item.name}</span>
                      </div>
                      <div className="font-mono-tabular truncate text-[11px] text-[#5C5952]">
                        {item.mint}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-tabular shrink-0 pl-2 text-right text-xs">
                    <div className="font-semibold text-[#141412]">{fmtPrice(item.priceUsd)}</div>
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
