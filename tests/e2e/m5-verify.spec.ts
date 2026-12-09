import { expect, test } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const SHOT_DIR = path.join(process.cwd(), 'docs', 'screenshots', 'm5')
const DEGEN_ADDR = '9PXS54A6NyZga5J8YLCVMpH31svs79a4Uw7qdxtbGpdV'

test.beforeAll(() => {
  mkdirSync(SHOT_DIR, { recursive: true })
})

test('M5 upgraded visuals, transitions, PNG export, and modals', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto(`/w/${DEGEN_ADDR}?debug=1`)
  await expect(page.getByTestId('film-stage')).toBeVisible()
  await page.waitForFunction(() => Boolean(window.__WP_DEBUG__), undefined, { timeout: 15_000 })
  await page.evaluate(() => document.fonts.ready)

  await page.evaluate(() => {
    window.__WP_DEBUG__?.setAspect('16:9')
    window.__WP_DEBUG__?.setChromeVisible(false)
  })
  await page.waitForTimeout(120)

  const stage = page.getByTestId('film-stage')
  const captures = [
    { name: 'tower-degen-16x9', t: 20.0 },
    { name: 'surface-degen-16x9', t: 48.0 },
    { name: 'deep-degen-16x9', t: 58.5 },
    { name: 'transition-wipe-16x9', t: 62.65 },
    { name: 'signature-degen-16x9', t: 105.5 },
  ]

  for (const cap of captures) {
    await page.evaluate((t) => window.__WP_DEBUG__?.seek(t), cap.t)
    await page.waitForTimeout(380)
    await stage.screenshot({ path: path.join(SHOT_DIR, `${cap.name}.png`) })
  }

  // Test high-res PNG export at Low GPU tier -> 1920x1080 on 16:9
  const pngMeta = await page.evaluate(async () => window.__WP_DEBUG__?.exportPng())
  expect(pngMeta).toBeTruthy()
  expect(pngMeta?.width).toBe(1920)
  expect(pngMeta?.height).toBe(1080)
  expect(pngMeta?.fileName).toContain('.png')

  // Verify EndScreen CTAs & Export / Seal modals
  await page.evaluate(() => window.__WP_DEBUG__?.seek(110.5))
  await page.waitForTimeout(300)
  await expect(page.getByTestId('end-screen')).toBeVisible()

  await page.getByTestId('btn-export-video').click()
  await expect(page.getByTestId('export-modal')).toBeVisible()
  await page.getByRole('button', { name: 'Close export modal' }).click()
  await expect(page.getByTestId('export-modal')).not.toBeVisible()

  await page.getByTestId('btn-seal-solana').click()
  await expect(page.getByTestId('seal-modal')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId('seal-modal')).toContainText('wallet-portrait:v1|w=')
  await page.getByRole('button', { name: 'Close seal modal' }).click()
  await expect(page.getByTestId('seal-modal')).not.toBeVisible()

  expect(errors).toEqual([])
})

test('OG card endpoint serves 1200x630 PNG with Bauhaus stamp', async ({ request }) => {
  const res = await request.get(`/api/og/${DEGEN_ADDR}?seal=demoSig`)
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('image/png')

  const body = await res.body()
  expect(body.length).toBeGreaterThan(5_000)

  // PNG signature + IHDR width/height bytes (big endian at offset 16..24)
  expect(body[0]).toBe(0x89)
  expect(body[1]).toBe(0x50)
  const width = body.readUInt32BE(16)
  const height = body.readUInt32BE(20)
  expect(width).toBe(1200)
  expect(height).toBe(630)

  writeFileSync(path.join(SHOT_DIR, 'og-degen.png'), body)
})
