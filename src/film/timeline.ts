import gsap from 'gsap'
import { CustomEase } from 'gsap/CustomEase'
import type { SceneId, StoryJSON } from '@/src/story/types'

export interface SceneDef {
  id: SceneId
  index: number
  title: string
  kind: '2d' | '2d-3d' | '3d'
  start: number
  duration: number
  isDark: boolean
}

export const SCENES: SceneDef[] = [
  { id: 'report', index: 0, title: 'Report', kind: '2d-3d', start: 0, duration: 12, isDark: false },
  { id: 'tower', index: 1, title: 'Tower', kind: '3d', start: 12, duration: 16, isDark: true },
  { id: 'boat', index: 2, title: 'Boat', kind: '3d', start: 28, duration: 14, isDark: true },
  { id: 'surface', index: 3, title: 'Surface', kind: '3d', start: 42, duration: 12, isDark: true },
  { id: 'deep', index: 4, title: 'Deep', kind: '3d', start: 54, duration: 9, isDark: true },
  { id: 'gauge', index: 5, title: 'Gauge', kind: '2d', start: 63, duration: 12, isDark: false },
  { id: 'gears', index: 6, title: 'Gears', kind: '2d', start: 75, duration: 11, isDark: false },
  { id: 'swarm', index: 7, title: 'Swarm', kind: '2d-3d', start: 86, duration: 10, isDark: false },
  { id: 'signature', index: 8, title: 'Signature', kind: '3d', start: 96, duration: 16, isDark: true },
]

export const TOTAL_DURATION = 112

let easesRegistered = false

export function registerFilmEases(): void {
  if (easesRegistered || typeof window === 'undefined') return
  gsap.registerPlugin(CustomEase)
  CustomEase.create('editor', 'M0,0 C0.7,0 0.2,1 1,1')
  easesRegistered = true
}

export function getSceneAtTime(masterTime: number): { scene: SceneDef; localTime: number } {
  const clamped = Math.max(0, Math.min(TOTAL_DURATION - 0.0001, masterTime))
  for (let i = SCENES.length - 1; i >= 0; i--) {
    if (clamped >= SCENES[i].start) {
      return {
        scene: SCENES[i],
        localTime: Math.max(0, Math.min(SCENES[i].duration, clamped - SCENES[i].start)),
      }
    }
  }
  return { scene: SCENES[0], localTime: 0 }
}

export function getSceneById(id: SceneId): SceneDef {
  return SCENES.find(s => s.id === id) ?? SCENES[0]
}

export function isSceneId(raw: string): raw is SceneId {
  return SCENES.some(s => s.id === raw)
}

export function getSceneAriaSummary(sceneId: SceneId, story: StoryJSON): string {
  switch (sceneId) {
    case 'report':
      return `Scene 1 of 9. Wallet Report for ${story.addressShort}. ${story.totals.tokenCount} tokens held.`
    case 'tower':
      return `Scene 2 of 9. Total portfolio value ${story.totals.totalUsd.display}, 30 day change ${story.totals.change30dPct.display}.`
    case 'boat':
      return story.anchor
        ? `Scene 3 of 9. Anchor holding ${story.anchor.symbol} at ${story.anchor.valueUsd.display}.`
        : 'Scene 3 of 9. No anchor holding found.'
    case 'surface':
      return `Scene 4 of 9. ${story.longTail.countPct.display} of tokens live below the surface.`
    case 'deep':
      return `Scene 5 of 9. ${story.longTail.count} tokens in the long tail worth ${story.longTail.valuePctDisplay} of portfolio value.`
    case 'gauge':
      return `Scene 6 of 9. ${story.longTail.under1kLiquidityCount} tokens with under $1,000 pool liquidity.`
    case 'gears':
      return `Scene 7 of 9. ${story.activity.tx30d.display} transactions in the last 30 days.`
    case 'swarm':
      return `Scene 8 of 9. ${story.activity.distinctSwapped30d.display} distinct tokens swapped in 30 days.`
    case 'signature':
      return `Scene 9 of 9. Final verdict: ${story.verdict.line}`
  }
}

export class MasterTimelineController {
  public readonly tl: gsap.core.Timeline
  public readonly masterTimeRef = { current: 0 }
  private scrubTween: gsap.core.Tween | null = null
  private readonly onTick: (t: number) => void
  private readonly onComplete?: () => void

  constructor(opts: { onTick: (masterTime: number) => void; onComplete?: () => void }) {
    registerFilmEases()
    this.onTick = opts.onTick
    this.onComplete = opts.onComplete

    this.tl = gsap.timeline({
      paused: true,
      onUpdate: () => {
        const t = this.tl.time()
        this.masterTimeRef.current = t
        this.onTick(t)
      },
      onComplete: () => {
        this.onComplete?.()
      },
    })

    for (const s of SCENES) {
      this.tl.addLabel(s.id, s.start)
    }
    this.tl.to({}, { duration: TOTAL_DURATION, ease: 'none' }, 0)
  }

  public seekTime(t: number): void {
    this.scrubTween?.kill()
    this.scrubTween = null
    const clamped = Math.max(0, Math.min(TOTAL_DURATION, t))
    this.tl.time(clamped, false)
    this.masterTimeRef.current = clamped
    this.onTick(clamped)
  }

  public seekToScene(
    id: SceneId,
    opts?: { instant?: boolean; reducedMotion?: boolean; resumeAfter?: boolean },
  ): void {
    const target = getSceneById(id).start
    this.scrubTween?.kill()
    this.scrubTween = null

    if (opts?.instant || opts?.reducedMotion) {
      this.seekTime(target)
      if (opts?.resumeAfter) this.tl.play()
      return
    }

    const wasPlaying = this.tl.isActive() || opts?.resumeAfter
    this.tl.pause()
    const proxy = { t: this.tl.time() }
    this.scrubTween = gsap.to(proxy, {
      t: target,
      duration: 0.6,
      ease: 'expo.inOut',
      onUpdate: () => {
        this.tl.time(proxy.t, false)
        this.masterTimeRef.current = proxy.t
        this.onTick(proxy.t)
      },
      onComplete: () => {
        this.scrubTween = null
        if (wasPlaying) this.tl.play()
      },
    })
  }

  public play(): void {
    this.scrubTween?.kill()
    this.scrubTween = null
    if (this.tl.time() >= TOTAL_DURATION - 0.05) {
      this.tl.time(0, false)
    }
    this.tl.play()
  }

  public pause(): void {
    this.scrubTween?.kill()
    this.scrubTween = null
    this.tl.pause()
  }

  public dispose(): void {
    this.scrubTween?.kill()
    this.tl.kill()
  }
}
