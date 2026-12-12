import assert from 'node:assert/strict'
import { browserRun, launchBoard } from './browser.mjs'

function summary(items) {
  const sorted = [...items].sort((a,b) => a-b)
  const p = v => +sorted[Math.floor((sorted.length - 1)*v)].toFixed(3)
  return { n: sorted.length, median: p(.50), p95: p(.95), max: p(1) }
}
await browserRun(async (browser, url) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  const errors = []
  page.on('pageerror', e => {console.error(e);errors.push(e)})
  const stats = () => page.evaluate(() => window.clatter.stats())
  const board = () => page.evaluate(() => window.clatter.board())
  const step = n => page.evaluate(n => window.clatter.advance(n),n)
  const seek = n => page.evaluate(n => window.clatter.seek(n),n)
  await launchBoard(page, url, '?board=loose&frames=1421')
  const atEnd = await board()
  await seek(821)
  assert.equal((await stats()).behind,600)
  await step(600)
  const again = await board()
  for (const [i,q] of again.pieces.entries()) assert.deepEqual(q, atEnd.pieces[i])
  console.log('Exact 10 s rewind/resume in browser, all 300 poses and velocities.')
  // A branch at 821 drops the future but never extends history into pruned time.
  await step(600)
  const current = await stats()
  assert.equal(current.latest-current.earliest,1200)
  const r = await page.locator('#tape').boundingBox()
  const x = r.x+r.width, y = r.y+r.height/2
  await page.mouse.move(x-0.5,y)
  await page.mouse.down()
  await page.evaluate(() => {
    const rect = document.querySelector('#tape').getBoundingClientRect()
    const playhead = document.querySelector('#head')
    const sample = {errors:[],dt:[],delays:[],seen:0}
    let last = 0
    document.addEventListener('pointermove', e => {
      if(!window.clatter.stats().scrubbing) return
      const h = playhead.getBoundingClientRect()
      sample.errors.push(Math.abs(h.x + h.width/2 - Math.min(rect.right,Math.max(rect.x+21,e.clientX))))
      sample.seen++
      requestAnimationFrame(() => sample.delays.push(performance.now()-e.timeStamp))
    })
    function mark(t) {
      if(!window.clatter.stats().scrubbing) return
      if(last) sample.dt.push(t-last)
      last=t
      requestAnimationFrame(mark)
    }
    window.pointerSample=sample
    requestAnimationFrame(mark)
  })
  async function sweep(from,to,steps) {
    if (browser.browserType().name() !== 'webkit') return page.mouse.move(to,y,{steps})
    // Unlike Chromium, Playwright WebKit batches several moves per RAF.
    // Pace the same samples when collecting its display-interval statistics.
    for (let i=1;i<=steps;i++) {
      await page.evaluate(()=>new Promise(requestAnimationFrame))
      await page.mouse.move(from+(to-from)*i/steps,y)
    }
  }
  await sweep(x-.5,r.x+30,120)
  await sweep(r.x+30,r.x+r.width*.48,60)
  const result = await page.evaluate(() => ({
    ...window.pointerSample, times:window.clatter.seekTimes(), stats:window.clatter.stats(),
  }))
  console.log('Scrub results',JSON.stringify({
    frame:result.stats.frame, historyMiB:+(result.stats.bytes/(1024*1024)).toFixed(2),
    handlerMs:summary(result.times), errorPixels:summary(result.errors),
    frameMs:summary(result.dt), inputToNextRafMs:summary(result.delays),
  }))
  const box = await page.locator('#offset').boundingBox()
  const frame = await page.locator('#frame').boundingBox()
  assert.ok(box && box.y>=frame.y+frame.height,'Rewind bubble covers the lower rim')
  const lines = await page.locator('#hint').evaluate(el=>el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))
  assert.ok(lines<=1.05,'Desktop rewind hint should fit on one line')
  await page.screenshot({path:'.checks/scrub.png'})
  await page.mouse.up()
  const end = await stats()
  assert.equal(end.latest,result.stats.frame)
  assert.equal(end.behind,0)
  assert.equal(end.paused,false)
  await page.click('#pause')
  await page.mouse.click(r.x+0.87*r.width,y)
  const past = await stats()
  assert.ok(past.behind>120 && past.paused)
  await page.click('#step')
  const next = await stats()
  assert.equal(next.frame,past.frame+1)
  assert.equal(next.latest,next.frame)
  assert.ok(next.paused)
  await page.mouse.move(x-1,y)
  await page.mouse.down()
  await page.mouse.move(r.x+r.width*0.7,y,{steps:5})
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.equal((await stats()).frame,next.frame)
  console.log('Playing cut, paused preview, single step and cancel OK')
  await launchBoard(page, url, '?board=tower')
  await page.click('#slow')
  const before = await page.evaluate(() => [performance.now(),window.clatter.stats().frame])
  await page.waitForTimeout(1600)
  const after = await page.evaluate(() => [performance.now(),window.clatter.stats().frame])
  const speed = (after[1]-before[1])*1000/(after[0]-before[0])
  console.log('Quarter speed',speed.toFixed(2),'steps/s')
  assert.ok(Math.abs(speed-15)<1.1)
  assert.deepEqual(errors,[])
  assert.ok(result.times.length >= 165 && result.dt.length >= 100)
  assert.ok(summary(result.errors).max < 1.5)
  assert.ok(summary(result.times).p95 < 1000/60)
}, { production: !process.argv.includes('--dev'), engine: process.env.ENGINE ?? 'chrome' })
