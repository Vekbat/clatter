import { browserRun, launchBoard, position } from './browser.mjs'
import assert from 'node:assert/strict'

await browserRun(async (browser,url)=>{
  const page = await browser.newPage({ viewport:{width:1440,height:900} })
  const errors = []
  page.on('pageerror', e => errors.push(e))
  const stats = () => page.evaluate(() => window.clatter.stats())
  const board = () => page.evaluate(() => window.clatter.board())
  const time = () => page.evaluate(() => Math.round(performance.now()))
  async function drop(shape,material,x) {
    const tray = await page.locator('[data-tool='+shape+']').boundingBox()
    const p = await position(page,x,1.75)
    const before = await stats()
    await page.mouse.move(tray.x+tray.width/2,tray.y+tray.height/2)
    await page.mouse.down()
    await page.mouse.move(p.x,p.y,{steps:14})
    const caption = await page.locator('#hint').innerText()
    assert.match(caption, new RegExp('Release to drop the ' + material + ' ' + shape))
    const release = await time()
    await page.mouse.up()
    const part = (await board()).pieces.at(-1)
    assert.equal(part.material,material)
    assert.equal(part.shape,shape)
    assert.equal((await stats()).count,before.count+1)
    // A starter can make an unrelated sound while the new piece is
    // falling. Require a voice onset on the frame its own fall reverses.
    const landing = await page.evaluate(({material,id}) => new Promise((resolve,reject)=>{
      let previous
      const stop = performance.now()+4500
      function measure() {
        const state = window.clatter.stats()
        const piece = window.clatter.board().pieces.at(-1)
        const voices = state.audio.counts[material]
        if (piece.id!==id) return reject(new Error('Lost the dropped piece'))
        if (previous && previous.vy>5 && piece.y>8.35 && piece.vy<1) {
          if (voices<=previous.voices) return reject(new Error('No voice on the floor impact'))
          return resolve({heardByMixer:Math.round(performance.now()),y:+piece.y.toFixed(3),
            incoming:+previous.vy.toFixed(2),outgoing:+piece.vy.toFixed(2)})
        }
        if (performance.now()>stop) return reject(new Error('No floor impact measured'))
        previous = {vy:piece.vy,voices}
        requestAnimationFrame(measure)
      }
      measure()
    }),{material,id:part.id})
    return {material,shape,release,...landing}
  }

  // Run the opening board at wall-clock speed with no fixture or frame overrides.
  await launchBoard(page,url)
  assert.equal((await board()).name,'Catapult')
  const ready = await time()
  const one = await drop('block','wood',8)
  assert.doesNotMatch(await page.locator('#hint').innerText(),/lever/)
  await page.click('[data-mat=rubber]')
  const two = await drop('ball','rubber',12.18)
  assert.ok(two.heardByMixer<10000)
  console.log('Scripted first two drops. Milliseconds since navigation', { ready, one, two })
  await launchBoard(page,url,'?board=blank&frames=0')
  await page.click('#pause')
  await page.click('[data-mat=ice]')
  await page.click('[data-size="2"]')
  await page.click('[data-tool=block]')
  const p = await position(page,5,4)
  await page.mouse.click(p.x,p.y)
  await page.mouse.move(0,0)
  const evidence = await page.evaluate(() => {
    const wall = document.querySelector('#wall'), toys = document.querySelector('#toys')
    const c = document.createElement('canvas').getContext('2d')
    c.canvas.width = wall.width; c.canvas.height = wall.height
    c.drawImage(wall,0,0)
    const scale = wall.width/16
    const value = (ctx,x,y) => {
      const [r,g,b] = ctx.getImageData(Math.round(x*scale),Math.round(y*scale),1,1).data
      return Math.round(r*0.2126 + g*0.7152 + b*0.0722)
    }
    const contrast = () => value(c,5.14,4) - value(c,5,4)
    const bare = contrast()
    c.drawImage(toys,(wall.width-toys.width)/2,(wall.height-toys.height)/2)
    const throughIce = contrast()
    return {bare,throughIce,retainedPercent:Math.round(throughIce*100/bare)}
  })
  console.log('Pegboard hole contrast in luma levels', evidence)
  assert.ok(evidence.bare>30 && evidence.retainedPercent>=60)
  assert.deepEqual(errors,[])
},{production:true,engine:process.env.ENGINE ?? 'chrome'})
