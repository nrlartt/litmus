import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://127.0.0.1:3011'
const OUT_DIR = path.join(process.cwd(), 'docs', 'screenshots', 'fix')
const DEGEN = '9PXS54A6NyZga5J8YLCVMpH31svs79a4Uw7qdxtbGpdV'

const SCENES = [
  { id: 'report', start: 0, duration: 12 },
  { id: 'tower', start: 12, duration: 16 },
  { id: 'boat', start: 28, duration: 14 },
  { id: 'surface', start: 42, duration: 12 },
  { id: 'deep', start: 54, duration: 9 },
  { id: 'gauge', start: 63, duration: 12 },
  { id: 'gears', start: 75, duration: 11 },
  { id: 'swarm', start: 86, duration: 10 },
  { id: 'signature', start: 96, duration: 16 },
]

fs.mkdirSync(OUT_DIR, { recursive: true })

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader'],
})
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
await context.addInitScript(() => {
  window.localStorage.setItem('wp_gpu_tier_v1', 'high')
  window.localStorage.setItem('wp_quality_v1', 'high')
})

const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))

await page.goto(`${BASE_URL}/w/${DEGEN}?debug=1`)
await page.waitForFunction(() => Boolean(window.__WP_DEBUG__), undefined, { timeout: 20_000 })
await page.addStyleTag({ content: '[data-testid="debug-hud"]{display:none!important}' })
await page.evaluate(() => document.fonts.ready)
await page.evaluate(() => {
  window.__WP_DEBUG__?.setAspect('16:9')
  window.__WP_DEBUG__?.setChromeVisible(false)
})

const stage = page.locator('[data-testid="film-stage"]')

// 16:9 across all 9 scenes at {0.12, 0.50, 0.92} * duration
for (const sc of SCENES) {
  for (let i = 0; i < 3; i++) {
    const frac = [0.12, 0.5, 0.92][i]
    const t = sc.start + sc.duration * frac
    await page.evaluate((sec) => window.__WP_DEBUG__?.seek(sec), t)
    await page.waitForTimeout(800)
    await stage.screenshot({ path: path.join(OUT_DIR, `${sc.id}_${i + 1}.png`) })
  }
}

// 9:16 portrait checks for boat, tower, signature
await page.setViewportSize({ width: 540, height: 960 })
await page.evaluate(() => {
  window.__WP_DEBUG__?.setAspect('9:16')
  window.__WP_DEBUG__?.setChromeVisible(false)
})
await page.waitForTimeout(200)

for (const sc of SCENES.filter((s) => ['tower', 'boat', 'signature'].includes(s.id))) {
  const t = sc.start + sc.duration * 0.5
  await page.evaluate((sec) => window.__WP_DEBUG__?.seek(sec), t)
  await page.waitForTimeout(800)
  await stage.screenshot({ path: path.join(OUT_DIR, `${sc.id}_9x16.png`) })
}

await browser.close()

if (errors.length > 0) {
  console.error('Page errors during shot capture:', errors)
  process.exit(1)
}
console.log(`Captured ${SCENES.length * 3 + 3} screenshots to ${OUT_DIR}`)
