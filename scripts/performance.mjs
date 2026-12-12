import assert from 'node:assert/strict'
import { browserRun, launchBoard, position } from './browser.mjs'

await browserRun(async (browser, url) => {
  const page = await browser.newPage({ viewport:{width:1440,height:900}, deviceScaleFactor:Number(process.env.DPR || 1) })
  const errors = []
  page.on('pageerror', e => errors.push(e))
  const board = process.argv.includes('--tower') ? 'tower' : 'loose'
  await launchBoard(page, url, '?board=' + board)
  await page.click('#mute')
  await page.click('#mute')
  await page.waitForFunction(() => window.clatter.stats().audio.state === 'running')
  await page.waitForTimeout(500)
  if (board === 'tower') {
    const ball = await position(page,6.5,5.55), target = await position(page,1.9,2.8)
    await page.mouse.move(ball.x,ball.y)
    await page.mouse.down()
    await page.mouse.move(target.x,target.y,{steps:8})
    await page.waitForTimeout(1550)
    await page.mouse.up()
  }
  const result = await page.evaluate(async board => {
    const deltas = []
    const raf = () => new Promise(requestAnimationFrame)
    const start = await raf()
    const initial = window.clatter.stats()
    const time = board === 'tower' ? 5500 : 10000
    let last = start
    do {
      const now = await raf()
      if (now === last) continue
      deltas.push(now-last)
      last = now
    } while (last-start < time)
    const stats = window.clatter.stats()
    const n = deltas.length
    deltas.sort((a,b) => a-b)
    const pct = p => +deltas[Math.floor((n-1)*p)].toFixed(2)
    const elapsed = (last-start)/1000
    return {
      board, devicePixelRatio, count:stats.count, frames:n, elapsed:+elapsed.toFixed(4),
      fps:+(n/elapsed).toFixed(3), steps:stats.frame-initial.frame,
      gapsMs:{median:pct(0.5),p95:pct(.95),p99:pct(.99),max:pct(1),over25:deltas.filter(d=>d>25).length},
      audio:stats.audio, effects:stats.effects,
    }
  },board)
  if (board === 'tower') {
    const fallen = await page.evaluate(() => window.clatter.board().pieces.slice(0,30).filter(p => Math.abs(p.x-10.5)>1.8).length)
    console.log('Outside tower',fallen)
    assert.ok(fallen>8)
    for (const m of ['wood','rubber','steel','ice']) assert.ok(result.audio.counts[m]>0)
  }
  console.log(JSON.stringify(result,null,2))
  assert.equal(result.count,board === 'tower'?31:300)
  assert.deepEqual(errors,[])
  assert.ok(result.audio.peak <= 12)
  assert.ok(result.fps >= 59.94, 'Below nominal 60 Hz (59.94 Hz or better required)')
}, { production: true, engine: 'chrome' })
