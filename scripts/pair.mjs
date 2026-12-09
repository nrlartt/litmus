import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const FIX_DIR = path.join(process.cwd(), 'docs', 'screenshots', 'fix')
const REF_DIR = path.join(process.cwd(), 'docs', 'reference-frames')

const PAIRS = [
  { scene: 'report', ours: 'report_2.png', ref: 'office_b2_end.jpg' },
  { scene: 'tower', ours: 'tower_2.png', ref: 'tower_b2_end.jpg' },
  { scene: 'boat', ours: 'boat_2.png', ref: 'boat_b0_mid.jpg' },
  { scene: 'surface', ours: 'surface_2.png', ref: 'boat_b1_mid.jpg' },
  { scene: 'deep', ours: 'deep_2.png', ref: 'boat_b1_end.jpg' },
  { scene: 'gauge', ours: 'gauge_2.png', ref: 'loop_b1_mid.jpg' },
  { scene: 'gears', ours: 'gears_2.png', ref: 'loop_b2_mid.jpg' },
  { scene: 'swarm', ours: 'swarm_2.png', ref: 'loop_b3_mid.jpg' },
  { scene: 'signature', ours: 'signature_2.png', ref: 'swarm_b0_mid.jpg' },
]

function toDataUri(filePath) {
  if (!fs.existsSync(filePath)) return null
  const ext = filePath.endsWith('.jpg') || filePath.endsWith('.jpeg') ? 'image/jpeg' : 'image/png'
  return `data:${ext};base64,${fs.readFileSync(filePath).toString('base64')}`
}

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1920, height: 600 } })

for (const pair of PAIRS) {
  const ourUri = toDataUri(path.join(FIX_DIR, pair.ours))
  const refUri = toDataUri(path.join(REF_DIR, pair.ref))
  if (!ourUri || !refUri) {
    console.warn(`Skipping ${pair.scene}: missing ${!ourUri ? pair.ours : pair.ref}`)
    continue
  }

  await page.setContent(`
    <html>
      <body style="margin:0;background:#0a0a0c;display:flex;gap:12px;padding:12px;font-family:monospace;color:#fff;box-sizing:border-box;width:1920px;height:600px;">
        <div style="flex:1;display:flex;flex-direction:column;">
          <div style="font-size:14px;margin-bottom:6px;color:#94DCBD;">OURS · ${pair.scene}</div>
          <img src="${ourUri}" style="width:100%;height:540px;object-fit:contain;background:#000;border:1px solid #2b2f3a;"/>
        </div>
        <div style="flex:1;display:flex;flex-direction:column;">
          <div style="font-size:14px;margin-bottom:6px;color:#FEC312;">REF · ${pair.ref}</div>
          <img src="${refUri}" style="width:100%;height:540px;object-fit:contain;background:#000;border:1px solid #2b2f3a;"/>
        </div>
      </body>
    </html>
  `)
  await page.waitForTimeout(120)
  await page.screenshot({ path: path.join(FIX_DIR, `${pair.scene}_vs_ref.png`) })
}

await browser.close()
console.log('Generated _vs_ref.png comparison strips in docs/screenshots/fix/')
