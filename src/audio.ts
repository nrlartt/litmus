/**
 * 10-Act procedural stereo Web Audio cinema score for Wallet Portrait.
 * Synchronizes synthwave PoH pulses, trading-floor candle chimes, God-Candle arpeggios,
 * nostalgic echo bells, abyssal tolls, ECG heartbeats, and stereo fork duels.
 */

type AudioCtx = AudioContext

const CHORD_TABLE: number[][] = [
  // 0. Breakout: Sterile -> Dsus2 open cosmos (D2, A2, E3, A3, F#4)
  [73.42, 110.0, 164.81, 220.0, 369.99],
  // 1. Genesis Highway: Em7 driving synthwave (E2, B2, D3, G3, B3)
  [82.41, 123.47, 146.83, 196.0, 246.94],
  // 2. Candlestick City: Gmaj7 trading metropolis (G2, D3, F#3, B3, D4)
  [98.0, 146.83, 185.0, 246.94, 293.66],
  // 3. Liquidity Galaxy: Fmaj9 cosmic orrery (F2, C3, G3, A3, E4)
  [87.31, 130.81, 196.0, 220.0, 329.63],
  // 4. The God Candle: G6/9 soaring ascent (G2, D3, A3, B3, E4)
  [98.0, 146.83, 220.0, 246.94, 329.63],
  // 5. After You Sold: Bm9 bittersweet echo (B1, F#2, D3, A3, C#4)
  [61.74, 92.5, 146.83, 220.0, 277.18],
  // 6. Rugpull Abyss: C# minor dark plunge (C#2, G#2, E3, G3, B3)
  [69.3, 103.83, 164.81, 196.0, 246.94],
  // 7. Trading Pulse: Am9 rhythmic ECG (A1, E2, B2, C4, G4)
  [55.0, 82.41, 123.47, 261.63, 392.0],
  // 8. The Fork: Em9 stereo duel (E2, B2, F#3, D4, G4)
  [82.41, 123.47, 185.0, 293.66, 392.0],
  // 9. Solana Totem: Grand resolving Dmaj9 (D2, A2, E3, F#3, C#4)
  [73.42, 110.0, 164.81, 185.0, 277.18],
]

function createPinkNoiseBuffer(ctx: AudioCtx, seconds = 3): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds)
  const buf = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buf.getChannelData(0)
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1
    b0 = 0.99886 * b0 + white * 0.0555179
    b1 = 0.99332 * b1 + white * 0.0750759
    b2 = 0.96900 * b2 + white * 0.1538520
    b3 = 0.86650 * b3 + white * 0.3104856
    b4 = 0.55000 * b4 + white * 0.5329522
    b5 = -0.7616 * b5 - white * 0.0168980
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.085
    b6 = white * 0.115926
  }
  return buf
}

export class CinemaAudio {
  private ctx: AudioCtx | null = null
  private masterGain: GainNode | null = null
  private dryGain: GainNode | null = null
  private filter: BiquadFilterNode | null = null

  private leftOscs: OscillatorNode[] = []
  private rightOscs: OscillatorNode[] = []
  private voiceGains: GainNode[] = []
  private subOsc: OscillatorNode | null = null
  private subGain: GainNode | null = null
  private arpOsc: OscillatorNode | null = null
  private arpGain: GainNode | null = null
  private arpPan: StereoPannerNode | null = null

  private noiseBuffer: AudioBuffer | null = null
  private windSource: AudioBufferSourceNode | null = null
  private windFilter: BiquadFilterNode | null = null
  private windGain: GainNode | null = null

  private muted: boolean
  private disposed = false
  private breakoutFired = false
  private apexFired = false
  private lastTickBucket = -1
  private lastDropBucket = -1
  private lastPulseBucket = -1
  private lastArpStep = -1

  constructor(reducedMotion = false) {
    this.muted = reducedMotion
  }

