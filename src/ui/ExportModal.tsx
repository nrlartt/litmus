'use client'

import { useEffect, useRef, useState } from 'react'
import type { StoryJSON } from '@/src/story/types'
import { type ExportCutMode, exportFilmVideo, type VideoExportResult } from '../film/export/exportVideo'
import { type AspectRatio, useFilmStore } from '../film/store'

export function ExportModal({
  open,
  onClose,
  story,
  seekMaster,
  audioStream,
}: {
  open: boolean
  onClose: () => void
  story: StoryJSON
  seekMaster: (timeSec: number) => void
  audioStream?: MediaStream | null
}) {
  const aspect = useFilmStore((s) => s.aspect)
  const setAspect = useFilmStore((s) => s.setAspect)

  const [cut, setCut] = useState<ExportCutMode>('short')
  const [running, setRunning] = useState(false)
  const [pct, setPct] = useState(0)
  const [statusText, setStatusText] = useState('Ready to render MP4 / WebM at 30 fps.')
  const [result, setResult] = useState<VideoExportResult | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!open && abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }
  }, [open])

  if (!open) return null

  const startExport = async () => {
    setRunning(true)
    setErrorMsg(null)
    setResult(null)
    setPct(0)
    const ac = new AbortController()
    abortRef.current = ac

    try {
      const res = await exportFilmVideo({
        story,
        cut,
        seekMaster,
        audioStream,
        signal: ac.signal,
        onProgress: (p) => {
          setPct(p.pct)
          setStatusText(p.status)
        },
      })
      setResult(res)
      setStatusText(`Downloaded ${res.fileName}`)
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') {
        setStatusText('Export cancelled.')
      } else {
        setErrorMsg((err as Error)?.message || 'Video export failed.')
      }
    } finally {
      setRunning(false)
      abortRef.current = null
    }
  }

  return (
    <div
      data-testid="export-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#121216] p-5 text-white shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="export-modal-title" className="text-lg font-semibold">
              Export Video
            </h2>
            <p className="mt-0.5 text-xs text-white/65">
              Frame-stepped 30 fps render with branded 2 s end card.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded-lg border border-white/15 px-2.5 py-1 text-xs text-white/75 hover:bg-white/10"
          >
            Close
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-white/60">
              Cut length
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={running}
                onClick={() => setCut('short')}
                className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                  cut === 'short'
                    ? 'border-[#2B66FA] bg-[#2B66FA]/20 text-white'
                    : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'
                }`}
              >
                <div className="font-semibold">Short cut (30 s)</div>
                <div className="text-[11px] text-white/60">Report · Tower · Surface · Gauge · Verdict</div>
              </button>
              <button
                type="button"
                disabled={running}
                onClick={() => setCut('full')}
                className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                  cut === 'full'
                    ? 'border-[#2B66FA] bg-[#2B66FA]/20 text-white'
                    : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'
                }`}
              >
                <div className="font-semibold">Full film (90 s)</div>
                <div className="text-[11px] text-white/60">All 9 chapters end to end</div>
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-white/60">
              Aspect ratio
            </div>
            <div className="flex gap-2">
              {(['16:9', '1:1', '9:16'] as AspectRatio[]).map((a) => (
                <button
                  key={a}
                  type="button"
                  disabled={running}
                  onClick={() => setAspect(a)}
                  className={`flex-1 rounded-lg border py-1.5 font-mono text-xs ${
                    aspect === a
                      ? 'border-[#2B66FA] bg-[#2B66FA] text-white'
                      : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/40 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/80">{statusText}</span>
              <span className="font-mono text-[#A8E6CF]">{pct}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-[#2B66FA] transition-all duration-150"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          {errorMsg && (
            <p className="rounded-lg bg-[#C2333A]/25 px-3 py-2 text-xs text-[#FFD4D6]">
              {errorMsg}
            </p>
          )}

          {result && (
            <p className="rounded-lg bg-[#1F7A45]/25 px-3 py-2 text-xs text-[#C6F6D5]">
              Saved {result.fileName} ({result.width}x{result.height}, {result.durationSec}s,{' '}
              {(result.sizeBytes / 1024).toFixed(0)} kB)
            </p>
          )}
        </div>

        <div className="mt-4 flex justify-end gap-2">
          {running ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="rounded-xl border border-[#C2333A] bg-[#C2333A]/20 px-4 py-2 text-xs font-semibold text-white hover:bg-[#C2333A]/35"
            >
              Cancel render
            </button>
          ) : (
            <button
              type="button"
              onClick={startExport}
              className="rounded-xl bg-[#2B66FA] px-5 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              Start export
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
