/**
 * 13-Act procedural stereo Web Audio cinema score for Wallet Portrait.
 * Synchronizes mechanical slide-typing clicks, kinetic brass stabs, orbital sub-lifts,
 * underwater chain-snap booms, 30-step domino thuds, cosmic arches, solar drones,
 * desktop Undo chimes, paper-curtain rips, and the final 1-degree resolving chord.
 */

type AudioCtx = AudioContext

const CHORD_TABLE: number[][] = [
  // 0. Office Rewrite -> Kinetic Explosion (Dsus2 -> D5 power)
  [73.42, 110.0, 146.83, 220.0, 293.66],
  // 1. Orbital Paper Chart: Soaring Lydian lift (G2, D3, A3, B3, F#4)
  [98.0, 146.83, 220.0, 246.94, 369.99],
  // 2. The Anchor (Underwater -> Chain Snap): Deep C#m7 -> release
  [69.3, 103.83, 164.81, 196.0, 246.94],
  // 3. The Loop & Candlestick Skyline: Kinetic Bm7 clockwork (B1, F#2, D3, A3, C#4)
  [61.74, 92.5, 146.83, 220.0, 277.18],
  // 4. A Country of Them (Validator Megacity): Shimmering C6/9 (C2, G2, D3, E3, A3)
  [65.41, 98.0, 146.83, 164.81, 220.0],
  // 5. Thirty Steps (Daylight City Monolith): Warm Golden Fmaj9 (F2, C3, G3, A3, E4)
  [87.31, 130.81, 196.0, 220.0, 329.63],
  // 6. Time Warp (Warping Calendar): Tactile Am11 pulse (A2, E3, G3, C4, D4)
  [110.0, 164.81, 196.0, 261.63, 293.66],
  // 7. How Far You See (Nested Cosmic Stone Arches): Warm mysterious Em9 (E2, B2, F#3, G3, D4)
  [82.41, 123.47, 185.0, 196.0, 293.66],
  // 8. Select All (Solana Star & Dyson Swarm): Colossal Dmaj7#11 (D2, A2, F#3, G#3, C#4)
  [73.42, 110.0, 185.0, 207.65, 277.18],
  // 9. One Degree & No Undo: Suspended space tension Asus4 (A1, E2, A2, D3, E4)
  [55.0, 82.41, 110.0, 146.83, 329.63],
  // 10. Two Realities Split Wipe: Radiant Gmaj9 pastoral triumph (G2, D3, F#3, A3, B3)
  [98.0, 146.83, 185.0, 220.0, 246.94],
  // 11. You Are Here (Exponential Pile & Monument): Ethereal Emaj9 (E2, B2, G#3, B3, F#4)
  [82.41, 123.47, 207.65, 246.94, 369.99],
  // 12. Any Questions? (Final 1° Tilted Slide): Warm resolving Dadd9 (D2, A2, E3, F#3, D4)
  [73.42, 110.0, 164.81, 185.0, 293.66],
]

