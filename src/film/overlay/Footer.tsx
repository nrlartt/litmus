'use client'

import { COINGECKO_API_URL, GECKOTERMINAL_URL } from '@/src/config/constants'
import type { StoryJSON } from '@/src/story/types'
import { useFilmStore } from '../store'
import { getSceneById } from '../timeline'

export function Footer({ story }: { story: StoryJSON }) {
  const sceneId = useFilmStore(s => s.sceneId)
  const sceneLocalTime = useFilmStore(s => s.sceneLocalTime)
  const sceneDef = getSceneById(sceneId)
  const isDarkSurface = sceneDef.isDark || (sceneId === 'report' && sceneLocalTime >= 7.2)

  return (
    <div
      data-testid="film-footer"
      className="absolute z-30 flex items-center gap-3 transition-colors duration-400"
      style={{
        left: 'var(--safe-x)',
        bottom: 'calc(var(--safe-bottom) * 0.45)',
        color: isDarkSurface ? 'rgba(245,245,245,0.88)' : 'rgba(17,17,17,0.82)',
      }}
    >
      <div
        className={`flex flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-md px-2 py-1 transition-colors duration-400 ${
          isDarkSurface ? 'bg-[#0A0A0C]/65 backdrop-blur-sm' : 'bg-transparent'
        }`}
        style={{
          fontSize: 'clamp(11px, calc(14 / 1920 * 100cqw), 13px)',
          lineHeight: 1.3,
        }}
      >
        <span>
          On-chain data:{' '}
          <a
            href={GECKOTERMINAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-current/40 hover:decoration-current"
          >
            GeckoTerminal
          </a>{' '}
          &middot; Prices:{' '}
          <a
            href={COINGECKO_API_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-current/40 hover:decoration-current"
          >
            CoinGecko
          </a>
        </span>
        <span
          aria-hidden="true"
          className="opacity-40"
        >
          |
        </span>
        <span style={{ fontFamily: 'var(--font-mono)' }}>{story.addressShort}</span>
      </div>
    </div>
  )
}
