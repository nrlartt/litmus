import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  type VideoCodec,
  WebMOutputFormat,
} from 'mediabunny'
import type { StoryJSON } from '@/src/story/types'
import { useFilmStore } from '../store'
import { triggerBlobDownload } from './exportPng'
import { compositeCurrentStage, drawExportEndCard, getVideoExportSize } from './stageComposite'

export type ExportCutMode = 'short' | 'full'

export interface ExportProgress {
  frame: number
  totalFrames: number
  pct: number
  status: string
}

export interface VideoExportResult {
  fileName: string
  mimeType: string
  sizeBytes: number
  width: number
  height: number
  durationSec: number
}

// 30 s Short Cut highlight windows across 5 signature scenes (112 s timeline)
const SHORT_SEGMENTS: Array<[number, number]> = [
  [5.0, 8.0], // report: 3s
  [18.0, 23.0], // tower: 5s
  [44.0, 51.0], // surface: 7s
  [65.5, 71.5], // gauge: 6s
  [102.0, 111.0], // signature: 9s
]

function mapCutFrameToMasterTime(frameIdx: number, fps: number, cut: ExportCutMode): number {
  const t = frameIdx / fps
  if (cut === 'full') return Math.min(111.99, t)

  let acc = 0
  for (const [start, end] of SHORT_SEGMENTS) {
    const segDur = end - start
    if (t < acc + segDur) {
      return start + (t - acc)
    }
    acc += segDur
  }
  return 111.95
}

async function detectSupportedCodec(): Promise<{
  container: 'mp4' | 'webm'
  codec: VideoCodec
  mimeType: string
  ext: string
} | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoEncoder.isConfigSupported !== 'function') {
    return null
  }
  const candidates: Array<{
    webCodec: string
    codec: VideoCodec
    container: 'mp4' | 'webm'
    mimeType: string
    ext: string
  }> = [
    { webCodec: 'avc1.640028', codec: 'avc', container: 'mp4', mimeType: 'video/mp4', ext: 'mp4' },
    { webCodec: 'vp09.00.40.08', codec: 'vp9', container: 'webm', mimeType: 'video/webm', ext: 'webm' },
    { webCodec: 'av01.0.08M.08', codec: 'av1', container: 'webm', mimeType: 'video/webm', ext: 'webm' },
  ]

  for (const c of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec: c.webCodec,
        width: 1280,
        height: 720,
        bitrate: 6_000_000,
        framerate: 30,
      })
      if (support.supported) return c
    } catch {
      // try next candidate
    }
  }
  return null
}

function sleepFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()))
}

/**
 * Exports 30 s Short Cut or 90 s Full Film (+ 2 s branded end card) at 30 fps.
 * Primary: deterministic WebCodecs + mediabunny muxing; Fallback: captureStream MediaRecorder.
 */
