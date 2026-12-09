import { expect, test } from '@playwright/test'
import { mkdirSync, renameSync } from 'node:fs'
import path from 'node:path'

const SHOT_DIR = path.join(process.cwd(), 'docs', 'screenshots', 'm2')
const DEGEN_ADDR = '9PXS54A6NyZga5J8YLCVMpH31svs79a4Uw7qdxtbGpdV'

test.beforeAll(() => {
  mkdirSync(SHOT_DIR, { recursive: true })
})

test('landing validation, featured navigation, and error state copy', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Your wallet, as a film.' })).toBeVisible()

  const input = page.getByPlaceholder('Paste a Solana wallet address')
  await input.fill('bad-addr')
  await expect(page.getByTestId('landing-error')).toContainText(
    "That doesn't look like a Solana address",
  )

  await input.fill(`solana:${DEGEN_ADDR}?cluster=mainnet`)
  await expect(page.getByTestId('landing-error')).toHaveCount(0)

  await expect(page.getByTestId('try-featured-link')).toBeVisible()

  // Invalid route error copy (§7.6)
  await page.goto('/w/not-a-valid-address')
  await expect(page.getByTestId('loading-skeleton')).toBeVisible()
  await expect(page.getByTestId('loading-error')).toContainText(
    "That doesn't look like a Solana address",
  )

  expect(errors).toEqual([])
})

test('report DOM->3D swap pixel diff < 1%, 3 aspects captures, and navigation', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))

  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto(`/w/${DEGEN_ADDR}?debug=1`)
  await expect(page.getByTestId('film-stage')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)

  const stage = page.getByTestId('film-stage')

  // Capture #report Slide 1, Slide 2, and #signature across all 3 aspects with chrome hidden
  for (const aspect of ['16:9', '1:1', '9:16'] as const) {
    const slug = aspect.replace(':', 'x')
    if (aspect === '16:9') await page.setViewportSize({ width: 1280, height: 720 })
    if (aspect === '1:1') await page.setViewportSize({ width: 900, height: 900 })
    if (aspect === '9:16') await page.setViewportSize({ width: 430, height: 840 })

    await page.evaluate(a => {
      window.__WP_DEBUG__?.setAspect(a)
      window.__WP_DEBUG__?.setChromeVisible(false)
    }, aspect)
    await page.waitForTimeout(150)

    await page.evaluate(() => window.__WP_DEBUG__?.seek(2.2))
    await page.waitForTimeout(450)
    await stage.screenshot({ path: path.join(SHOT_DIR, `report-slide1-${slug}.png`) })

    await page.evaluate(() => window.__WP_DEBUG__?.seek(9.2))
    await page.waitForTimeout(720)
    await stage.screenshot({ path: path.join(SHOT_DIR, `report-slide2-${slug}.png`) })

    await page.evaluate(() => window.__WP_DEBUG__?.seek(104.5))
    await page.waitForTimeout(450)
    await stage.screenshot({ path: path.join(SHOT_DIR, `signature-${slug}.png`) })
  }

  // Capture EndScreen settled on 16:9
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.evaluate(() => {
    window.__WP_DEBUG__?.setAspect('16:9')
    window.__WP_DEBUG__?.seek(110.5)
    window.__WP_DEBUG__?.setChromeVisible(false)
  })
  await page.waitForTimeout(250)
  await stage.screenshot({ path: path.join(SHOT_DIR, 'signature-endscreen-16x9.png') })

  // Measure DOM->3D swap pixel diff at 10.55s vs 10.65s on 16:9
  await page.evaluate(() => {
    window.__WP_DEBUG__?.seek(10.55)
    window.__WP_DEBUG__?.setChromeVisible(false)
  })
  await page.waitForTimeout(450)
  const beforePng = await stage.screenshot()

  await page.evaluate(() => {
    window.__WP_DEBUG__?.seek(10.65)
    window.__WP_DEBUG__?.setChromeVisible(false)
  })
  await page.waitForTimeout(250)
  const afterPng = await stage.screenshot()

  const b64A = beforePng.toString('base64')
  const b64B = afterPng.toString('base64')
  const diffPct = await page.evaluate(
    async ({ a, b }) => {
      const load = (src: string) =>
        new Promise<HTMLImageElement>(res => {
          const img = new Image()
          img.onload = () => res(img)
          img.src = `data:image/png;base64,${src}`
        })
      const [imgA, imgB] = await Promise.all([load(a), load(b)])
      const w = imgA.width
      const h = imgA.height
      const cA = document.createElement('canvas')
      const cB = document.createElement('canvas')
      cA.width = cB.width = w
      cA.height = cB.height = h
      const ctxA = cA.getContext('2d')!
      const ctxB = cB.getContext('2d')!
      ctxA.drawImage(imgA, 0, 0)
      ctxB.drawImage(imgB, 0, 0)
      const dA = ctxA.getImageData(0, 0, w, h).data
      const dB = ctxB.getImageData(0, 0, w, h).data
      let diffPixels = 0
      const total = w * h
      for (let i = 0; i < dA.length; i += 4) {
        const dr = Math.abs(dA[i] - dB[i])
        const dg = Math.abs(dA[i + 1] - dB[i + 1])
        const db = Math.abs(dA[i + 2] - dB[i + 2])
        if (dr > 14 || dg > 14 || db > 14) diffPixels++
      }
      return (diffPixels / total) * 100
    },
    { a: b64A, b: b64B },
  )

  console.log(`Report DOM->3D swap pixel diff (10.55s vs 10.65s): ${diffPct.toFixed(3)}%`)
  expect(diffPct).toBeLessThan(1.0)

  // Verify keyboard & pill navigation + URL hash updates + counter
  await page.evaluate(() => {
    window.__WP_DEBUG__?.setChromeVisible(true)
    window.__WP_DEBUG__?.seek(1.0)
  })
  await page.waitForTimeout(100)
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(750)
  expect(page.url()).toContain('#tower')
  await expect(page.getByTestId('film-counter')).toContainText('5,682')

  await page.getByRole('button', { name: 'Go to scene 9: Signature' }).click()
  await page.waitForTimeout(750)
  expect(page.url()).toContain('#signature')
  await expect(page.getByTestId('film-counter')).toContainText('tokens judged')

  expect(errors).toEqual([])
})

test('record 8s navigation screen capture across chapters & aspects', async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: SHOT_DIR, size: { width: 1280, height: 720 } },
  })
  const page = await ctx.newPage()
  await page.goto(`http://127.0.0.1:3011/w/${DEGEN_ADDR}`)
  await expect(page.getByTestId('film-stage')).toBeVisible()
  await page.waitForTimeout(1600)
  await page.keyboard.press('ArrowRight') // tower
  await page.waitForTimeout(1100)
  await page.keyboard.press('3') // boat
  await page.waitForTimeout(1000)
  await page.keyboard.press('4') // surface
  await page.waitForTimeout(1000)
  await page.getByRole('button', { name: '1:1' }).click()
  await page.waitForTimeout(900)
  await page.keyboard.press('9') // signature
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: 'Skip to end' }).click()
  await page.waitForTimeout(1200)

  const vid = page.video()
  await ctx.close()
  if (vid) {
    const src = await vid.path()
    renameSync(src, path.join(SHOT_DIR, 'm2-navigation.webm'))
  }
})
