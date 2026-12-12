import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { devices } from 'playwright'
import assert from 'node:assert/strict'
import { browserRun, launchBoard, position } from './browser.mjs'

const stage = process.argv[2] || 'C'
assert.ok(['A','B','C'].includes(stage), 'Choose stage A, B or C')
const folder = 'reviews/' + stage + (stage === 'A' ? '' : '/current')
// Keep the review evidence intact. Fresh kits go beside it.
const selected = {
  'first-drop/02':'placement', 'first-drop/03':'dropped',
  'topple/02':'grab', 'topple/04':'impact', 'pull-back/05':'scrub',
}
await mkdir(folder, { recursive: true })
const viewport = { width: 1440, height: 900 }
const stillFrames = {domino:208, tower:600, rain:48, catapult:150, cradle:12}

await browserRun(async (browser, url) => {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 })
  const errors = []
  page.on('pageerror', e => { console.error(e); errors.push(e) })
  const stats = () => page.evaluate(() => window.clatter.stats())
  const advance = n => page.evaluate(n => window.clatter.advance(n),n)
  async function start(key, frame) {
    await page.mouse.move(0,0)
    await launchBoard(page, url, '?board=' + key + '&frames=' + frame)
    assert.equal((await stats()).frame,frame)
  }
  async function snap(file) {
    // Let pointer styles and the compositor settle without stepping the world.
    await page.evaluate(async ()=>{
      await document.fonts.ready
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
    })
    return page.screenshot({ path: folder + '/' + file + '.png', animations: 'disabled' })
  }
  async function still(name, frame, file) {
    await start(name,frame)
    await snap(file)
  }
  async function go(x,y) {
    const q = await position(page,x,y)
    await page.mouse.move(q.x,q.y,{steps:4})
  }
  async function grabTray(name) {
    const r = await page.locator('[data-tool="'+name+'"]').boundingBox()
    await page.mouse.move(r.x+r.width/2,r.y+r.height/2)
    await page.mouse.down()
  }
  const frames = new Map()
  async function shot(key) {
    const list = frames.get(key) || []
    const path = key + '/0' + (list.length+1)
    if (stage === 'B') await mkdir(folder + '/' + key, {recursive:true})
    const file = stage === 'C' ? selected[path] : path
    const png = file ? (await snap(file)).toString('base64') : null
    list.push({ frame:(await stats()).frame, png })
    frames.set(key,list)
  }
  async function strip(key,title) {
    const list = frames.get(key)
    assert.equal(list.length,8)
    if (stage === 'C') { console.log(key,list.map(v=>v.frame)); return }
    // A 3 × 3 contact sheet with a slate and eight complete 1440 × 900 frames.
    // The eight untouched full-size originals sit beside the sheet.
    const out = await page.evaluate(async ({list,title}) => {
      const canvas = document.createElement('canvas')
      canvas.width=1440; canvas.height=900
      const c=canvas.getContext('2d')
      c.fillStyle='#e7eae1'; c.fillRect(0,0,1440,900)
      c.fillStyle='#213f41'; c.fillRect(0,0,478,298)
      c.fillStyle='#f9d071'; c.font='900 19px Nunito'
      c.fillText('CLATTER',40,83)
      c.fillStyle='#fffff6'; c.font='950 44px Nunito'
      c.fillText(title,40,143)
      c.font='700 19px Nunito'
      c.fillText('Frames 01 – 08   •   Read across →',40,195)
      for (const [i,{png,frame}] of list.entries()) {
        const image = new Image()
        image.src='data:image/png;base64,'+png
        await image.decode()
        const x=((i+1)%3)*480,y=Math.floor((i+1)/3)*300
        c.imageSmoothingQuality='high'
        c.drawImage(image,x+20,y+1,440,275)
        c.fillStyle='#213f41'; c.font='850 14px Nunito'
        c.fillText('0'+(i+1)+'   /   f'+frame,x+20,y+293)
      }
      return canvas.toDataURL('image/png').split(',')[1]
    },{list,title})
    await writeFile(folder + '/' + key + '.png', Buffer.from(out,'base64'))
    console.log(key,list.map(v=>v.frame))
  }

  if (stage === 'A') {
    await still('style', 0, 'current')
    const fonts = await page.evaluate(() => ['h1', '#hint', '#pieces button', '#tape']
      .map(s => getComputedStyle(document.querySelector(s)).fontFamily))
    assert.deepEqual(new Set(fonts), new Set(['Nunito, sans-serif']))
    await page.addStyleTag({content: 'html { filter: grayscale(1) }'})
    await snap('current-greyscale')
  } else {
    if (stage === 'C') {
      await still('style',0,'style')
      await page.addStyleTag({content:'html { filter: grayscale(1) }'})
      await snap('greyscale')
    }
    for (const [key,frame] of Object.entries(stillFrames)) await still(key,frame,key)
    const first = () => shot('first-drop')
    await start('catapult',100)
    await first()
    await grabTray('block'); await go(7.9,1.78); await first()
    await page.mouse.up(); await advance(35); await first()
    await advance(40); await first()
    await page.click('[data-mat=rubber]'); await advance(12); await first()
    await grabTray('ball'); await go(4.8,1.6); await first()
    await page.mouse.up(); await advance(62); await first()
    await advance(40); await first()
    await strip('first-drop','First drop')

    await start('tower',620)
    const topple = () => shot('topple')
    await topple()
    await go(6.5,5.55); await page.mouse.down(); await go(1.9,2.8)
    await advance(100); await topple()
    await page.mouse.up()
    for (const f of [776,807,828,860,920,1080]) {
      await advance(f-(await stats()).frame); await topple()
    }
    await strip('topple','Topple')

    await advance(1200-(await stats()).frame)
    const tape = await page.locator('#tape').boundingBox()
    const y = tape.y + tape.height/2
    await page.mouse.move(tape.x+tape.width-0.2,y); await page.mouse.down()
    for (const frame of [1200,1015,923,874,843,818,789,620]) {
      const x = tape.x+tape.width-(1200-frame)/1200*(tape.width-21)
      await page.mouse.move(x,y)
      assert.ok(Math.abs((await stats()).frame-frame)<=1)
      await shot('pull-back')
    }
    await page.mouse.up()
    await strip('pull-back','Pull-back')
  }
  if (stage === 'C') {
    const pairs = [
      ['A/style','style'], ['A/revised','style'],
      ['B/catapult','catapult'], ['B/domino','domino'],
      ['B/tower','tower'], ['B/topple/02','grab'],
      ['B/first-drop/02','placement'], ['B/topple/04','impact'],
      ['B/pull-back/05','scrub'], ['B/first-drop/03','dropped'],
    ]
    for (let i=0;i<pairs.length;i+=2) {
      // A fresh clone has no local reference images for comparison sheets.
      const pair = pairs.slice(i,i+2)
      if (pair.some(([before]) => !existsSync('reviews/'+before+'.png'))) continue
      const data = await Promise.all(pair.flatMap(([before,after])=>
        ['reviews/'+before+'.png',folder+'/'+after+'.png'].map(path=>readFile(path,'base64'))))
      const encoded = await page.evaluate(async data=>{
        const sheet = document.createElement('canvas')
        sheet.width=1440; sheet.height=900
        const c=sheet.getContext('2d')
        c.imageSmoothingQuality='high'
        for(const [j,b64] of data.entries()){
          const im = new Image()
          im.src='data:image/png;base64,'+b64
          await im.decode()
          if(im.width!==1440 || im.height!==900) throw new Error('Unexpected desktop capture dimensions')
          c.drawImage(im,(j%2)*720,Math.floor(j/2)*450,720,450)
        }
        c.fillStyle='#b8c2b9'; c.fillRect(719,0,2,900); c.fillRect(0,449,1440,2)
        return sheet.toDataURL().split(',')[1]
      },data)
      await writeFile(folder+'/pair-'+(i/2+1)+'.png',Buffer.from(encoded,'base64'))
    }
  }
  assert.deepEqual(errors, [])
}, {capture:true})

if(stage==='C') await browserRun(async (browser,url)=>{
  const page=await browser.newPage({...devices['iPhone 13'],viewport:{width:390,height:844}})
  await launchBoard(page,url,'?board=catapult&frames=150')
  await page.screenshot({path:folder+'/phone.png',scale:'css'})
},{engine:'webkit'})
