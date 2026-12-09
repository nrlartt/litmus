import type { SceneId, StoryJSON } from '@/src/story/types'

const MUTE_STORAGE_KEY = 'wp:muted:v1'

const MAJOR_PENTATONIC = [220, 246.94, 277.18, 329.63, 369.99, 440, 493.88, 554.37, 659.25]
const MINOR_PENTATONIC = [220, 261.63, 293.66, 329.63, 392.0, 440, 523.25, 587.33, 659.25]
const DORIAN_SCALE = [220, 246.94, 261.63, 293.66, 329.63, 369.99, 392.0, 440, 523.25]

export function getInitialMutedState(): boolean {
  if (typeof window === 'undefined') return true
  try {
    const raw = window.localStorage.getItem(MUTE_STORAGE_KEY)
    if (raw === '0' || raw === 'false') return false
    return true // Muted by default (§12.6)
  } catch {
    return true
  }
}

export function persistMutedState(muted: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0')
  } catch {
    // ignore storage errors
  }
}

/**
 * Deterministic scene-synced Web Audio / Tone.js soundtrack engine (§12.6).
 * Remains dormant until unmuted via user click (`Tone.start()`).
 */
export class WalletSoundEngine {
  private toneMod: typeof import('tone') | null = null
  private initialized = false
  private disposed = false
  private muted = true
  private story: StoryJSON
  private scale: number[]
  private bpm: number

  private limiter: import('tone').Limiter | null = null
  private padSynth: import('tone').PolySynth | null = null
  private arpSynth: import('tone').Synth | null = null
  private beltSynth: import('tone').MembraneSynth | null = null
  private bellSynth: import('tone').FMSynth | null = null
  private clickSynth: import('tone').NoiseSynth | null = null
  private oceanNoise: import('tone').Noise | null = null
  private oceanFilter: import('tone').Filter | null = null
  private oceanGain: import('tone').Gain | null = null
  private streamDest: MediaStreamAudioDestinationNode | null = null

  private lastSceneId: SceneId | null = null
  private lastBucket = -1
  private padActive = false

  constructor(story: StoryJSON) {
    this.story = story
    const txPerDay = Math.max(0, story.activity.txPerDay.raw ?? 1)
    this.bpm = Math.max(68, Math.min(124, Math.round(68 + 6 * Math.log2(1 + txPerDay))))

    const chg = story.totals.change30dPct.raw
    this.scale =
      chg === null
        ? DORIAN_SCALE
        : chg >= 0
          ? MAJOR_PENTATONIC
          : MINOR_PENTATONIC
  }

  public getTempoBpm(): number {
    return this.bpm
  }

  public async setMuted(muted: boolean): Promise<void> {
    this.muted = muted
    persistMutedState(muted)

    if (this.disposed) return
    if (!muted && !this.initialized) {
      await this.initGraph()
    }

    const Tone = this.toneMod
    if (!Tone || !this.initialized) return

    if (muted) {
      this.silenceTransientVoices()
      Tone.getDestination().mute = true
    } else {
      await Tone.start()
      Tone.getDestination().mute = false
    }
  }

