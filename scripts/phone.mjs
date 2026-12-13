import { devices } from 'playwright'
import assert from 'node:assert/strict'
import { browserRun, launchBoard, position } from './browser.mjs'

const phone = devices['iPhone 13']
const sizes = [[390,844],[844,390],[390,664],[844,320],[320,568],[667,375],
  [375,628],[430,740],[932,430],[568,260],[768,1024],[1024,768],
  [382,580],[580,382],[375,580],[390,568],[594,368],[678,340]]
const errors = []
function watch(page) {
  page.on('pageerror',e => { console.error(e); errors.push(e) })
  page.setDefaultTimeout(5000)
}
async function checkLayout(page,width,height) {
  await page.waitForFunction(([w,h])=>Math.abs(window.innerWidth-w)<1 && Math.abs(window.innerHeight-h)<1,[width,height])
  await page.waitForFunction(h => Math.abs(document.body.getBoundingClientRect().height - h) < 1, height)
  await page.evaluate(async () => {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
  })
  const {b, overflow, bad, touch} = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll('button,#tape canvas,#head,#board')].filter(q => q.offsetWidth)
    const bad = buttons.filter(q => {
      const r=q.getBoundingClientRect()
      return r.left < -1 || r.top < -1 || r.right > innerWidth+1 || r.bottom > innerHeight+1 ||
        (q.matches('button') && (q.scrollWidth > q.clientWidth+1 || q.scrollHeight > q.clientHeight+1))
    }).map(q => q.id || q.innerText || q.tagName)
    const {width,height} = document.querySelector('#board').getBoundingClientRect()
    return { b:[Math.round(width),Math.round(height)], bad, touch: matchMedia('(pointer:coarse)').matches,
      overflow:[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight] }
  })
  console.log('WebKit',width+'×'+height,'board',b.join('×'),'clipped',bad,'scroll',overflow)
  assert.deepEqual(bad,[])
  assert.ok(touch && b[0]>=275 && Math.abs(b[0]/b[1]-16/9)<.012)
  assert.ok(overflow[0]<2 && overflow[1]<2)
  await page.screenshot({path:'.checks/phone-'+width+'x'+height+'.png',scale:'css'})
}

