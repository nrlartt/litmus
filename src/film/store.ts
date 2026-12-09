'use client'

import { create } from 'zustand'
import type { SceneId } from '@/src/story/types'

export type AspectRatio = '16:9' | '1:1' | '9:16'
export type GpuTier = 'high' | 'medium' | 'low'
export type QualityOverride = 'auto' | 'high' | 'low'

export interface SelectionBoxRect {
  x: number // percentage of stage width (0..100)
  y: number // percentage of stage height (0..100)
  w: number // percentage of stage width (0..100)
  h: number // percentage of stage height (0..100)
  label: string
  showLabel?: boolean
  fill?: boolean
  thickness?: number
  rotationDeg?: number
  visible: boolean
}

export interface PerfStats {
  fps: number
  drawCalls: number
  triangles: number
  textures: number
}

export interface FilmState {
  sceneId: SceneId
  sceneIndex: number
  masterTime: number
  sceneLocalTime: number
  playing: boolean
  aspect: AspectRatio
  detectedTier: GpuTier
  qualityOverride: QualityOverride
  gpuTier: GpuTier
  muted: boolean
  reducedMotion: boolean
  chromeVisible: boolean
  debug: boolean
  helpOpen: boolean
  sealedSig: string | null
  selectionBox: SelectionBoxRect | null
  debugMapping: string
  perfStats: PerfStats
  setTimeState: (sceneId: SceneId, sceneIndex: number, masterTime: number, sceneLocalTime: number) => void
  setPlaying: (playing: boolean) => void
  setAspect: (aspect: AspectRatio) => void
  setDetectedTier: (tier: GpuTier) => void
  setQualityOverride: (override: QualityOverride) => void
  declineTier: () => void
  setMuted: (muted: boolean) => void
  setReducedMotion: (reduced: boolean) => void
  setChromeVisible: (visible: boolean) => void
  setDebug: (debug: boolean) => void
  setHelpOpen: (open: boolean) => void
  setSealedSig: (sig: string | null) => void
  setSelectionBox: (box: SelectionBoxRect | null) => void
  setDebugMapping: (msg: string) => void
  setPerfStats: (stats: PerfStats) => void
}

const GPU_TIER_STORAGE_KEY = 'wp_gpu_tier_v1'
const QUALITY_STORAGE_KEY = 'wp_quality_v1'

function resolveEffectiveTier(detected: GpuTier, override: QualityOverride): GpuTier {
  if (override === 'high') return 'high'
  if (override === 'low') return 'low'
  return detected
}

export const useFilmStore = create<FilmState>(set => ({
  sceneId: 'report',
  sceneIndex: 0,
  masterTime: 0,
  sceneLocalTime: 0,
  playing: true,
  aspect: '16:9',
  detectedTier: 'high',
  qualityOverride: 'auto',
  gpuTier: 'high',
  muted: true,
  reducedMotion: false,
  chromeVisible: true,
  debug: false,
  helpOpen: false,
  sealedSig: null,
  selectionBox: null,
  debugMapping: '',
  perfStats: { fps: 60, drawCalls: 0, triangles: 0, textures: 0 },

  setTimeState: (sceneId, sceneIndex, masterTime, sceneLocalTime) =>
    set(s => ({
      sceneId,
      sceneIndex,
      masterTime,
      sceneLocalTime,
      selectionBox: s.sceneId !== sceneId ? null : s.selectionBox,
    })),
  setPlaying: playing => set({ playing }),
  setAspect: aspect => set({ aspect }),
  setDetectedTier: detectedTier =>
    set(s => ({ detectedTier, gpuTier: resolveEffectiveTier(detectedTier, s.qualityOverride) })),
  setQualityOverride: qualityOverride => {
    try {
      localStorage.setItem(QUALITY_STORAGE_KEY, qualityOverride)
    } catch {
      // ignore storage errors
    }
    set(s => ({ qualityOverride, gpuTier: resolveEffectiveTier(s.detectedTier, qualityOverride) }))
  },
  declineTier: () =>
    set(s => {
      if (s.qualityOverride !== 'auto') return s
      const next: GpuTier = s.gpuTier === 'high' ? 'medium' : 'low'
      return { gpuTier: next }
    }),
  setMuted: muted => set({ muted }),
  setReducedMotion: reducedMotion => set({ reducedMotion }),
  setChromeVisible: chromeVisible => set({ chromeVisible }),
  setDebug: debug => set({ debug }),
  setHelpOpen: helpOpen => set({ helpOpen }),
  setSealedSig: sealedSig => set({ sealedSig }),
  setSelectionBox: selectionBox => set({ selectionBox }),
  setDebugMapping: debugMapping => set({ debugMapping }),
  setPerfStats: perfStats => set({ perfStats }),
}))

export async function initGpuAndPreferences(): Promise<void> {
  if (typeof window === 'undefined') return
  const state = useFilmStore.getState()

  try {
    const savedQuality = localStorage.getItem(QUALITY_STORAGE_KEY)
    if (savedQuality === 'auto' || savedQuality === 'high' || savedQuality === 'low') {
      state.setQualityOverride(savedQuality)
    }
  } catch {
    // ignore
  }

  try {
    const cachedTier = localStorage.getItem(GPU_TIER_STORAGE_KEY)
    if (cachedTier === 'high' || cachedTier === 'medium' || cachedTier === 'low') {
      useFilmStore.getState().setDetectedTier(cachedTier)
      return
    }
  } catch {
    // ignore
  }

  try {
    const { getGPUTier } = await import('detect-gpu')
    const res = await getGPUTier()
    const dpr = window.devicePixelRatio || 1
    let tier: GpuTier = 'medium'
    if (res.tier >= 3 && (!res.isMobile || dpr <= 2)) tier = 'high'
    else if (res.tier === 2 && !res.isMobile) tier = 'medium'
    else tier = 'low'

    try {
      localStorage.setItem(GPU_TIER_STORAGE_KEY, tier)
    } catch {
      // ignore
    }
    useFilmStore.getState().setDetectedTier(tier)
  } catch {
    useFilmStore.getState().setDetectedTier('medium')
  }
}

export function detectDefaultAspect(width: number, height: number): AspectRatio {
  if (height <= 0) return '16:9'
  const ratio = width / height
  if (ratio >= 1.2) return '16:9'
  if (ratio >= 0.8) return '1:1'
  return '9:16'
}
