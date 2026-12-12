import { browserRun, launchBoard, position } from './browser.mjs'
import assert from 'node:assert/strict'

await browserRun(async (browser,url) => {
  const page = await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e))
  await page.addInitScript(() => {
    // Monitor the actual final mix. No microphone, files, or sample playback.
    const create = AudioContext.prototype.createDynamicsCompressor
    window.measuredPeak = 0
    AudioContext.prototype.createDynamicsCompressor = function() {
      const node = create.call(this)
      const analyser = this.createAnalyser()
      node.connect(analyser)
      const data = new Float32Array(analyser.fftSize)
      const sample = () => {
        analyser.getFloatTimeDomainData(data)
        for (const value of data) window.measuredPeak = Math.max(window.measuredPeak,Math.abs(value))
        requestAnimationFrame(sample)
      }
      sample()
      return node
    }
  })
  const stats = () => page.evaluate(() => window.clatter.stats())
  const advance = n => page.evaluate(n=>window.clatter.advance(n),n)
  const meter = () => page.evaluate(()=>window.measuredPeak)
  const resetMeter = () => page.evaluate(()=>{window.measuredPeak=0})
  const click = async (x,y) => {
    const p = await position(page,x,y)
    await page.mouse.click(p.x,p.y)
  }
  async function scrub(fraction) {
    const rect = await page.locator('#tape').boundingBox()
    await page.mouse.move(rect.x+rect.width-1,rect.y+8)
    await page.mouse.down()
    // WebKit can deliver all 35 interpolated moves in under 36 ms, the
    // minimum time between two clicks. Pace this gesture at display speed.
    for (let i=1;i<=35;i++) {
      await page.evaluate(()=>new Promise(requestAnimationFrame))
      await page.mouse.move(rect.x+rect.width*(1-fraction*i/35),rect.y+8)
    }
    const held = await stats()
    await page.mouse.up()
    assert.ok(held.scrubbing && held.audio.winding)
    assert.equal((await stats()).audio.winding,false)
    return held
  }
  await launchBoard(page,url,'?board=sound-check&frames=0')
  await page.click('#mute')
  await page.click('#mute')
  await page.waitForFunction(()=>window.clatter.stats().audio.state==='running')
  const peaks=[]
  for(let i=0;i<12;i++){
    await resetMeter()
    await advance(i?65:18)
    await page.waitForTimeout(130)
    peaks.push(+(await meter()).toFixed(3))
    assert.equal((await stats()).effects.rings,1)
  }
  const { counts }=(await stats()).audio
  assert.deepEqual(counts,{wood:3,rubber:3,steel:3,ice:3,bang:0,tape:0})
  console.log('Sound check',counts,'analyser peaks',peaks)
  assert.ok(peaks.every(n=>n>0.005 && n<1))
  await page.click('#mute')
  await page.waitForTimeout(180)
  await resetMeter()
  await page.click('[data-tool=bang]')
  await click(8,4)
  await page.waitForTimeout(130)
  assert.equal((await stats()).audio.counts.bang,0)
  assert.ok((await meter())<0.001)
  await page.click('#mute')
  await click(8,4)
  await page.waitForTimeout(130)
  assert.ok((await stats()).effects.rings>0)
  assert.equal((await stats()).audio.counts.bang,1)
  assert.ok((await meter())>0.01)
  const rewind=(await scrub(.45)).audio
  assert.ok(rewind.winding && rewind.counts.tape>1)
  for(const key of ['wood','rubber','steel','ice'])assert.equal(rewind.counts[key],3)
  console.log('Mute, Bang, ring, ratchet and silent rewind OK',rewind.counts)
  await launchBoard(page,url,'?board=blank&frames=0')
  await page.click('[data-mat=steel]')
  await page.click('[data-size="2"]')
  await page.click('[data-tool=ball]')
  await click(5,1)
  await page.waitForFunction(()=>window.clatter.stats().audio.state==='running')
  await advance(75)
  const normal=await stats()
  assert.ok(normal.effects.shakes>0 && normal.effects.puffs>0 && normal.audio.counts.steel>0)
  await page.emulateMedia({reducedMotion:'reduce'})
  await click(10,1)
  await advance(75)
  const reduced=await stats()
  assert.equal(reduced.effects.shakes,normal.effects.shakes)
  assert.ok(reduced.effects.puffs>normal.effects.puffs)
  console.log('Hard impact dust and reduced motion OK',normal.effects,reduced.effects)
  await launchBoard(page,url,'?board=tower&frames=0')
  await page.click('[data-tool=bang]')
  await page.waitForFunction(()=>window.clatter.stats().audio.state==='running')
  await advance(600)
  assert.equal((await stats()).audio.peak,0)
  await click(10.4,5.5)
  await advance(250)
  const audio=(await stats()).audio
  assert.ok(audio.peak>0 && audio.peak<=12)
  console.log('Standing tower silent for 600 frames. Peak voices after shove',audio.peak)
  const collapse=await scrub(.25)
  assert.ok(collapse.frame<600 && collapse.audio.counts.tape>1)
  for (const key of ['wood','rubber','steel','ice','bang']) {
    assert.equal(collapse.audio.counts[key],audio.counts[key])
  }
  console.log('No new impacts through tower rewind, ratchet ticks',collapse.audio.counts.tape)
  // Also exercise the actual menu and autonomous clock, with no frame overrides.
  await launchBoard(page,url,'?board=blank')
  await page.click('#boards')
  await page.getByRole('menuitem',{name:'Sound check'}).click()
  await page.waitForFunction(()=>window.clatter.stats().frame>=750,null,{timeout:20000})
  const live = await stats()
  assert.deepEqual(live.audio.counts, {wood:3,rubber:3,steel:3,ice:3,bang:0,tape:0})
  console.log('Menu Sound check played all 12 slots at wall-clock speed',live.audio.counts)
  assert.deepEqual(errors,[])
}, {production:true,engine:process.env.ENGINE ?? 'chrome'})
