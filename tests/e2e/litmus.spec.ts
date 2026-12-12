import { expect, test } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const ARTIFACT_DIR =
  'C:/Users/user/.gemini/antigravity/brain/ba747292-8119-46d0-8071-383770ec4378'
const DOCS_MEDIA_DIR = path.join(process.cwd(), 'docs', 'media')

const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const SAMPLE_WALLET = 'vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg'

test.describe('LITMUS v4 live end-to-end verification', () => {
  test.beforeAll(() => {
    fs.mkdirSync(DOCS_MEDIA_DIR, { recursive: true })
  })

  test("Today's Desk: full-width edge, night mode, mobile, mirage map, API wire & OG card", async ({
    page,
    request,
  }) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`))
    page.on('console', m => {
      if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
    })

    const health = await request.get('/api/health')
    expect(health.status()).toBe(200)
    const healthJson = await health.json()
    expect(healthJson.status).toBe('ok')
    expect(healthJson.apiConfigured).toBe(true)

    const wire = await request.get('/api/wire')
    expect(wire.status()).toBe(200)
    const wireJson = await wire.json()
    expect(wireJson.pools.length).toBeGreaterThan(5)
    expect(Array.isArray(wireJson.newPools)).toBe(true)
    expect(Array.isArray(wireJson.flagBreakdown)).toBe(true)

    await page.setViewportSize({ width: 1600, height: 900 })
    await page.goto('/', { waitUntil: 'load' })
    await expect(
      page.getByText('Audit real liquidity. Spot mirage volume before you trade.'),
    ).toBeVisible()
    await expect(page.getByText('Flagged Risk Drivers')).toBeVisible()
    await expect(page.getByText('Clone Ticker Radar')).toBeVisible()
    await expect(page.getByText('Pool Integrity & Wash-Churn Ledger')).toBeVisible()

    // Test Daily Market Dispatch Studio toggle
    await page.getByRole('button', { name: 'Publish Daily Dispatch' }).click()
    await expect(page.getByText('Daily Market Dispatch Studio')).toBeVisible()
    await page.getByRole('button', { name: 'Close' }).click()

    // Test New Launches screener tab switch
    await page.getByRole('button', { name: /New Launches/i }).first().click()
    await page.getByRole('button', { name: /^All \(/i }).click()

    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    )
    expect(desktopOverflow).toBe(true)

    // Test Mirage Map zoom toggle
    await page.getByRole('button', { name: 'Zoom Organic Zone' }).click()
    await page.waitForTimeout(150)
    await page.getByRole('button', { name: 'Full View' }).click()

    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(150)
    await page.screenshot({
      path: path.join(DOCS_MEDIA_DIR, 'desk-overview.png'),
      fullPage: false,
    })
    await page.locator('aside').filter({ hasText: 'Pool Inspector' }).screenshot({
      path: path.join(ARTIFACT_DIR, 'litmus-v5-inspector-light.png'),
    })
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'litmus-v2-desk-desktop.png'),
      fullPage: true,
    })

    // Night mode check
    await page.getByRole('button', { name: 'Switch to dark mode' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.waitForTimeout(200)
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'litmus-v5-desk-dark.png'),
      fullPage: false,
    })
    await page.getByRole('button', { name: 'Switch to light mode' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

    // Client-side navigation to Compare preserves the live scrolling marquee tape
    await page.locator('header nav').getByRole('link', { name: 'Compare' }).click()
    await expect(page.locator('.tape-marquee a').first()).toBeVisible()
    await page.goto('/', { waitUntil: 'load' })

    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(250)
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    )
    expect(mobileOverflow).toBe(true)
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'litmus-v4-desk-mobile.png'),
      fullPage: false,
    })

    const ogWire = await request.get('/api/og/wire')
    expect(ogWire.status()).toBe(200)
    expect(ogWire.headers()['content-type']).toContain('image/png')
    const ogWireBuf = await ogWire.body()
    expect(ogWireBuf.byteLength).toBeGreaterThan(10_000)
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'litmus-v2-og-wire.png'), ogWireBuf)

    expect(errors).toEqual([])
  })

  test('Token audit, Base 100 divergence, 5m-24h strip, publish studio & dark OG', async ({
    page,
    request,
  }) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`))
    page.on('console', m => {
      if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
    })

    await page.setViewportSize({ width: 1600, height: 900 })
    await page.goto(`/token/${JUP_MINT}`, { waitUntil: 'load' })

    await expect(page.getByRole('heading', { name: 'JUP', exact: true })).toBeVisible()
    await expect(page.getByText('Buy/Sell Pressure Across Timeframes')).toBeVisible()
    await expect(page.getByText('RPC Verified')).toBeVisible()

    // Toggle Base 100 scale mode & exit ticket preset
    await page.getByRole('button', { name: 'Base 100' }).click()
    await page.getByRole('button', { name: '$250.0K' }).click()
    await expect(page.getByText('$250,000')).toBeVisible()

    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(150)
    await page.screenshot({
      path: path.join(DOCS_MEDIA_DIR, 'token-audit.png'),
      fullPage: false,
    })
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'litmus-v2-token-desktop.png'),
      fullPage: true,
    })

    // Publish Studio share tab + multi-format brief + feed/raw preview + Embed & Blink tabs
    await page.locator('#publish-studio').scrollIntoViewIfNeeded()
    await page.getByRole('button', { name: 'Single Post' }).click()
    await page.getByRole('button', { name: 'Markdown' }).click()
    await page.getByRole('button', { name: 'X Thread' }).click()
    await page.getByRole('button', { name: 'Raw 1200x630 PNG' }).click()
    await page.getByRole('button', { name: 'Social Feed Preview' }).click()
    await page.getByRole('button', { name: 'Terminal Dark' }).click()
    await expect(page.getByRole('button', { name: 'Copy PNG Image' })).toBeVisible()
    await page.waitForTimeout(300)
    await page.locator('#publish-studio').screenshot({
      path: path.join(ARTIFACT_DIR, 'litmus-v4-publish-studio.png'),
    })
    await page.getByRole('button', { name: '2. Live Embed Widget' }).click()
    await page.getByRole('button', { name: '3. Solana Proof & Blink' }).click()
    await page.getByRole('button', { name: '1. Share Card & X Post' }).click()

    const ogTokenDark = await request.get(`/api/og/token/${JUP_MINT}?theme=dark`)
    expect(ogTokenDark.status()).toBe(200)
    const ogTokenDarkBuf = await ogTokenDark.body()
    expect(ogTokenDarkBuf.byteLength).toBeGreaterThan(10_000)
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'litmus-v2-og-token-dark.png'), ogTokenDarkBuf)

    const actionsJsonRes = await request.get('/actions.json')
    expect(actionsJsonRes.status()).toBe(200)
    const blinkGet = await request.get(`/api/actions/audit/${JUP_MINT}`)
    expect(blinkGet.status()).toBe(200)

    await page.goto(`/embed/token/${JUP_MINT}?chart=divergence&theme=ink`, {
      waitUntil: 'load',
    })
    await expect(page.getByText('Open Full LITMUS Dossier')).toBeVisible()

    await page.goto('/embed/wire', { waitUntil: 'load' })
    await expect(page.getByText('Solana Market Wire')).toBeVisible()

    expect(errors).toEqual([])
  })

  test('Head-to-Head Compare Arena, Wallet Exposure Check, Search & Methodology', async ({
    page,
    request,
  }) => {
    test.setTimeout(60_000)
    const errors: string[] = []
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`))
    page.on('console', m => {
      if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
    })

    await page.setViewportSize({ width: 1600, height: 900 })
    await page.goto(`/compare?a=${JUP_MINT}&b=${BONK_MINT}`, { waitUntil: 'load' })
    await expect(page.getByRole('heading', { name: /JUP vs\. BONK/i })).toBeVisible()
    await expect(page.locator('.tape-marquee a').first()).toBeVisible()
    await page.screenshot({
      path: path.join(DOCS_MEDIA_DIR, 'compare-battle.png'),
      fullPage: false,
    })

    const ogCompare = await request.get(`/api/og/compare?a=${JUP_MINT}&b=${BONK_MINT}`)
    expect(ogCompare.status()).toBe(200)
    const ogCompareBuf = await ogCompare.body()
    expect(ogCompareBuf.byteLength).toBeGreaterThan(10_000)
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'litmus-v2-og-compare.png'), ogCompareBuf)

    // Wallet scanner live audit
    const walletApi = await request.get(`/api/wallet/${SAMPLE_WALLET}`)
    expect(walletApi.status()).toBe(200)
    const walletJson = await walletApi.json()
    expect(walletJson.address).toBe(SAMPLE_WALLET)

    await page.goto(`/wallet/${SAMPLE_WALLET}`, { waitUntil: 'load' })
    await expect(page.getByText('Holdings Breakdown & Exit Stress')).toBeVisible()
    await expect(page.locator('.tape-marquee a').first()).toBeVisible()
    await page.screenshot({
      path: path.join(DOCS_MEDIA_DIR, 'wallet-scanner.png'),
      fullPage: false,
    })

    const ogWallet = await request.get(`/api/og/wallet/${SAMPLE_WALLET}`)
    expect(ogWallet.status()).toBe(200)
    const ogWalletBuf = await ogWallet.body()
    expect(ogWalletBuf.byteLength).toBeGreaterThan(10_000)
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'litmus-v2-og-wallet.png'), ogWalletBuf)

    await page.goto('/methodology', { waitUntil: 'load' })
    await expect(page.getByText('How LITMUS Audits Solana Liquidity')).toBeVisible()
    await expect(page.locator('.tape-marquee a').first()).toBeVisible()

    // About page
    await page.goto('/about', { waitUntil: 'load' })
    await expect(
      page.getByRole('heading', { name: /Volume is easy to manufacture/i }),
    ).toBeVisible()
    await expect(page.locator('.tape-marquee a').first()).toBeVisible()
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'litmus-v3-about.png'),
      fullPage: true,
    })

    // Docs page + live Interactive API Console
    await page.goto('/docs', { waitUntil: 'load' })
    await expect(page.getByRole('heading', { name: /LITMUS API, Embeds/i })).toBeVisible()
    await expect(page.locator('.tape-marquee a').first()).toBeVisible()
    await page.getByRole('button', { name: 'Run Live Request' }).click()
    await expect(page.getByText('HTTP 200')).toBeVisible()
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'litmus-v3-docs.png'),
      fullPage: true,
    })

    const searchRes = await request.get('/api/search?q=BONK')
    expect(searchRes.status()).toBe(200)

    expect(errors).toEqual([])
  })
})
