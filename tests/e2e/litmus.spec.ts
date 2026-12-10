import { expect, test } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const ARTIFACT_DIR =
  'C:/Users/user/.gemini/antigravity/brain/ba747292-8119-46d0-8071-383770ec4378'

const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'

test.describe('LITMUS live end-to-end audit', () => {
  test('homepage pulse & mirage map (desktop + mobile)', async ({ page, request }) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`))
    page.on('console', m => {
      if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
    })

    // API sanity
    const health = await request.get('/api/health')
    expect(health.status()).toBe(200)
    const healthJson = await health.json()
    expect(healthJson.status).toBe('ok')
    expect(healthJson.apiConfigured).toBe(true)

    const pulse = await request.get('/api/pulse')
    expect(pulse.status()).toBe(200)
    const pulseJson = await pulse.json()
    expect(pulseJson.pools.length).toBeGreaterThan(5)

    // Desktop home
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/', { waitUntil: 'networkidle' })
    await expect(page.getByText('The Solana Mirage Map')).toBeVisible()
    await expect(page.getByText('Pool Integrity & Wash-Churn Screener')).toBeVisible()
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'litmus-home-desktop.png'),
      fullPage: true,
    })

    // Mobile home
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(300)
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'litmus-home-mobile.png'),
      fullPage: false,
    })

    expect(errors).toEqual([])
  })

  test('token forensic dossier, slippage simulator, publish studio & OG PNGs', async ({
    page,
    request,
  }) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`))
    page.on('console', m => {
      if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
    })

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/token/${JUP_MINT}`, { waitUntil: 'networkidle' })

    await expect(page.getByRole('heading', { name: 'JUP', exact: true })).toBeVisible()
    await expect(page.getByText('RPC Verified')).toBeVisible()
    await expect(page.getByText('Price vs. Unique Holders')).toBeVisible()
    await expect(page.getByText('Whale vs. Retail Net Orderflow')).toBeVisible()
    await expect(page.getByText('Multi-DEX Depth & Slippage Simulator')).toBeVisible()

    // Test interactive exit ticket preset
    await page.getByRole('button', { name: '$250.0K' }).click()
    await expect(page.getByText('$250,000')).toBeVisible()

    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'litmus-token-desktop.png'),
      fullPage: true,
    })

    // Switch Publish Studio tab to Share & Solana Proof
    await page.getByRole('button', { name: 'X Brief & OG PNG' }).click()
    await expect(page.getByText('Auto-Cited Research Brief')).toBeVisible()

    // Mobile token
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(300)
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, 'litmus-token-mobile.png'),
      fullPage: false,
    })

    // Embed & Methodology routes
    await page.setViewportSize({ width: 900, height: 500 })
    await page.goto(`/embed/token/${JUP_MINT}?chart=divergence&theme=paper`, {
      waitUntil: 'networkidle',
    })
    await expect(page.getByText('Open Full LITMUS Dossier')).toBeVisible()

    await page.goto('/methodology', { waitUntil: 'networkidle' })
    await expect(page.getByText('How LITMUS Audits Solana Flow Integrity')).toBeVisible()

    // Search + Actions + OG PNGs
    const searchRes = await request.get('/api/search?q=BONK')
    expect(searchRes.status()).toBe(200)
    const searchJson = await searchRes.json()
    expect(searchJson.results.length).toBeGreaterThan(0)

    const actionsJsonRes = await request.get('/actions.json')
    expect(actionsJsonRes.status()).toBe(200)

    const blinkGet = await request.get(`/api/actions/audit/${JUP_MINT}`)
    expect(blinkGet.status()).toBe(200)
    const blinkJson = await blinkGet.json()
    expect(blinkJson.type).toBe('action')

    const ogToken = await request.get(`/api/og/token/${JUP_MINT}`)
    expect(ogToken.status()).toBe(200)
    expect(ogToken.headers()['content-type']).toContain('image/png')
    const ogTokenBuf = await ogToken.body()
    expect(ogTokenBuf.byteLength).toBeGreaterThan(10_000)
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'litmus-og-token.png'), ogTokenBuf)

    const ogPulse = await request.get('/api/og/pulse')
    expect(ogPulse.status()).toBe(200)
    expect(ogPulse.headers()['content-type']).toContain('image/png')
    const ogPulseBuf = await ogPulse.body()
    expect(ogPulseBuf.byteLength).toBeGreaterThan(10_000)
    fs.writeFileSync(path.join(ARTIFACT_DIR, 'litmus-og-pulse.png'), ogPulseBuf)

    expect(errors).toEqual([])
  })
})