import {SCENE_COUNT as ACT_COUNT,DURATION_SEC as TOTAL_SEC} from './timeline'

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

  private stabStep = -1
  private chainSnapped = false
  private marqueeSnapped = false
  private undoChimed = false
  private wipeWhooshed = false
  private tiltChimed = false
  private lastTransAct = -1
  private lastTypeTick = -1
  private lastPulseBucket = -1
  private lastDominoStep = -1

  constructor(reducedMotion = false) {
    this.muted = reducedMotion
  }

  public isMuted(): boolean {
    return this.muted
  }

  public setMuted(mute: boolean): void {
    this.muted = mute
    if (!this.ctx || !this.masterGain) return
    const now = this.ctx.currentTime
    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.34, now, 0.08)
  }

  public unlock(): void {
    if (this.disposed) return
    if (!this.ctx) this.buildGraph()
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
  }

  public recordingMix(): { stream: MediaStream; release: () => void } | null {
    if (this.disposed) return null
    if (!this.ctx) this.buildGraph()
    if (!this.ctx || !this.masterGain || !this.ctx.createMediaStreamDestination) return null
    const dest = this.ctx.createMediaStreamDestination()
    this.masterGain.connect(dest)
    return {
      stream: dest.stream,
      release: () => {
        try {
          this.masterGain?.disconnect(dest)
        } catch {
          // ignore
        }
      },
    }
  }

  private buildGraph(): void {
    const Ctor =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return
    try {
      const ctx = new Ctor()
      this.ctx = ctx

      const master = ctx.createGain()
      master.gain.value = 0
      master.connect(ctx.destination)
      this.masterGain = master

      const dry = ctx.createGain()
      dry.gain.value = 0.85
      dry.connect(master)
      this.dryGain = dry

      const delayL = ctx.createDelay(1.0)
      const delayR = ctx.createDelay(1.0)
      delayL.delayTime.value = 0.28
      delayR.delayTime.value = 0.42
      const fbL = ctx.createGain()
      const fbR = ctx.createGain()
      fbL.gain.value = 0.3
      fbR.gain.value = 0.28
      const damp = ctx.createBiquadFilter()
      damp.type = 'lowpass'
      damp.frequency.value = 2100

      const wetPanL = ctx.createStereoPanner()
      const wetPanR = ctx.createStereoPanner()
      wetPanL.pan.value = -0.65
      wetPanR.pan.value = 0.65
      const wetGain = ctx.createGain()
      wetGain.gain.value = 0.32

      delayL.connect(damp)
      damp.connect(fbL)
      fbL.connect(delayR)
      delayR.connect(fbR)
      fbR.connect(delayL)
      delayL.connect(wetPanL)
      delayR.connect(wetPanR)
      wetPanL.connect(wetGain)
      wetPanR.connect(wetGain)
      wetGain.connect(master)

      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 950
      filter.Q.value = 0.7
      filter.connect(dry)
      filter.connect(delayL)
      this.filter = filter

      const baseChord = CHORD_TABLE[0]
      const spreads = [-0.55, 0.55, -0.35, 0.35, 0.0]
      baseChord.forEach((freq, idx) => {
        const vGain = ctx.createGain()
        vGain.gain.value = idx === 0 ? 0.18 : 0.085
        vGain.connect(filter)
        this.voiceGains.push(vGain)

        const panL = ctx.createStereoPanner()
        const panR = ctx.createStereoPanner()
        panL.pan.value = spreads[idx] - 0.15
        panR.pan.value = spreads[idx] + 0.15
        panL.connect(vGain)
        panR.connect(vGain)

        const oscL = ctx.createOscillator()
        const oscR = ctx.createOscillator()
        oscL.type = idx < 2 ? 'sawtooth' : 'triangle'
        oscR.type = idx % 2 === 0 ? 'triangle' : 'sine'
        oscL.frequency.value = freq
        oscR.frequency.value = freq
        oscL.detune.value = -5 - idx
        oscR.detune.value = 5 + idx
        oscL.connect(panL)
        oscR.connect(panR)
        oscL.start()
        oscR.start()
        this.leftOscs.push(oscL)
        this.rightOscs.push(oscR)
      })

      const sub = ctx.createOscillator()
      const subG = ctx.createGain()
      sub.type = 'sine'
      sub.frequency.value = baseChord[0] * 0.5
      subG.gain.value = 0.24
      sub.connect(subG)
      subG.connect(dry)
      sub.start()
      this.subOsc = sub
      this.subGain = subG

      const arp = ctx.createOscillator()
      const arpG = ctx.createGain()
      const arpP = ctx.createStereoPanner()
      arp.type = 'triangle'
      arp.frequency.value = 440
      arpG.gain.value = 0
      arp.connect(arpG)
      arpG.connect(arpP)
      arpP.connect(filter)
      arp.start()
      this.arpOsc = arp
      this.arpGain = arpG
      this.arpPan = arpP

      this.noiseBuffer = createPinkNoiseBuffer(ctx, 3)
      const wind = ctx.createBufferSource()
      wind.buffer = this.noiseBuffer
      wind.loop = true
      const wFilter = ctx.createBiquadFilter()
      wFilter.type = 'bandpass'
      wFilter.frequency.value = 420
      wFilter.Q.value = 1.2
      const wGain = ctx.createGain()
      wGain.gain.value = 0
      wind.connect(wFilter)
      wFilter.connect(wGain)
      wGain.connect(dry)
      wind.start()
      this.windSource = wind
      this.windFilter = wFilter
      this.windGain = wGain
    } catch {
      this.ctx = null
    }
  }

  public resetTriggers(progress = 0): void {
    const actFloat = progress * ACT_COUNT
    this.stabStep = progress > 0.08 ? 4 : -1
    this.chainSnapped = actFloat > 2.56
    this.marqueeSnapped = actFloat > 8.34
    this.undoChimed = actFloat > 9.46
    this.wipeWhooshed = actFloat > 10.16
    this.tiltChimed = actFloat > 12.84
    this.lastTransAct = Math.floor(actFloat) - 1
    this.lastTypeTick = -1
    this.lastPulseBucket = -1
    this.lastDominoStep = -1
  }

  public update(progress: number, playing: boolean): void {
    if (this.disposed || !this.ctx || !this.masterGain || !this.filter) return
    const now = this.ctx.currentTime

    if (!playing || this.muted) {
      this.masterGain.gain.setTargetAtTime(0, now, 0.08)
      return
    }

    const p = Math.max(0, Math.min(0.9999, progress))
    const actFloat = p * ACT_COUNT
    const act = Math.min(ACT_COUNT - 1, Math.floor(actFloat))
    const t = actFloat - act
    const sec = p * TOTAL_SEC

    // Quiet room during pure PowerPoint typing acts (Scene 0 before 0.54, Scene 12)
    const quietSlide = (act === 0 && t < 0.54) || (act === 12 && t < 0.84)
    this.masterGain.gain.setTargetAtTime(quietSlide ? 0.14 : 0.34, now, 0.12)

    const chordA = CHORD_TABLE[act]
    const chordB = CHORD_TABLE[Math.min(ACT_COUNT - 1, act + 1)]
    const blend = t > 0.78 ? (t - 0.78) / 0.22 : 0

    for (let i = 0; i < this.leftOscs.length; i++) {
      const targetFreq = chordA[i] + (chordB[i] - chordA[i]) * blend
      this.leftOscs[i].frequency.setTargetAtTime(targetFreq, now, 0.14)
      this.rightOscs[i].frequency.setTargetAtTime(targetFreq, now, 0.14)
      this.voiceGains[i].gain.setTargetAtTime(quietSlide ? 0.015 : i === 0 ? 0.16 : 0.08, now, 0.14)
    }

    if (this.subOsc && this.subGain) {
      const subTarget = (chordA[0] + (chordB[0] - chordA[0]) * blend) * 0.5
      this.subOsc.frequency.setTargetAtTime(subTarget, now, 0.16)
      this.subGain.gain.setTargetAtTime(quietSlide ? 0.02 : act === 1 || act === 8 ? 0.32 : 0.22, now, 0.15)
    }

    // Dynamic filter brightness by biome
    let cutoff = 1200
    if (quietSlide) cutoff = 380
    else if (act === 1) cutoff = 900 + t * 2400
    else if (act === 2) cutoff = t < 0.56 ? 520 : 1850
    else if (act === 5 || act === 10) cutoff = 2600
    else if (act === 8) cutoff = 2200
    this.filter.frequency.setTargetAtTime(cutoff, now, 0.14)

    // Atmospheric wind / ocean surf / solar roar
    if (this.windGain && this.windFilter) {
      let wVol = 0.02
      let wFreq = 450
      if (act === 1) { wVol = 0.08; wFreq = 880 }
      else if (act === 2) { wVol = 0.11; wFreq = t < 0.56 ? 260 : 620 }
      else if (act === 8) { wVol = 0.09; wFreq = 320 }
      else if (act === 10) { wVol = 0.06; wFreq = 720 }
      else if (quietSlide) { wVol = 0.0 }
      this.windGain.gain.setTargetAtTime(wVol, now, 0.16)
      this.windFilter.frequency.setTargetAtTime(wFreq, now, 0.16)
    }

    // Scene 0 & Scene 12: Crisp mechanical keyboard typing clicks during self-editing slide text!
    if ((act === 0 && t >= 0.18 && t < 0.50) || (act === 12 && t >= 0.20 && t < 0.78)) {
      const tickBucket = Math.floor(sec * 13)
      if (tickBucket !== this.lastTypeTick) {
        this.lastTypeTick = tickBucket
        this.fireKeyClick(850 + (tickBucket % 5) * 110)
      }
    }

    // Scene 0 (0.54 .. 0.74): 4 rapid kinetic typography brass/bass stabs!
    if (act === 0 && t >= 0.54) {
      const sIdx = t < 0.60 ? 0 : t < 0.66 ? 1 : t < 0.72 ? 2 : 3
      if (sIdx > this.stabStep) {
        this.stabStep = sIdx
        this.fireKineticStab(110 * Math.pow(1.25, sIdx))
      }
    }

    // Physical Transition SFX at t >= 0.85
    if (act < ACT_COUNT - 1 && t >= 0.85 && this.lastTransAct !== act) {
      this.lastTransAct = act
      if (act === 4) {
        for (let k = 0; k < 6; k++) {
          window.setTimeout(() => this.fireKeyClick(720 + k * 90), k * 75)
        }
      } else if (act === 5) {
        this.fireDominoThud(68, 0.24)
      } else if (act === 9) {
        this.fireCurtainWhoosh()
      } else {
        this.pingArp(chordB[2] * 2, 0, 0.06)
      }
    }

    // Scene 3 ('loop') & Scene 4 ('swarm') & Scene 7 ('lamp'): Stereo melodic pulses
    if (act === 3 || act === 4 || act === 7) {
      const rate = act === 4 ? 8 : 5
      const bucket = Math.floor(sec * rate)
      if (bucket !== this.lastPulseBucket) {
        this.lastPulseBucket = bucket
        const note = chordA[bucket % chordA.length] * (bucket % 3 === 0 ? 4 : 2)
        this.pingArp(note, ((bucket % 5) - 2) * 0.35, 0.06)
      }
    }

    // Scene 2 (t >= 0.56): Metallic Chain-Snap + Sub Release!
    if (act === 2 && t >= 0.56 && !this.chainSnapped) {
      this.chainSnapped = true
      this.fireChainSnap()
    }

    // Scene 5 ('dominoes'): Accelerating 30-step domino thuds culminating in colossal monolith boom!
    if (act === 5 && t >= 0.08 && t <= 0.78) {
      const dStep = Math.floor(((t - 0.08) / 0.70) * 18)
      if (dStep !== this.lastDominoStep) {
        this.lastDominoStep = dStep
        const lowFreq = 260 * Math.pow(0.92, dStep)
        this.fireDominoThud(lowFreq, 0.03 + (dStep / 18) * 0.09)
      }
    }

    // Scene 8 (t >= 0.34): PowerPoint 'Select All' marquee snap!
    if (act === 8 && t >= 0.34 && !this.marqueeSnapped) {
      this.marqueeSnapped = true
      this.fireKeyClick(1320)
    }

    // Scene 9 (t >= 0.46): Classic desktop disabled 'Undo' two-tone chime!
    if (act === 9 && t >= 0.46 && !this.undoChimed) {
      this.undoChimed = true
      this.fireUndoDisabledChime()
    }

    // Scene 10 (t >= 0.16): Split-screen curtain whoosh into sunlit oasis!
    if (act === 10 && t >= 0.16 && !this.wipeWhooshed) {
      this.wipeWhooshed = true
      this.fireCurtainWhoosh()
    }

    // Scene 12 (t >= 0.84): Subtle 1-degree slide tilt harmonic bell!
    if (act === 12 && t >= 0.84 && !this.tiltChimed) {
      this.tiltChimed = true
      this.pingArp(587.33, 0.15, 0.11)
    }
  }

  private pingArp(freq: number, pan: number, gainPeak: number): void {
    if (!this.ctx || !this.arpOsc || !this.arpGain || !this.arpPan) return
    const now = this.ctx.currentTime
    this.arpPan.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now)
    this.arpOsc.frequency.setValueAtTime(freq, now)
    this.arpGain.gain.cancelScheduledValues(now)
    this.arpGain.gain.setValueAtTime(0.001, now)
    this.arpGain.gain.linearRampToValueAtTime(gainPeak, now + 0.015)
    this.arpGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24)
  }

  private fireKeyClick(freq: number): void {
    if (!this.ctx || !this.dryGain) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(freq, now)
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.028)
    g.gain.setValueAtTime(0.065, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.032)
    osc.connect(g)
    g.connect(this.dryGain)
    osc.start(now)
    osc.stop(now + 0.036)
  }

  private fireKineticStab(freq: number): void {
    if (!this.ctx || !this.dryGain) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(freq, now)
    g.gain.setValueAtTime(0.001, now)
    g.gain.linearRampToValueAtTime(0.20, now + 0.012)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32)
    osc.connect(g)
    g.connect(this.dryGain)
    osc.start(now)
    osc.stop(now + 0.35)
  }

  private fireChainSnap(): void {
    if (!this.ctx || !this.dryGain) return
    const now = this.ctx.currentTime
    // Metallic clang + deep sub release
    ;[1420, 2180, 65].forEach((f, idx) => {
      if (!this.ctx || !this.dryGain) return
      const osc = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      osc.type = idx === 2 ? 'sine' : 'square'
      osc.frequency.setValueAtTime(f, now)
      if (idx === 2) osc.frequency.exponentialRampToValueAtTime(32, now + 0.8)
      g.gain.setValueAtTime(idx === 2 ? 0.28 : 0.08, now)
      g.gain.exponentialRampToValueAtTime(0.001, now + (idx === 2 ? 0.85 : 0.22))
      osc.connect(g)
      g.connect(this.dryGain)
      osc.start(now)
      osc.stop(now + 0.9)
    })
  }

  private fireDominoThud(freq: number, vol: number): void {
    if (!this.ctx || !this.dryGain) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, now)
    osc.frequency.exponentialRampToValueAtTime(Math.max(28, freq * 0.42), now + 0.18)
    g.gain.setValueAtTime(vol, now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.20)
    osc.connect(g)
    g.connect(this.dryGain)
    osc.start(now)
    osc.stop(now + 0.22)
  }

  private fireUndoDisabledChime(): void {
    if (!this.ctx || !this.dryGain) return
    const now = this.ctx.currentTime
    ;[330, 247].forEach((f, i) => {
      if (!this.ctx || !this.dryGain) return
      const osc = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      const t0 = now + i * 0.085
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(f, t0)
      g.gain.setValueAtTime(0.11, t0)
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16)
      osc.connect(g)
      g.connect(this.dryGain)
      osc.start(t0)
      osc.stop(t0 + 0.18)
    })
  }

  private fireCurtainWhoosh(): void {
    if (!this.ctx || !this.dryGain || !this.noiseBuffer) return
    const now = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const bp = this.ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(320, now)
    bp.frequency.exponentialRampToValueAtTime(1600, now + 0.55)
    bp.Q.value = 1.4
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.001, now)
    g.gain.linearRampToValueAtTime(0.16, now + 0.22)
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.7)
    src.connect(bp)
    bp.connect(g)
    g.connect(this.dryGain)
    src.start(now)
    src.stop(now + 0.75)
  }

  public triggerStep(): void {
    if (!this.ctx || this.muted || !this.dryGain) return
    this.fireKeyClick(620)
  }

  public pause(): void {
    if (!this.ctx || !this.masterGain) return
    this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08)
  }

  public dispose(): void {
    if (this.disposed) return
    this.disposed = true
    ;[...this.leftOscs, ...this.rightOscs].forEach(o => {
      try { o.stop() } catch { /* ignore */ }
    })
    try { this.subOsc?.stop() } catch { /* ignore */ }
    try { this.arpOsc?.stop() } catch { /* ignore */ }
    try { this.windSource?.stop() } catch { /* ignore */ }
    void this.ctx?.close().catch(() => {})
    this.ctx = null
  }
}