  private async initGraph(): Promise<void> {
    if (this.initialized || this.disposed) return
    const Tone = await import('tone')
    if (this.disposed) return
    this.toneMod = Tone

    await Tone.start()
    Tone.getTransport().bpm.value = this.bpm
    Tone.getDestination().volume.value = -18
    Tone.getDestination().mute = this.muted

    const limiter = new Tone.Limiter(-1).toDestination()
    this.limiter = limiter

    this.padSynth = new Tone.PolySynth(Tone.AMSynth, {
      envelope: { attack: 0.9, decay: 0.4, sustain: 0.65, release: 1.8 },
    }).connect(limiter)
    this.padSynth.volume.value = -10

    this.arpSynth = new Tone.Synth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.02, decay: 0.25, sustain: 0.1, release: 0.4 },
    }).connect(limiter)
    this.arpSynth.volume.value = -8

    this.beltSynth = new Tone.MembraneSynth({
      octaves: 3,
      pitchDecay: 0.03,
    }).connect(limiter)
    this.beltSynth.volume.value = -12

    this.bellSynth = new Tone.FMSynth({
      modulationIndex: 4,
      envelope: { attack: 0.01, decay: 0.6, sustain: 0.1, release: 0.8 },
    }).connect(limiter)
    this.bellSynth.volume.value = -10

    this.clickSynth = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.002, decay: 0.035, sustain: 0, release: 0.01 },
    }).connect(limiter)
    this.clickSynth.volume.value = -16

    this.oceanGain = new Tone.Gain(0).connect(limiter)
    this.oceanFilter = new Tone.Filter(480, 'lowpass').connect(this.oceanGain)
    this.oceanNoise = new Tone.Noise('brown').connect(this.oceanFilter)
    this.oceanNoise.start()

    this.initialized = true
  }

  /**
   * Optional MediaStream audio output for MediaRecorder video fallback (§15.2).
   */
  public getAudioStream(): MediaStream | null {
    if (!this.toneMod || !this.limiter || this.muted) return null
    try {
      const ctx = this.toneMod.getContext().rawContext as AudioContext
      if (!ctx || typeof ctx.createMediaStreamDestination !== 'function') return null
      if (!this.streamDest) {
        this.streamDest = ctx.createMediaStreamDestination()
        this.toneMod.connect(this.limiter, this.streamDest)
      }
      return this.streamDest.stream
    } catch {
      return null
    }
  }

  private silenceTransientVoices(): void {
    try {
      if (this.oceanGain) this.oceanGain.gain.rampTo(0, 0.12)
      if (this.padSynth && this.padActive) {
        this.padSynth.releaseAll()
        this.padActive = false
      }
    } catch {
      // ignore synth cleanup errors
    }
  }

  public update(sceneId: SceneId, sceneLocalTime: number, playing: boolean): void {
    if (this.disposed || this.muted || !this.initialized) return

    if (!playing) {
      this.silenceTransientVoices()
      return
    }

    if (sceneId !== this.lastSceneId) {
      this.lastSceneId = sceneId
      this.lastBucket = -1
      this.onSceneEnter(sceneId)
    }

    // Scene-specific rhythmic / contour triggers
    if (sceneId === 'report') {
      const slideIdx = sceneLocalTime < 2.2 ? 0 : sceneLocalTime < 6.4 ? 1 : 2
      if (slideIdx !== this.lastBucket) {
        this.lastBucket = slideIdx
        if (slideIdx > 0) this.clickSynth?.triggerAttackRelease('32n')
      }
    } else if (sceneId === 'tower') {
      const pts = this.story.curve30d.points ?? []
      if (sceneLocalTime >= 1.5 && sceneLocalTime <= 5.5 && pts.length > 1) {
        const p = (sceneLocalTime - 1.5) / 4.0
        const idx = Math.min(pts.length - 1, Math.floor(p * 12))
        if (idx !== this.lastBucket) {
          this.lastBucket = idx
          const ptIdx = Math.min(pts.length - 1, Math.floor((idx / 12) * pts.length))
          const val = pts[ptIdx]?.usd ?? 0
          const minV = Math.min(...pts.map((d) => d.usd))
          const maxV = Math.max(...pts.map((d) => d.usd), minV + 1)
          const noteIdx = Math.min(
            this.scale.length - 1,
            Math.max(0, Math.floor(((val - minV) / (maxV - minV)) * (this.scale.length - 1))),
          )
          this.arpSynth?.triggerAttackRelease(this.scale[noteIdx], '16n')
        }
      }
    } else if (sceneId === 'boat') {
      const LFO = 0.35 + Math.sin(sceneLocalTime * 1.4) * 0.22
      this.oceanFilter?.frequency.rampTo(240 + LFO * 420, 0.08)
      this.oceanGain?.gain.rampTo(0.18, 0.25)
    } else if (sceneId === 'surface' || sceneId === 'deep') {
      this.oceanFilter?.frequency.rampTo(360, 0.2)
      this.oceanGain?.gain.rampTo(0.11, 0.2)
      const count = Math.min(8, Math.max(1, this.story.longTail.count))
      const bucket = Math.floor(sceneLocalTime / 0.85)
      if (sceneId === 'surface' && bucket > this.lastBucket && bucket < count) {
        this.lastBucket = bucket
        const freq = this.scale[bucket % this.scale.length]
        this.bellSynth?.triggerAttackRelease(freq, '8n')
      }
    } else if (sceneId === 'gauge') {
      const hitBucket = sceneLocalTime >= 3.6 ? 2 : sceneLocalTime >= 2.2 ? 1 : 0
      if (hitBucket !== this.lastBucket && hitBucket > 0) {
        this.lastBucket = hitBucket
        const freq = hitBucket === 1 ? this.scale[0] : this.scale[4]
        this.arpSynth?.triggerAttackRelease(freq, '8n')
      }
    } else if (sceneId === 'gears') {
      const txPerDay = Math.max(0, this.story.activity.txPerDay.raw ?? 0)
      if (txPerDay > 0) {
        const rateHz = Math.max(1.2, Math.min(5.0, 1.2 + Math.log10(1 + txPerDay) * 1.4))
        const bucket = Math.floor(sceneLocalTime * rateHz)
        if (bucket !== this.lastBucket) {
          this.lastBucket = bucket
          this.beltSynth?.triggerAttackRelease(bucket % 2 === 0 ? 'A2' : 'E2', '32n')
        }
      }
    } else if (sceneId === 'swarm') {
      const ringIdx = Math.floor((sceneLocalTime - 0.15) / 0.14)
      if (ringIdx >= 0 && ringIdx < this.story.rings.length && ringIdx !== this.lastBucket) {
        this.lastBucket = ringIdx
        const freq = this.scale[(this.scale.length - 1 - (ringIdx % this.scale.length))]
        this.bellSynth?.triggerAttackRelease(freq * 1.5, '16n')
      }
    } else if (sceneId === 'signature') {
      if (sceneLocalTime >= 2.4 && sceneLocalTime <= 5.4) {
        const charIdx = Math.floor((sceneLocalTime - 2.4) / 0.09)
        if (charIdx !== this.lastBucket) {
          this.lastBucket = charIdx
          this.clickSynth?.triggerAttackRelease('64n')
        }
      } else if (sceneLocalTime > 5.5 && this.lastBucket < 999) {
        this.lastBucket = 999
        this.padSynth?.triggerAttackRelease([this.scale[0], this.scale[2], this.scale[4]], '1n')
      }
    }
  }

  private onSceneEnter(sceneId: SceneId): void {
    if (!this.initialized) return
    const keepOcean = sceneId === 'boat' || sceneId === 'surface' || sceneId === 'deep'
    if (!keepOcean) {
      this.oceanGain?.gain.rampTo(0, 0.3)
    }

    if (sceneId === 'tower' || sceneId === 'boat') {
      if (!this.padActive) {
        this.padActive = true
        this.padSynth?.triggerAttackRelease([this.scale[0] * 0.5, this.scale[3] * 0.5], '4m')
      }
    } else if (this.padActive && sceneId !== 'surface' && sceneId !== 'deep') {
      this.padSynth?.releaseAll()
      this.padActive = false
    }
  }

  public dispose(): void {
    this.disposed = true
    try {
      this.silenceTransientVoices()
      this.oceanNoise?.stop()
      this.oceanNoise?.dispose()
      this.oceanFilter?.dispose()
      this.oceanGain?.dispose()
      this.padSynth?.dispose()
      this.arpSynth?.dispose()
      this.beltSynth?.dispose()
      this.bellSynth?.dispose()
      this.clickSynth?.dispose()
      this.limiter?.dispose()
    } catch {
      // ignore dispose race
    }
  }
}
