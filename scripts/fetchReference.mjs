import { chromium } from '@playwright/test'
import fs from 'node:fs'

const browser = await chromium.launch()
const page = await browser.newPage()
let saved = false

page.on('response', async (r) => {
  if (/frame\.claudeusercontent\.com\/f\//.test(r.url()) && (r.headers()['content-type'] || '').includes('html')) {
    const body = await r.text()
    if (body.includes('The Last Boring Slide')) {
      fs.mkdirSync('reference', { recursive: true })
      fs.writeFileSync('reference/index.html', body)
      saved = true
      console.log('saved reference/index.html', body.length)
    }
  }
})

await page.goto('https://claude.ai/artifact/Cy2d8Vn63CnzCtonA1LSah', { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(15000)
await browser.close()

if (!saved) {
  console.log('claude.ai frame did not arrive (likely Cloudflare challenge); using cached reference captures.')
}