async function tapChecks(page) {
  await page.evaluate(()=>{
    window.touchTypes=[]
    document.addEventListener('pointerdown',e=>window.touchTypes.push(e.pointerType))
  })
  const tap = selector => page.locator(selector).tap()
  const hit = async (x,y) => {
    const p = await position(page,x,y)
    await page.touchscreen.tap(p.x,p.y)
  }
  const tool = key => tap('[data-tool='+key+']')
  const stats = () => page.evaluate(()=>window.clatter.stats())
  const board = () => page.evaluate(()=>window.clatter.board())
  await tap('#boards')
  await page.getByRole('menuitem',{name:'Blank board'}).tap()
  assert.equal((await stats()).count,0)
  await tap('#pause')
  await tap('#slow')
  await tap('#gravity')
  const s = await stats()
  assert.ok(s.paused && s.slow && !s.gravity)
  await tap('[data-mat=rubber]')
  await tap('[data-size="2"]')
  await tap('#rotate')
  await tool('block'); await hit(3,3)
  const first = (await board()).pieces[0]
  assert.deepEqual([first.material,first.shape,first.size,first.angle],['rubber','block',2,Math.PI/12])
  await tap('[data-mat=steel]')
  await tool('plank'); await hit(8,4)
  await tool('peg'); await hit(6.12,6.06)
  const peg = (await board()).pieces[2]
  assert.deepEqual([peg.shape,peg.fixed,peg.x,peg.y],['peg',true,6,6])
  await tool('pin'); await hit(8,4)
  await tool('rope'); await hit(3,3); await hit(3,1)
  await tool('spring'); await hit(8,4); await hit(8,1)
  const links = (await board()).connectors
  assert.deepEqual(links.map(j=>j.kind),['pin','rope','spring'])
  assert.deepEqual(links[1].b,{id:0,x:3,y:1})
  await tool('freeze'); await hit(3,3)
  assert.equal((await board()).pieces[0].fixed,true)
  await hit(3,3)
  assert.equal((await board()).pieces[0].fixed,false)
  await tool('eraser'); await hit(6,6)
  assert.equal((await stats()).count,2)
  await tap('#undo')
  assert.equal((await stats()).count,3)
  const beforeGravity = await board()
  await tap('#gravity')
  await tool('bang'); await hit(2.25,3)
  assert.ok((await board()).pieces[0].vx>1)
  await tap('#undo')
  assert.deepEqual(await board(),beforeGravity)
  await hit(2.25,3)
  const arranged = await board()
  await tap('#step')
  assert.equal((await stats()).frame,1)
  await page.evaluate(()=>window.clatter.advance(360))
  const r=await page.locator('#tape').boundingBox()
  const handle=await page.locator('#head').boundingBox()
  assert.ok(handle.y>=r.y && handle.x+handle.width<=r.x+r.width+0.5)
  await page.touchscreen.tap(handle.x+handle.width*.5-.165*r.width,r.y+r.height*.5)
  const past=await stats()
  assert.ok(past.paused && past.behind>180 && past.behind<260)
  await tap('#pause')
  assert.equal((await stats()).latest,past.frame)
  await tap('#mute')
  assert.equal((await stats()).audio.muted,true)
  await tap('#mute')
  await page.waitForFunction(()=>window.clatter.stats().audio.state==='running')
  const beforeReset = await board()
  await tap('#reset')
  assert.deepEqual(await board(),arranged)
  await tap('#undo')
  assert.deepEqual(await board(),beforeReset)
  await tap('#boards')
  await page.getByRole('menuitem',{name:'Blank board'}).tap()
  assert.equal((await stats()).count,0)
  await tap('#file')
  assert.ok(await page.getByRole('menuitem',{name:/Import/}).isVisible())
  await tap('#file')
  await tap('#boards')
  await page.getByRole('menuitem',{name:/Tower/}).tap()
  assert.equal((await stats()).count,31)
  // The longest starter name and the paused hint share a short landscape header.
  await tap('#pause')
  assert.match(await page.locator('#hint').innerText(), /Reset/)
  assert.ok(await page.locator('#hint').evaluate(el => {
    const r = el.getBoundingClientRect()
    return el.scrollHeight <= el.clientHeight && r.top >= 0 &&
      r.bottom <= document.querySelector('#frame').getBoundingClientRect().top
  }), 'Paused hint is clipped or covers the board')
  const touchTypes = await page.evaluate(()=>window.touchTypes)
  assert.ok(touchTypes.length>20 && touchTypes.every(type=>type==='touch'))
  console.log('Tap-to-place, tools, all links, settings, playback, rewind, files and boards OK',page.viewportSize())
}

await browserRun(async (browser,url) => {
  for(const [index,[width,height]] of sizes.entries()) {
    const page = await browser.newPage({...phone,viewport:{width,height},screen:{width,height}})
    watch(page)
    await launchBoard(page,url,'?board=catapult&frames=150')
    await checkLayout(page,width,height)
    if (index<6 || index>=12) {
      await launchBoard(page,url,'?frames=0')
      await tapChecks(page)
      if (index===0 || index===12) {
        const before = await page.evaluate(()=>window.clatter.save())
        await page.setViewportSize({width:height,height:width})
        await checkLayout(page,height,width)
        assert.deepEqual(await page.evaluate(()=>window.clatter.save()),before)
      }
    }
    await page.close()
  }
  assert.deepEqual(errors,[])
}, {production:true,engine:'webkit'})

