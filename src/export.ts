import type { makeFilm } from './film'
import { CinemaAudio } from './audio'
import { SCENE_SEC } from './timeline'

type Film = ReturnType<typeof makeFilm>

export const dimensions = { '9:16': [1080, 1920], '1:1': [1080, 1080], '16:9': [1920, 1080] } as const

export async function output(
  film: Film,
  ratio: keyof typeof dimensions,
  video: boolean,
  onProgress: (n: number) => void,
  withSound = true,
  signal?: AbortSignal,
  sampleLabel = '',
) {
  await film.ready
  signal?.throwIfAborted()
  const c = document.createElement('canvas')
  ;[c.width, c.height] = dimensions[ratio]
  const ctx = c.getContext('2d', { alpha: false, willReadFrequently: true })!
  const draw = (scene:number,t:number,reduced=false) => {
    film.draw(ctx,c.width,c.height,scene,t,reduced)
    if(sampleLabel){
      const size=Math.max(18,Math.round(Math.min(c.width,c.height)/48)),pad=size*.7
      ctx.save();ctx.font=size+'px "IBM Plex Mono",monospace';ctx.textAlign='left';ctx.textBaseline='middle'
      const width=ctx.measureText(sampleLabel).width+pad*2
      ctx.fillStyle='rgba(8,10,17,.88)';ctx.fillRect(pad,pad,width,size+pad)
      ctx.fillStyle='#f4dac8';ctx.fillText(sampleLabel,pad*2,pad+(size+pad)/2);ctx.restore()
    }
  }

  function still() {
    draw(film.sceneCount - 1, 0.98, false)
    return new Promise<Blob>((resolve, reject) =>
      c.toBlob(b => (b ? resolve(b) : reject(new Error('export'))), 'image/png'),
    )
  }

  if (!video || !('MediaRecorder' in window) || !c.captureStream) return still()
  const mime = [
    ...(withSound ? ['video/mp4;codecs=avc1.640028,mp4a.40.2'] : []),
    'video/mp4;codecs=avc1.640028',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ].find(t => MediaRecorder.isTypeSupported(t))
  if (!mime) return still()

  let stream: MediaStream | undefined
  const duration = film.sceneCount * SCENE_SEC * 1000
  const score = withSound ? new CinemaAudio(false) : null
  const mix = score?.recordingMix()
  try {
    draw(0, 0)
    stream = c.captureStream(0)
    const videoTrack = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack
    // Explicit frames keep offscreen capture independent of document paint scheduling.
    const captureFrame = () => {
      ctx.getImageData(0,0,1,1)
      videoTrack.requestFrame()
    }
    if (mix) for (const track of mix.stream.getAudioTracks()) stream.addTrack(track)
    score?.unlock()
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 14000000 })
    const chunks: BlobPart[] = []
    await new Promise<void>((resolve, reject) => {
      let animation = 0
      const abort = () => {
        cancelAnimationFrame(animation)
        clearTimeout(timer)
        if (rec.state === 'recording') rec.stop()
        reject(new DOMException('Export cancelled', 'AbortError'))
      }
      const cleanup = () => {
        clearTimeout(timer)
        cancelAnimationFrame(animation)
        signal?.removeEventListener('abort',abort)
      }
      const timer = window.setTimeout(() => {
        cleanup()
        if (rec.state === 'recording') rec.stop()
        reject(new Error('timeout'))
      }, duration + 15000)
      rec.ondataavailable = e => {
        if (e.data.size) chunks.push(e.data)
      }
      rec.onerror = () => {
        cleanup()
        reject(new Error('record'))
      }
      rec.onstop = () => {
        cleanup()
        resolve()
      }
      rec.start(500)
      captureFrame()
      signal?.addEventListener('abort',abort,{once:true})
      if (signal?.aborted) { abort(); return }
      const start = performance.now()
      let lastFrame = -Infinity
      const tick = () => {
        const elapsed = Math.min(duration, performance.now() - start)
        if(elapsed < duration && elapsed-lastFrame < 1000/30){animation=requestAnimationFrame(tick);return}
        lastFrame=elapsed
        const phase = elapsed / (SCENE_SEC * 1000)
        const scene = Math.min(film.sceneCount - 1, Math.floor(phase))
        draw(scene, Math.min(1, phase - scene))
        captureFrame()
        score?.update(elapsed / duration, true)
        onProgress(Math.floor(elapsed / duration * 100))
        // Let the canvas track deliver the final card before stopping the encoder.
        if (elapsed >= duration) window.setTimeout(() => { if(rec.state==='recording')rec.stop() },150)
        else animation = requestAnimationFrame(tick)
      }
      tick()
    })
    if (!chunks.length) throw Error('empty')
    return new Blob(chunks, { type: rec.mimeType })
  } catch (e) {
    if (signal?.aborted || (e as Error).name === 'AbortError') throw e
    return still()
  } finally {
    mix?.release()
    score?.dispose()
    stream?.getTracks().forEach(t => t.stop())
  }
}
