'use client'

import { useState, useSyncExternalStore } from 'react'

const noopSubscribe = () => () => {}

const PRESET_ENDPOINTS = [
  {
    id: 'health',
    label: 'Health Check',
    method: 'GET',
    path: '/api/health',
    desc: 'Service readiness, cache stats, and Solana cluster settings.',
  },
  {
    id: 'wire',
    label: 'Market Wire Edition',
    method: 'GET',
    path: '/api/wire',
    desc: 'Audited Solana pools, tokenized stocks, treasuries, and sector rotation.',
  },
  {
    id: 'token',
    label: 'Token Dossier (JUP)',
    method: 'GET',
    path: '/api/token/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    desc: '5-pillar flow score, 5m-24h windows, 30d divergence, orderflow tape, and RPC check.',
  },
  {
    id: 'wallet',
    label: 'Wallet Risk Report',
    method: 'GET',
    path: '/api/wallet/vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg',
    desc: 'Portfolio quality score, mirage exposure share, and per-holding exit slippage.',
  },
  {
    id: 'action',
    label: 'Solana Action Metadata',
    method: 'GET',
    path: '/api/actions/audit/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    desc: 'Spec-compliant Solana Blink payload for stamping an audit memo on-chain.',
  },
]

export function DocsPlayground() {
  const [selectedId, setSelectedId] = useState('health')
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState<number | null>(null)
  const [latencyMs, setLatencyMs] = useState<number | null>(null)
  const [responseText, setResponseText] = useState<string>('')
  const [copiedCurl, setCopiedCurl] = useState(false)

  const fallbackOrigin = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '')
  const origin = useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => fallbackOrigin,
  )

  const active = PRESET_ENDPOINTS.find(p => p.id === selectedId) ?? PRESET_ENDPOINTS[0]
  const curlCmd = `curl -s "${origin}${active.path}"`

  async function runRequest() {
    setLoading(true)
    const start = performance.now()
    try {
      const res = await fetch(active.path)
      setStatus(res.status)
      setLatencyMs(Math.round(performance.now() - start))
      const raw = await res.json()
      const pretty = JSON.stringify(raw, null, 2)
      setResponseText(
        pretty.length > 3600 ? `${pretty.slice(0, 3600)}\n... (truncated preview)` : pretty,
      )
    } catch (err) {
      setStatus(500)
      setLatencyMs(Math.round(performance.now() - start))
      setResponseText(err instanceof Error ? err.message : 'Request failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="editorial-card rounded-lg p-5 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[#0E7650]">
            Interactive API Console
          </span>
          <h3 className="font-serif-display text-2xl font-semibold text-[var(--text-primary)]">
            Test Live Endpoints
          </h3>
        </div>
        <button
          type="button"
          onClick={runRequest}
          disabled={loading}
          className="rounded-md bg-[var(--btn-primary-bg)] px-4 py-2 font-mono-tabular text-xs font-bold text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)] disabled:opacity-50"
        >
          {loading ? 'Running...' : 'Run Live Request'}
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {PRESET_ENDPOINTS.map(ep => (
          <button
            key={ep.id}
            type="button"
            onClick={() => {
              setSelectedId(ep.id)
              setStatus(null)
              setResponseText('')
            }}
            className={`rounded-md border px-3 py-1.5 font-mono-tabular text-xs font-medium transition ${
              selectedId === ep.id
                ? 'border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--text-primary)]'
            }`}
          >
            {ep.label}
          </button>
        ))}
      </div>

      <p className="text-xs text-[var(--text-secondary)]">{active.desc}</p>

      <div className="flex items-center justify-between gap-2 rounded-md border border-[#2A2F2C] bg-[#101211] px-3.5 py-2.5 font-mono-tabular text-xs text-[#F5F3EE]">
        <code className="overflow-x-auto whitespace-nowrap">{curlCmd}</code>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(curlCmd)
            setCopiedCurl(true)
            setTimeout(() => setCopiedCurl(false), 1600)
          }}
          className="shrink-0 rounded border border-[#2A2F2C] bg-[#171A18] px-2.5 py-1 text-[11px] text-[#E5E2DA] hover:border-[#5C5952]"
        >
          {copiedCurl ? 'Copied' : 'Copy'}
        </button>
      </div>

      {status !== null && (
        <div className="space-y-2">
          <div className="flex items-center gap-3 font-mono-tabular text-xs">
            <span
              className={`rounded px-2 py-0.5 font-bold ${
                status >= 200 && status < 300
                  ? 'bg-[#E4F3EC] text-[#0E7650]'
                  : 'bg-[#FCEAE8] text-[#C12E26]'
              }`}
            >
              HTTP {status}
            </span>
            {latencyMs !== null && <span className="text-[#5C5952]">{latencyMs} ms</span>}
          </div>
          <pre className="max-h-96 overflow-auto rounded-md border border-[#2A2F2C] bg-[#101211] p-4 font-mono-tabular text-[11px] leading-relaxed text-[#E5E2DA]">
            {responseText}
          </pre>
        </div>
      )}
    </div>
  )
}
