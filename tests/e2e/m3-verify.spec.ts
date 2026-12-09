import { expect, test } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const SHOT_DIR = path.join(process.cwd(), 'docs', 'screenshots', 'm3')

const FIXTURES = [
  { name: 'whale', address: '3gd3dqgtJ4jWfBfLYTX67DALFetjc5iS72sCgRhCkW2u' },
  { name: 'degen', address: '9PXS54A6NyZga5J8YLCVMpH31svs79a4Uw7qdxtbGpdV' },
  { name: 'empty', address: 'aouBJVSbz5Qma45vgiAQ8jS8S1hqzLgApphQPCBd6hu' },
] as const

const SCENES_MID = [
  { id: 'tower', t: 15.0 },
  { id: 'boat', t: 26.8 },
  { id: 'surface', t: 35.5 },
  { id: 'deep', t: 46.5 },
] as const

test.beforeAll(() => {
  mkdirSync(SHOT_DIR, { recursive: true })
})

for (const fx of FIXTURES) {
  test(`capture M3 3D scenes across 3 aspects for ${fx.name}`, async ({ page }) => {
    test.setTimeout(90_000)
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))

    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto(`/w/${fx.address}?debug=1`)
    await expect(page.getByTestId('film-stage')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)

    const stage = page.getByTestId('film-stage')
    const telemetry: Record<string, string> = {}

    for (const aspect of ['16:9', '1:1', '9:16'] as const) {
      const slug = aspect.replace(':', 'x')
      if (aspect === '16:9') await page.setViewportSize({ width: 1280, height: 720 })
      if (aspect === '1:1') await page.setViewportSize({ width: 900, height: 900 })
      if (aspect === '9:16') await page.setViewportSize({ width: 430, height: 840 })

      await page.evaluate(a => {
        window.__WP_DEBUG__?.setAspect(a)
        window.__WP_DEBUG__?.setChromeVisible(false)
      }, aspect)
      await page.waitForTimeout(120)

      for (const sc of SCENES_MID) {
        await page.evaluate(t => window.__WP_DEBUG__?.seek(t), sc.t)
        await page.waitForTimeout(420)
        if (aspect === '16:9') {
          telemetry[sc.id] = await page.getByTestId('debug-hud').innerText()
        }
        await stage.screenshot({ path: path.join(SHOT_DIR, `${sc.id}-${fx.name}-${slug}.png`) })
      }
    }

    console.log(`[M3 telemetry ${fx.name} 16:9]\n${JSON.stringify(telemetry, null, 2)}`)
    expect(telemetry.tower).toContain('tower H=')
    expect(telemetry.boat).toContain('boat')
    expect(telemetry.surface).toContain('surface above=')
    expect(telemetry.deep).toContain('deep longTail=')
    expect(errors).toEqual([])
  })
}