  private ensureContext(): AudioCtx | null {
    if (this.disposed || typeof window === 'undefined') return null
    if (this.ctx) return this.ctx
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    try {
      const ctx = new Ctor()
      const master = ctx.createGain()
      master.gain.value = 0.0001

      const compressor = ctx.createDynamicsCompressor()
      compressor.threshold.value = -14
      compressor.knee.value = 18
      compressor.ratio.value = 5
      compressor.attack.value = 0.01
      compressor.release.value = 0.22

      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 950
      filter.Q.value = 1.2

      const delayL = ctx.createDelay(1.0)
      delayL.delayTime.value = 0.31
      const delayR = ctx.createDelay(1.0)
      delayR.delayTime.value = 0.43
      const fbL = ctx.createGain()
      fbL.gain.value = 0.3
      const fbR = ctx.createGain()
      fbR.gain.value = 0.28
      const wetTone = ctx.createBiquadFilter()
      wetTone.type = 'lowpass'
      wetTone.frequency.value = 2100
      const wetGain = ctx.createGain()
      wetGain.gain.value = 0.26

      const panL = ctx.createStereoPanner()
      panL.pan.value = -0.6
      const panR = ctx.createStereoPanner()
      panR.pan.value = 0.6

      const dryGain = ctx.createGain()
      dryGain.gain.value = 0.88

      dryGain.connect(filter)
      dryGain.connect(delayL)
      dryGain.connect(delayR)
      delayL.connect(fbL)
      fbL.connect(delayR)
      delayR.connect(fbR)
      fbR.connect(delayL)
      delayL.connect(panL)
      delayR.connect(panR)
      panL.connect(wetTone)
      panR.connect(wetTone)
      wetTone.connect(wetGain)
      wetGain.connect(filter)

      filter.connect(compressor)
      compressor.connect(master)
      master.connect(ctx.destination)

      const types: OscillatorType[] = ['sawtooth', 'triangle', 'sawtooth', 'triangle', 'sine']
      for (let i = 0; i < 5; i++) {
        const oscL = ctx.createOscillator()
        const oscR = ctx.createOscillator()
        const pL = ctx.createStereoPanner()
        const pR = ctx.createStereoPanner()
        const vg = ctx.createGain()
        const width = i === 0 ? 0.22 : 0.45 + i * 0.08
        pL.pan.value = -width
        pR.pan.value = width
        oscL.type = types[i]
        oscR.type = types[i] === 'sawtooth' ? 'triangle' : types[i]
        oscL.frequency.value = CHORD_TABLE[0][i]
        oscR.frequency.value = CHORD_TABLE[0][i]
        oscL.detune.value = -6.5 + i * 1.1
        oscR.detune.value = 6.5 - i * 1.1
        vg.gain.value = 0.0
        oscL.connect(pL)
        oscR.connect(pR)
        pL.connect(vg)
        pR.connect(vg)
        vg.connect(dryGain)
        oscL.start()
        oscR.start()
        this.leftOscs.push(oscL)
        this.rightOscs.push(oscR)
        this.voiceGains.push(vg)
      }

      const subOsc = ctx.createOscillator()
      subOsc.type = 'sine'
      subOsc.frequency.value = 55
      const subGain = ctx.createGain()
      subGain.gain.value = 0.0
      subOsc.connect(subGain)
      subGain.connect(dryGain)
      subOsc.start()

      const arpOsc = ctx.createOscillator()
      arpOsc.type = 'triangle'
      arpOsc.frequency.value = 220
      const arpPan = ctx.createStereoPanner()
      arpPan.pan.value = 0
      const arpGain = ctx.createGain()
      arpGain.gain.value = 0.0
      arpOsc.connect(arpPan)
      arpPan.connect(arpGain)
      arpGain.connect(dryGain)
      arpOsc.start()

      const noiseBuf = createPinkNoiseBuffer(ctx, 3)
      const windSrc = ctx.createBufferSource()
      windSrc.buffer = noiseBuf
      windSrc.loop = true
      const windFilter = ctx.createBiquadFilter()
      windFilter.type = 'bandpass'
      windFilter.frequency.value = 420
      windFilter.Q.value = 1.4
      const windGain = ctx.createGain()
      windGain.gain.value = 0.0
      windSrc.connect(windFilter)
      windFilter.connect(windGain)
      windGain.connect(dryGain)
      windSrc.start()

      this.ctx = ctx
      this.masterGain = master
      this.dryGain = dryGain
      this.filter = filter
      this.subOsc = subOsc
      this.subGain = subGain
      this.arpOsc = arpOsc
      this.arpGain = arpGain
      this.arpPan = arpPan
      this.noiseBuffer = noiseBuf
      this.windSource = windSrc
      this.windFilter = windFilter
      this.windGain = windGain
      return ctx
    } catch {
      return null
    }
  }