export async function exportFilmVideo(params: {
  story: StoryJSON
  cut: ExportCutMode
  seekMaster: (timeSec: number) => void
  onProgress: (prog: ExportProgress) => void
  signal: AbortSignal
  audioStream?: MediaStream | null
}): Promise<VideoExportResult> {
  const { story, cut, seekMaster, onProgress, signal, audioStream } = params
  const { aspect, masterTime: prevMaster, playing: wasPlaying } = useFilmStore.getState()
  const { width, height, bitrate } = getVideoExportSize(aspect)

  const fps = 30
  const bodyDuration = cut === 'short' ? 30 : 112
  const endCardDuration = 2
  const bodyFrames = bodyDuration * fps
  const totalFrames = (bodyDuration + endCardDuration) * fps

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const siteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/w/${story.address}`
      : `https://walletportrait.app/w/${story.address}`
  const safeShort = story.addressShort.replace(/[^a-zA-Z0-9]/g, '')
  const aspectSlug = aspect.replace(':', 'x')

  const codecInfo = await detectSupportedCodec()

  // Pause live clock while stepping frames deterministically
  useFilmStore.getState().setPlaying(false)

  try {
    if (codecInfo) {
      const target = new BufferTarget()
      const output = new Output({
        format:
          codecInfo.container === 'mp4'
            ? new Mp4OutputFormat()
            : new WebMOutputFormat(),
        target,
      })

      const canvasSource = new CanvasSource(canvas, {
        codec: codecInfo.codec,
        bitrate,
        keyFrameInterval: 2,
      })
      output.addVideoTrack(canvasSource, { frameRate: fps })
      await output.start()

      const frameDur = 1 / fps
      for (let f = 0; f < totalFrames; f += 1) {
        if (signal.aborted) {
          await output.cancel()
          throw new DOMException('Export cancelled', 'AbortError')
        }

        if (f < bodyFrames) {
          const mt = mapCutFrameToMasterTime(f, fps, cut)
          seekMaster(mt)
          await sleepFrame()
          await compositeCurrentStage(canvas, story)
        } else {
          drawExportEndCard(canvas, story, siteUrl)
        }

        await canvasSource.add(f * frameDur, frameDur, { keyFrame: f % 60 === 0 })

        if (f % 3 === 0 || f === totalFrames - 1) {
          onProgress({
            frame: f + 1,
            totalFrames,
            pct: Math.round(((f + 1) / totalFrames) * 100),
            status:
              f < bodyFrames
                ? `Rendering frame ${f + 1} / ${totalFrames}`
                : `Encoding end card ${f + 1} / ${totalFrames}`,
          })
        }
      }

      canvasSource.close()
      await output.finalize()
      const buffer = target.buffer
      if (!buffer) throw new Error('Empty output buffer')

      const blob = new Blob([buffer], { type: codecInfo.mimeType })
      const fileName = `wallet-portrait-${safeShort}-${cut}-${aspectSlug}.${codecInfo.ext}`
      triggerBlobDownload(blob, fileName)

      return {
        fileName,
        mimeType: codecInfo.mimeType,
        sizeBytes: blob.size,
        width,
        height,
        durationSec: bodyDuration + endCardDuration,
      }
    }

    // Fallback: real-time canvas.captureStream(30) + MediaRecorder (§15.2)
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('Neither WebCodecs VideoEncoder nor MediaRecorder is supported in this browser.')
    }

    const mimeCandidates = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ]
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? 'video/webm'
    const ext = mimeType.includes('mp4') ? 'mp4' : 'webm'

    const stream = canvas.captureStream(fps)
    if (audioStream) {
      for (const track of audioStream.getAudioTracks()) {
        stream.addTrack(track)
      }
    }

    const chunks: BlobPart[] = []
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: bitrate,
    })
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data)
    }

    const stoppedPromise = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve()
    })
    recorder.start(1000)

    const startWall = performance.now()
    for (let f = 0; f < totalFrames; f += 1) {
      if (signal.aborted) {
        recorder.stop()
        throw new DOMException('Export cancelled', 'AbortError')
      }
      if (f < bodyFrames) {
        seekMaster(mapCutFrameToMasterTime(f, fps, cut))
        await sleepFrame()
        await compositeCurrentStage(canvas, story)
      } else {
        drawExportEndCard(canvas, story, siteUrl)
      }

      onProgress({
        frame: f + 1,
        totalFrames,
        pct: Math.round(((f + 1) / totalFrames) * 100),
        status: `Recording frame ${f + 1} / ${totalFrames}`,
      })

      const targetElapsed = ((f + 1) / fps) * 1000
      const aheadMs = targetElapsed - (performance.now() - startWall)
      if (aheadMs > 4) {
        await new Promise((r) => setTimeout(r, Math.min(40, aheadMs)))
      }
    }

    recorder.stop()
    await stoppedPromise

    const blob = new Blob(chunks, { type: mimeType })
    const fileName = `wallet-portrait-${safeShort}-${cut}-${aspectSlug}.${ext}`
    triggerBlobDownload(blob, fileName)

    return {
      fileName,
      mimeType,
      sizeBytes: blob.size,
      width,
      height,
      durationSec: bodyDuration + endCardDuration,
    }
  } finally {
    seekMaster(prevMaster)
    useFilmStore.getState().setPlaying(wasPlaying)
  }
}
