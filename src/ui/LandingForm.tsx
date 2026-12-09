'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { FEATURED_WALLETS } from '@/src/config/featured'

const BASE58_ADDR_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export function sanitizeWalletInput(raw: string): string {
  let cleaned = raw.trim()
  cleaned = cleaned.replace(/^solana:/i, '')
  const qIdx = cleaned.indexOf('?')
  if (qIdx !== -1) cleaned = cleaned.slice(0, qIdx)
  cleaned = cleaned.replace(/^\/+|\/+$/g, '')
  return cleaned.trim()
}

export function LandingForm() {
  const router = useRouter()
  const [raw, setRaw] = useState('')
  const [submittedError, setSubmittedError] = useState<string | null>(null)

  const cleaned = useMemo(() => sanitizeWalletInput(raw), [raw])
  const isValid = BASE58_ADDR_RE.test(cleaned)
  const featured = FEATURED_WALLETS[0]?.address ?? ''

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!isValid) {
      setSubmittedError(
        "That doesn't look like a Solana address. It should be 32\u201344 characters, letters and numbers.",
      )
      return
    }
    setSubmittedError(null)
    router.push(`/w/${cleaned}`)
  }

  return (
    <div className="w-full max-w-xl">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <input
            type="text"
            value={raw}
            onChange={e => {
              setRaw(e.target.value)
              if (submittedError) setSubmittedError(null)
            }}
            placeholder="Paste a Solana wallet address"
            aria-label="Solana wallet address"
            className="h-[52px] w-full rounded-xl border border-white/20 bg-[#141416] px-4 pr-10 font-mono text-sm text-white placeholder:font-sans placeholder:text-white/45 focus:border-[#2B66FA] focus:outline-none"
          />
          {cleaned.length > 0 && (
            <span
              aria-hidden="true"
              className={`absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-bold ${
                isValid ? 'text-[#3FBF7F]' : 'text-[#E5484D]'
              }`}
            >
              {isValid ? '\u2713' : '!'}
            </span>
          )}
        </div>

        <button
          type="submit"
          className="h-[52px] shrink-0 rounded-xl bg-[#2B66FA] px-6 text-sm font-semibold text-white transition hover:opacity-95"
        >
          Make my film
        </button>
      </form>

      {(submittedError || (cleaned.length > 4 && !isValid)) && (
        <p data-testid="landing-error" role="alert" className="mt-2 text-left text-xs text-[#F28B82]">
          {submittedError ||
            "That doesn't look like a Solana address. It should be 32\u201344 characters, letters and numbers."}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {featured && (
          <Link
            href={`/w/${featured}`}
            data-testid="try-featured-link"
            className="font-medium text-white underline decoration-white/30 underline-offset-4 hover:decoration-[#2B66FA]"
          >
            Try a real wallet &rarr;
          </Link>
        )}
        <span className="text-xs text-[#C7C7C7]/75">
          No wallet connection needed to watch. Read-only. &middot; Featured wallet: public on-chain data
        </span>
      </div>
    </div>
  )
}