// Playwright WebKit provides native touch taps but no touch-drag API. Drive
// multi-sample touch sequences in Chromium via its input protocol as well.
await browserRun(async(browser,url)=>{
  const page = await browser.newPage({...phone, deviceScaleFactor:2})
  watch(page)
  await page.addInitScript(() => {
    document.addEventListener('pointermove', e => {
      if (e.pointerType==='touch') window.lastTouch = [e.clientX,e.clientY]
    })
    // Kept for the failure report below.
    window.touchLog = []
    for (const type of ['pointerdown','pointerup','pointercancel','click']) {
      document.addEventListener(type, e => window.touchLog.push([type, e.pointerType||'-',
        e.target.closest?.('[id]')?.id||e.target.tagName, Math.round(e.clientX), Math.round(e.clientY)].join(' ')), true)
    }
  })
  const cdp = await page.context().newCDPSession(page)
  const touch = (type,p) => cdp.send('Input.dispatchTouchEvent',{
    type, touchPoints: p ? [{...p,id:1,radiusX:5,radiusY:5}] : [],
  })
  const stats = () => page.evaluate(()=>window.clatter.stats())
  const board = () => page.evaluate(()=>window.clatter.board())
  const advance = n => page.evaluate(n=>window.clatter.advance(n),n)
  async function drag(a,b,whileHeld) {
    await touch('touchStart',a)
    for(let i=1;i<=12;i++) await touch('touchMove',{x:a.x+(b.x-a.x)*i/12,y:a.y+(b.y-a.y)*i/12})
    // CDP can acknowledge a coalesced move one frame before dispatch.
    // Sample the held state only after the requested endpoint was delivered.
    await page.waitForFunction(({x,y})=>window.lastTouch &&
      Math.hypot(window.lastTouch[0]-x,window.lastTouch[1]-y)<.1,b)
    await whileHeld?.()
    await touch('touchEnd')
  }
  for (const [width,height] of sizes.slice(0,4)) {
    await page.setViewportSize({width,height})
    await launchBoard(page,url,'?board=blank&frames=0')
    const tray = await page.locator('[data-tool=ball]').boundingBox()
    const from = await position(page,3,3)
    await drag({x:tray.x+tray.width/2,y:tray.y+tray.height/2},from,async()=>{
      assert.equal((await stats()).count,0)
    })
    assert.equal((await stats()).count,1)
    assert.equal((await stats()).tool,'hand')
    await drag(from,await position(page,7,3),async()=>{
      assert.equal((await stats()).held,1)
      await advance(6)
    })
    await advance(7)
    assert.ok((await board()).pieces[0].x>4)
    assert.equal((await stats()).held,undefined)
    await advance(1200)
    const r=await page.locator('#tape').boundingBox()
    const y=r.y+r.height*.5
    let pulled
    await drag({x:r.x+r.width-2,y},{x:r.x+r.width*.5,y},async()=>{
      pulled=await stats()
      assert.ok(pulled.scrubbing && pulled.behind>560 && pulled.behind<690)
      assert.ok(await page.locator('#readout').isVisible())
      assert.match(await page.locator('#readout').innerText(),/−[0-9.]+s/)
      assert.equal(await page.locator('#label').innerText(),'Release to play')
      const badge=await page.locator('#readout').boundingBox()
      const frame=await page.locator('#frame').boundingBox()
      assert.ok(badge.y>frame.y+frame.height)
      await page.screenshot({path:'.checks/touch-scrub-'+width+'x'+height+'.png',scale:'css'})
    })
    assert.equal((await stats()).latest,pulled.frame)
    assert.equal((await stats()).behind,0)
    assert.equal(await page.evaluate(()=>window.scrollY),0)
    await page.locator('#undo').tap()
    // The click a browser makes from a touch can arrive after the tap call
    // returns. A hosted run read the board first and saw no click yet.
    const undone = await page.waitForFunction(()=>window.clatter.stats().count===0,null,{timeout:3000})
      .then(()=>true,()=>false)
    if (!undone) {
      const left = await stats()
      console.error('Undo tap left', left.count, 'piece(s) at frame', left.frame, 'of', left.latest,
        'Undo enabled', await page.locator('#undo').isEnabled())
      console.error((await page.evaluate(()=>window.touchLog)).join('\n'))
    }
    assert.equal((await stats()).count,0)
    assert.ok(await page.locator('#undo').isDisabled())
    // Two edits expose a duplicate compatibility click. Suppress that click
    // on the second tap to reproduce the hosted down/up-without-click trace.
    const undo = page.locator('#undo')
    const center = await undo.evaluate(el => {
      const r = el.getBoundingClientRect()
      return {x:r.x+r.width/2,y:r.y+r.height/2}
    })
    const start = {x:tray.x+tray.width/2,y:tray.y+tray.height/2}
    await drag(start,from)
    await drag(start,await position(page,7,3))
    assert.equal((await stats()).count,2)
    await touch('touchStart',center)
    await touch('touchMove',from)
    await touch('touchEnd')
    assert.equal((await stats()).count,2, 'Dragging off Undo must cancel the tap')
    await undo.tap()
    assert.equal((await stats()).count,1, 'One tap must undo exactly one edit')
    await undo.evaluate(el => {
      el.addEventListener('touchstart', e => e.preventDefault(), {once:true,passive:false})
    })
    await undo.tap()
    assert.equal((await stats()).count,0, 'Undo must work even without a compatibility click')
    assert.ok(await undo.isDisabled())
    console.log('Chromium touch drag from tray, throw, pull back, resume and Undo OK',width,height)
  }
  assert.deepEqual(errors,[])
}, {production:true,engine:'chromium'})