  public unlock(): void {
    const ctx = this.ensureContext()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {})
    }
  }

  /** Tap the existing film mix for a local video export. */
  public recordingMix() {
    const ctx = this.ensureContext()
    const master = this.masterGain
    if (!ctx || !master) return null
    const dest = ctx.createMediaStreamDestination()
    master.connect(dest)
    return {stream: dest.stream, release: () => master.disconnect(dest)}
  }

  public isMuted(): boolean {
    return this.muted
  }

  public setMuted(muted: boolean): void {
    this.muted = muted
    if (!muted) this.unlock()
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime
      this.masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.44, now, 0.08)
    }
  }

  public pause(): void {
    if (!this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    this.masterGain.gain.setTargetAtTime(0.0001, now, 0.08)
    if (this.arpGain) this.arpGain.gain.setTargetAtTime(0.0001, now, 0.05)
    if (this.windGain) this.windGain.gain.setTargetAtTime(0.0001, now, 0.08)
  }

  public resetTriggers(globalProgress: number): void {
    const ch = Math.min(9, Math.max(0, Math.floor(globalProgress * 10)))
    const t = globalProgress * 10 - ch
    this.breakoutFired = ch > 0 || t >= 0.3
    this.apexFired = ch > 4 || (ch === 4 && t >= 0.78)
    this.lastTickBucket = -1
    this.lastDropBucket = -1
    this.lastPulseBucket = -1
    this.lastArpStep = -1
  }

  public update(globalProgress: number, playing: boolean): void {
    if (this.disposed) return
    if (!playing || this.muted) {
      this.pause()
      return
    }
    const ctx = this.ensureContext()
    if (
      !ctx ||
      !this.masterGain ||
      !this.filter ||
      !this.subOsc ||
      !this.subGain ||
      !this.arpOsc ||
      !this.arpGain ||
      !this.arpPan ||
      !this.windFilter ||
      !this.windGain
    ) {
      return
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {})
    }

    const now = ctx.currentTime
    const p = Math.min(0.9999, Math.max(0, globalProgress))
    const sceneFloat = p * 10
    const scene = Math.min(9, Math.floor(sceneFloat))
    const t = sceneFloat - scene

    this.masterGain.gain.setTargetAtTime(0.44, now, 0.1)

    // Scene 0: Corporate clockwork ticks -> Breakout BRAAAM
    if (scene === 0) {
      if (t < 0.22) {
        this.breakoutFired = false
        const tickBucket = Math.floor(t * 36)
        if (tickBucket !== this.lastTickBucket) {
          this.lastTickBucket = tickBucket
          this.triggerCorporateTick(tickBucket % 4 === 0)
        }
      } else if (!this.breakoutFired && t >= 0.24 && t < 0.42) {
        this.breakoutFired = true
        this.triggerBreakoutBraaam()
      }
    } else {
      this.breakoutFired = true
    }

    // Scene 4: God Candle apex shimmer bloom
    if (scene === 4) {
      if (t < 0.5) {
        this.apexFired = false
      } else if (!this.apexFired && t >= 0.72 && t < 0.88) {
        this.apexFired = true
        this.triggerApexShimmer()
      }
    }

    // Morph harmonic pad chords across all 10 acts
    const chordA = CHORD_TABLE[scene]
    const chordB = CHORD_TABLE[Math.min(9, scene + 1)]
    const blend = t > 0.78 ? (t - 0.78) / 0.22 : 0

    for (let i = 0; i < this.leftOscs.length; i++) {
      const freq = chordA[i] * (1 - blend) + chordB[i] * blend
      this.leftOscs[i].frequency.setTargetAtTime(freq, now, 0.16)
      this.rightOscs[i].frequency.setTargetAtTime(freq, now, 0.16)

      let gain = i === 0 ? 0.085 : i < 3 ? 0.055 : 0.036
      if (scene === 0 && t < 0.24) {
        gain = i === 1 ? 0.022 : 0.002
      } else if (scene === 6) {
        gain = i < 2 ? 0.095 : 0.026
      } else if (scene === 9) {
        gain = i === 0 ? 0.11 : 0.068
      }
      this.voiceGains[i].gain.setTargetAtTime(gain, now, 0.14)
    }

    // Filter envelope across 10 scenes
    let targetCutoff = 1550
    if (scene === 0) targetCutoff = t < 0.24 ? 260 : 620 + t * 2800
    else if (scene === 1) targetCutoff = 1800 + Math.sin(t * Math.PI) * 1200
    else if (scene === 2) targetCutoff = 1600 + Math.sin(t * Math.PI * 2) * 700
    else if (scene === 3) targetCutoff = 1450 + Math.sin(t * Math.PI) * 900
    else if (scene === 4) targetCutoff = 1250 + t * 3200
    else if (scene === 5) targetCutoff = 1100 + Math.sin(t * Math.PI) * 550
    else if (scene === 6) targetCutoff = 420 + Math.sin(t * Math.PI) * 280
    else if (scene === 7) targetCutoff = 1300 + Math.sin(t * Math.PI * 4) * 500
    else if (scene === 8) targetCutoff = 1350 + t * 1600
    else targetCutoff = 2000 + Math.sin(t * Math.PI * 0.5) * 900
    this.filter.frequency.setTargetAtTime(targetCutoff, now, 0.14)

    // Sub bass
    this.subOsc.frequency.setTargetAtTime(chordA[0] * 0.5, now, 0.18)
    const subLevel = scene === 0 && t < 0.24 ? 0.02 : scene === 6 ? 0.24 : 0.17
    this.subGain.gain.setTargetAtTime(subLevel, now, 0.15)

    // Atmospheric pink-noise wind bed (rises in PoH warp & God Candle cloud breakthrough)
    const windLevel =
      scene === 1
        ? 0.045
        : scene === 4
          ? 0.035 + 0.065 * Math.sin(t * Math.PI)
          : 0.012
    this.windFilter.frequency.setTargetAtTime(scene === 4 ? 380 + t * 900 : 420, now, 0.18)
    this.windGain.gain.setTargetAtTime(windLevel, now, 0.18)

    // Scene-specific rhythmic / melodic motifs
    if (scene === 1) {
      // Scene 1: Driving 16th-note PoH synthwave pulse
      const step = Math.floor(t * 24)
      if (step !== this.lastArpStep) {
        this.lastArpStep = step
        const note = chordA[step % 3] * (step % 4 === 0 ? 1 : 2)
        this.arpPan.pan.setTargetAtTime(step % 2 === 0 ? -0.35 : 0.35, now, 0.02)
        this.arpOsc.frequency.setTargetAtTime(note, now, 0.02)
        this.arpGain.gain.setValueAtTime(0.001, now)
        this.arpGain.gain.linearRampToValueAtTime(0.055, now + 0.015)
        this.arpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18)
      }
    } else if (scene === 2) {
      // Scene 2: Candlestick City alternating emerald chime / crimson sub-thud
      const step = Math.floor(t * 14)
      if (step !== this.lastArpStep) {
        this.lastArpStep = step
        const isGreen = step % 3 !== 2
        if (isGreen) {
          this.triggerSoftPluck(chordA[(step % 3) + 2] * 2, 0.06, 0.28, (step % 2 === 0 ? -1 : 1) * 0.45)
        } else {
          this.triggerHollowToll(115)
        }
      }
      this.arpGain.gain.setTargetAtTime(0.0001, now, 0.08)
    } else if (scene === 3) {
      // Scene 3: Liquidity Galaxy orbital plucks
      const pulseBucket = Math.floor(t * 10)
      if (pulseBucket !== this.lastPulseBucket) {
        this.lastPulseBucket = pulseBucket
        this.triggerSoftPluck(chordA[(pulseBucket % 4) + 1] * 2, 0.055, 0.34, pulseBucket % 2 === 0 ? -0.55 : 0.55)
      }
      this.arpGain.gain.setTargetAtTime(0.0001, now, 0.08)
    } else if (scene === 4) {
      // Scene 4: God Candle accelerating ascending stereo ping-pong arpeggiator
      const step = Math.floor(t * 16)
      if (step !== this.lastArpStep) {
        this.lastArpStep = step
        const arpNote = chordA[step % chordA.length] * (1 + Math.floor(step / 5) * 0.5)
        this.arpPan.pan.setTargetAtTime(step % 2 === 0 ? -0.52 : 0.52, now, 0.02)
        this.arpOsc.frequency.setTargetAtTime(arpNote, now, 0.025)
        this.arpGain.gain.setValueAtTime(0.001, now)
        this.arpGain.gain.linearRampToValueAtTime(0.075, now + 0.02)
        this.arpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28)
      }
    } else if (scene === 5) {
      // Scene 5: After You Sold poignant high-register glass echo bells
      const pulseBucket = Math.floor(t * 7)
      if (pulseBucket !== this.lastPulseBucket) {
        this.lastPulseBucket = pulseBucket
        this.triggerSoftPluck(chordA[(pulseBucket % 3) + 2] * 2.5, 0.065, 0.65, (pulseBucket % 2 === 0 ? -1 : 1) * 0.62)
      }
      this.arpGain.gain.setTargetAtTime(0.0001, now, 0.08)
    } else if (scene === 6) {
      // Scene 6: Rugpull Abyss resonant tolls
      const dropBucket = Math.floor(t * 6)
      if (dropBucket !== this.lastDropBucket) {
        this.lastDropBucket = dropBucket
        this.triggerHollowToll(160 - dropBucket * 14)
      }
      this.arpGain.gain.setTargetAtTime(0.0001, now, 0.08)
    } else if (scene === 7) {
      // Scene 7: Trading Pulse rhythmic ECG heartbeat + synth blip
      const beat = Math.floor(t * 12)
      if (beat !== this.lastPulseBucket) {
        this.lastPulseBucket = beat
        if (beat % 2 === 0) this.triggerHollowToll(78)
        else this.triggerSoftPluck(chordA[3] * 2, 0.05, 0.14, 0)
      }
      this.arpGain.gain.setTargetAtTime(0.0001, now, 0.08)
    } else if (scene === 8) {
      // Scene 8: The Fork interlocking L/R dual trajectories
      const step = Math.floor(t * 14)
      if (step !== this.lastArpStep) {
        this.lastArpStep = step
        const isLeft = step % 2 === 0
        const note = isLeft ? chordA[2] * 2 : chordA[4] * 1.5
        this.arpPan.pan.setTargetAtTime(isLeft ? -0.68 : 0.68, now, 0.02)
        this.arpOsc.frequency.setTargetAtTime(note, now, 0.025)
        this.arpGain.gain.setValueAtTime(0.001, now)
        this.arpGain.gain.linearRampToValueAtTime(0.055, now + 0.02)
        this.arpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25)
      }
    } else {
      this.arpGain.gain.setTargetAtTime(0.0001, now, 0.08)
    }
  }

  public triggerStep(): void {
    if (this.muted || this.disposed) return
    this.unlock()
    const ctx = this.ctx
    const dry = this.dryGain
    if (!ctx || !dry || ctx.state !== 'running') return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(580, now)
    osc.frequency.exponentialRampToValueAtTime(1020, now + 0.07)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(0.09, now + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16)
    osc.connect(g)
    g.connect(dry)
    osc.start(now)
    osc.stop(now + 0.18)
  }

  private triggerCorporateTick(accent: boolean): void {
    const ctx = this.ctx
    const dry = this.dryGain
    if (!ctx || !dry) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(accent ? 1240 : 920, now)
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.028)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(accent ? 0.065 : 0.035, now + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045)
    osc.connect(g)
    g.connect(dry)
    osc.start(now)
    osc.stop(now + 0.055)
  }

  private triggerBreakoutBraaam(): void {
    const ctx = this.ctx
    const dry = this.dryGain
    if (!ctx || !dry) return
    const now = ctx.currentTime

    const sub = ctx.createOscillator()
    const subG = ctx.createGain()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(110, now)
    sub.frequency.exponentialRampToValueAtTime(26, now + 1.15)
    subG.gain.setValueAtTime(0.001, now)
    subG.gain.linearRampToValueAtTime(0.55, now + 0.025)
    subG.gain.exponentialRampToValueAtTime(0.0001, now + 1.5)
    sub.connect(subG)
    subG.connect(dry)
    sub.start(now)
    sub.stop(now + 1.55)

    ;[-7, 0, 7].forEach(detune => {
      const brass = ctx.createOscillator()
      const bf = ctx.createBiquadFilter()
      const bg = ctx.createGain()
      brass.type = 'sawtooth'
      brass.frequency.setValueAtTime(55, now)
      brass.detune.setValueAtTime(detune, now)
      bf.type = 'lowpass'
      bf.frequency.setValueAtTime(180, now)
      bf.frequency.exponentialRampToValueAtTime(1450, now + 0.18)
      bf.frequency.exponentialRampToValueAtTime(280, now + 1.35)
      bg.gain.setValueAtTime(0.0001, now)
      bg.gain.linearRampToValueAtTime(0.11, now + 0.06)
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 1.4)
      brass.connect(bf)
      bf.connect(bg)
      bg.connect(dry)
      brass.start(now)
      brass.stop(now + 1.45)
    })

    if (this.noiseBuffer) {
      const nSrc = ctx.createBufferSource()
      nSrc.buffer = this.noiseBuffer
      const nf = ctx.createBiquadFilter()
      nf.type = 'highpass'
      nf.frequency.setValueAtTime(1600, now)
      const ng = ctx.createGain()
      ng.gain.setValueAtTime(0.001, now)
      ng.gain.linearRampToValueAtTime(0.28, now + 0.015)
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.55)
      nSrc.connect(nf)
      nf.connect(ng)
      ng.connect(dry)
      nSrc.start(now)
      nSrc.stop(now + 0.6)
    }

    const chimes = [880, 1174.66, 1479.98, 1760, 2349.32, 2959.96]
    chimes.forEach((f, idx) => {
      const osc = ctx.createOscillator()
      const pan = ctx.createStereoPanner()
      const g = ctx.createGain()
      const start = now + idx * 0.036
      pan.pan.value = (idx % 2 === 0 ? -1 : 1) * (0.3 + idx * 0.1)
      osc.type = 'sine'
      osc.frequency.setValueAtTime(f, start)
      g.gain.setValueAtTime(0.0001, start)
      g.gain.linearRampToValueAtTime(0.085 / (1 + idx * 0.2), start + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.9)
      osc.connect(pan)
      pan.connect(g)
      g.connect(dry)
      osc.start(start)
      osc.stop(start + 0.95)
    })
  }

  private triggerApexShimmer(): void {
    const ctx = this.ctx
    const dry = this.dryGain
    if (!ctx || !dry) return
    const now = ctx.currentTime
    ;[587.33, 880, 1174.66, 1760].forEach((f, idx) => {
      const osc = ctx.createOscillator()
      const pan = ctx.createStereoPanner()
      const g = ctx.createGain()
      const start = now + idx * 0.045
      pan.pan.value = (idx - 1.5) * 0.4
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(f, start)
      g.gain.setValueAtTime(0.0001, start)
      g.gain.linearRampToValueAtTime(0.07, start + 0.04)
      g.gain.exponentialRampToValueAtTime(0.0001, start + 1.35)
      osc.connect(pan)
      pan.connect(g)
      g.connect(dry)
      osc.start(start)
      osc.stop(start + 1.4)
    })
  }

  private triggerSoftPluck(freq: number, peak: number, dur: number, panPos = 0): void {
    const ctx = this.ctx
    const dry = this.dryGain
    if (!ctx || !dry) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const pan = ctx.createStereoPanner()
    const g = ctx.createGain()
    pan.pan.value = panPos
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, now)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(peak, now + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur)
    osc.connect(pan)
    pan.connect(g)
    g.connect(dry)
    osc.start(now)
    osc.stop(now + dur + 0.04)
  }

  private triggerHollowToll(freq: number): void {
    const ctx = this.ctx
    const dry = this.dryGain
    if (!ctx || !dry) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq * 1.45, now)
    osc.frequency.exponentialRampToValueAtTime(Math.max(42, freq * 0.62), now + 0.55)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(0.11, now + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72)
    osc.connect(g)
    g.connect(dry)
    osc.start(now)
    osc.stop(now + 0.76)
  }

  public dispose(): void {
    if (this.disposed) return
    this.disposed = true
    try {
      for (const osc of this.leftOscs) osc.stop()
      for (const osc of this.rightOscs) osc.stop()
      this.subOsc?.stop()
      this.arpOsc?.stop()
      this.windSource?.stop()
      void this.ctx?.close()
    } catch {
      // Ignore cleanup errors on closed context
    }
    this.leftOscs = []
    this.rightOscs = []
    this.voiceGains = []
    this.ctx = null
  }
}
