import { expect, test } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const SHOT_DIR = path.join(process.cwd(), 'docs', 'screenshots', 'm4')

const FIXTURES = [
  { name: 'whale', address: '3gd3dqgtJ4jWfBfLYTX67DALFetjc5iS72sCgRhCkW2u' },
  { name: 'degen', address: '9PXS54A6NyZga5J8YLCVMpH31svs79a4Uw7qdxtbGpdV' },
  { name: 'empty', address: 'aouBJVSbz5Qma45vgiAQ8jS8S1hqzLgApphQPCBd6hu' },
] as const

const M4_SCENES = [
  { id: 'gauge', t: 69.0 },
  { id: 'gears', t: 80.5 },
  { id: 'swarm', t: 91.0 },
] as const

const ALL_NINE_TIMES = [2.5, 20.0, 35.0, 48.0, 58.5, 69.0, 80.5, 91.0, 104.5] as const

test.beforeAll(() => {
  mkdirSync(SHOT_DIR, { recursive: true })
})

for (const fx of FIXTURES) {
  test(`capture M4 2D scenes across 3 aspects for ${fx.name}`, async ({ page }) => {
    test.setTimeout(90_000)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))

    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto(`/w/${fx.address}?debug=1`)
    await expect(page.getByTestId('film-stage')).toBeVisible()
    await page.waitForFunction(() => Boolean(window.__WP_DEBUG__), undefined, { timeout: 15_000 })
    await page.evaluate(() => document.fonts.ready)

    const stage = page.getByTestId('film-stage')
    const telemetry: Record<string, string> = {}

    for (const aspect of ['16:9', '1:1', '9:16'] as const) {
      const slug = aspect.replace(':', 'x')
      if (aspect === '16:9') await page.setViewportSize({ width: 1280, height: 720 })
      if (aspect === '1:1') await page.setViewportSize({ width: 900, height: 900 })
      if (aspect === '9:16') await page.setViewportSize({ width: 430, height: 840 })

      await page.evaluate((a) => {
        window.__WP_DEBUG__?.setAspect(a)
        window.__WP_DEBUG__?.setChromeVisible(false)
      }, aspect)
      await page.waitForTimeout(120)

      for (const sc of M4_SCENES) {
        await page.evaluate((t) => window.__WP_DEBUG__?.seek(t), sc.t)
        await page.waitForTimeout(360)
        if (aspect === '16:9') {
          telemetry[sc.id] = await page.getByTestId('debug-hud').innerText()
        }
        await stage.screenshot({
          path: path.join(SHOT_DIR, `${sc.id}-${fx.name}-${slug}.png`),
        })
      }
    }

    console.log(`[M4 telemetry ${fx.name} 16:9]\n${JSON.stringify(telemetry, null, 2)}`)
    expect(telemetry.gauge).toContain('gauge count=')
    expect(telemetry.gears).toContain('gears tx30d=')
    expect(telemetry.swarm).toContain('swarm rings=')
    expect(errors).toEqual([])
  })
}

test('full 9-scene film smoke walk on degen without errors', async ({ page }) => {
  test.setTimeout(60_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/w/9PXS54A6NyZga5J8YLCVMpH31svs79a4Uw7qdxtbGpdV?debug=1')
  await expect(page.getByTestId('film-stage')).toBeVisible()
  await page.waitForFunction(() => Boolean(window.__WP_DEBUG__), undefined, { timeout: 15_000 })
  await expect(page.getByTestId('debug-hud')).toBeVisible()

  const hudLines: string[] = []
  for (const t of ALL_NINE_TIMES) {
    await page.evaluate((sec) => window.__WP_DEBUG__?.seek(sec), t)
    await page.waitForTimeout(220)
    hudLines.push(await page.getByTestId('debug-hud').innerText())
  }

  expect(hudLines.some((l) => l.includes('gauge count='))).toBe(true)
  expect(hudLines.some((l) => l.includes('gears tx30d='))).toBe(true)
  expect(hudLines.some((l) => l.includes('swarm rings='))).toBe(true)
  expect(errors).toEqual([])
})
