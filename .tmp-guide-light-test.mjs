import { chromium } from './.tmp-browser-tools/node_modules/playwright-core/index.mjs'

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu'],
})

for (let run = 1; run <= 3; run += 1) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' })
  await page.waitForSelector('.gallery-panel')
  await page.locator('.gallery-panel').nth(2).hover()
  await page.waitForTimeout(900)
  await page.evaluate(() => {
    window.__lightSamples = []
    let active = true
    function tick(time) {
      window.__lightSamples.push([time, Boolean(document.querySelector('.guide-portal'))])
      if (active) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    window.__stopLight = () => {
      active = false
    }
  })
  await page.locator('.gallery-panel').nth(2).click()
  await page.waitForSelector('.nav-page', { timeout: 4000 })
  await page.waitForSelector('.guide-portal', { state: 'detached', timeout: 4000 })
  await page.waitForTimeout(100)
  const stats = await page.evaluate(() => {
    window.__stopLight()
    const rows = window.__lightSamples
    const portal = rows.filter(([, hasPortal]) => hasPortal)
    const ds = portal.slice(1).map(([time], index) => time - portal[index][0])
    const sorted = [...ds].sort((a, b) => a - b)
    return {
      frames: ds.length,
      lifetime: portal.at(-1)[0] - portal[0][0],
      avg: ds.reduce((sum, value) => sum + value, 0) / ds.length,
      median: sorted[Math.floor(sorted.length * 0.5)],
      p95: sorted[Math.floor(sorted.length * 0.95)],
      max: Math.max(...ds),
      over25: ds.filter((value) => value > 25).length,
      intervals: ds.map((value) => Number(value.toFixed(1))),
    }
  })
  console.log(`Lightweight run ${run}:`, stats)
  await context.close()
}

await browser.close()
