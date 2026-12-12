import { createServer, preview } from 'vite'
import { chromium, webkit } from 'playwright'
import { mkdir } from 'node:fs/promises'

export async function browserRun(fn, { engine = 'chromium', production = false, capture = false } = {}) {
  await mkdir('.checks', { recursive: true })
  const local = { host: '127.0.0.1', port: 0, open: false }
  const server = process.env.CLATTER_URL ? null
    : production ? await preview({ preview: local, logLevel: 'error' })
      : await createServer({ server: local, logLevel: 'error' })
  if (server && !production) await server.listen()
  const url = process.env.CLATTER_URL || server.resolvedUrls.local[0]
  let browser
  try {
    // Rasterizing only damaged tiles can round a few antialiased button
    // edges differently on held frames. Use full tiles for capture only.
    const config = engine === 'chrome' ? { channel: 'chrome' }
      : capture && engine === 'chromium' ? { args: ['--disable-partial-raster'] } : {}
    browser = await (engine === 'webkit' ? webkit : chromium).launch(config)
    console.log(engine, browser.version(), url)
    await fn(browser, url)
  } finally {
    await browser?.close()
    if (server) await server.close()
  }
}

export async function launchBoard(page, url, params = '') {
  await page.goto(url + params)
  await page.waitForFunction(() => !!window.clatter, null, { timeout: 10000 })
  await page.evaluate(() => document.fonts.ready)
}

export async function position(page, x, y) {
  const r = await page.locator('#board').boundingBox()
  return { x: r.x + x / 16 * r.width, y: r.y + y / 9 * r.height }
}
