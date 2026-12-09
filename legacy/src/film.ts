import { insights } from '../core/insights'
import type { Language, WalletProfile } from '../core/types'
import { CinemaEngine, chapters, modelFor, short, type Parallax } from './cinema'
import {SCENE_COUNT} from './timeline'

export { chapters, modelFor, short, type Parallax }

const logo = new Image()
logo.src = '/brand/coingecko.svg'

export function makeFilm(p: WalletProfile, lang: Language, hide: boolean) {
  const engine = new CinemaEngine(p, lang, hide, logo)
  const ins = insights(p)
  const hasBest = ins.best !== null
  const hasPostExit = p.trades.some(t => t.exitPrice > 0 && t.laterHigh !== null && t.laterHigh > t.exitPrice)
  return {
    ready: engine.ready,
    sceneCount: SCENE_COUNT,
    hasBest,
    hasPostExit,
    setSplitOverride: (v: number | null) => engine.setSplitOverride(v),
    draw: (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      scene: number,
      t: number,
      reduced = false,
      parallax: Parallax = { x: 0, y: 0 },
    ) => engine.draw(ctx, w, h, scene, t, reduced, parallax),
    renderThumb: (ctx: CanvasRenderingContext2D, w: number, h: number, scene: number) =>
      engine.renderThumb(ctx, w, h, scene),
    dispose: () => engine.dispose(),
  }
}
