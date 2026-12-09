'use client'

import type { StoryJSON } from '@/src/story/types'
import { useFilmStore } from '../store'
import { getSceneAriaSummary, getSceneById } from '../timeline'

export function Caption({ story }: { story: StoryJSON }) {
  const sceneId = useFilmStore(s => s.sceneId)
  const sceneLocalTime = useFilmStore(s => s.sceneLocalTime)
  const sceneDef = getSceneById(sceneId)
  const summary = getSceneAriaSummary(sceneId, story)

  const showStatic2dGrain =
    sceneDef.kind === '2d' || (sceneId === 'report' && sceneLocalTime < 4.4)

  return (
    <>
      <div
        aria-live="polite"
        className="sr-only"
      >
        {summary}
      </div>

      {showStatic2dGrain && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
          style={{ opacity: 0.04, mixBlendMode: 'multiply' }}
        >
          <filter id="wp-static-grain">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.8"
              numOctaves="2"
              stitchTiles="stitch"
            />
          </filter>
          <rect
            width="100%"
            height="100%"
            filter="url(#wp-static-grain)"
          />
        </svg>
      )}
    </>
  )
}
