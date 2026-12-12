import { browserRun, launchBoard } from './browser.mjs'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

await browserRun(async (browser, url) => {
  const page = await browser.newPage({viewport:{width:1440,height:900}, acceptDownloads:true})
  const errors = []
  page.on('pageerror', e => errors.push(e))
  page.setDefaultTimeout(5000)
  const saved = () => page.evaluate(() => window.clatter.save())
  const stats = () => page.evaluate(() => window.clatter.stats())
  async function selectBoard(name) {
    await page.click('#boards')
    await page.getByRole('menuitem',{name}).click()
  }
  async function upload(data) {
    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(JSON.stringify(data))
    await page.click('#file')
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('menuitem',{name:/Import/}).click()
    await (await chooser).setFiles({name:'test.clatter.json',mimeType:'application/json',buffer})
  }
  async function refuse(data, reason) {
    const before = await saved()
    const statsBefore = await stats()
    await upload(data)
    await page.getByText(reason).waitFor()
    assert.deepEqual(await saved(), before)
    assert.equal((await stats()).latest,statsBefore.latest)
  }

  await launchBoard(page,url,'?frames=0')
  await page.evaluate(() => window.clatter.advance(80))
  await page.click('#pause')
  await page.click('#slow')
  await page.click('#gravity')
  const original = await saved()
  assert.ok(original.board.connectors.length > 0)
  assert.ok(original.board.pieces.some(p => p.vx || p.vy))
  await page.click('#file')
  const event = page.waitForEvent('download')
  await page.getByRole('menuitem',{name:/Export/}).click()
  const download = await event
  assert.equal(download.suggestedFilename(),'catapult.clatter.json')
  const path = '.checks/' + download.suggestedFilename()
  await download.saveAs(path)
  const buffer = await readFile(path)
  const data = JSON.parse(buffer.toString('utf8'))
  assert.deepEqual(data,{...original.board,paused:true,slow:true})

  await selectBoard('Blank board')
  const blank = await saved()
  await upload(buffer)
  await page.getByText(/Board imported/).waitFor()
  const expected = {...original,start:original.board,pendingStart:false}
  assert.deepEqual(await saved(), expected)
  assert.equal((await stats()).latest,0)
  await page.click('#undo')
  assert.deepEqual(await saved(),blank)
  await upload(buffer)
  await page.waitForFunction(() => window.clatter.stats().count > 0)
  await page.reload()
  await page.waitForFunction(() => window.clatter)
  assert.deepEqual(await saved(), expected)
  await page.click('#step')
  const beforeReset = await saved()
  await page.click('#reset')
  assert.deepEqual((await saved()).board,original.board)
  // Invalid inputs must never replace the board, discard history or break Undo.
  await page.evaluate(() => window.clatter.advance(10))
  await refuse(Buffer.from('not json'), /Couldn’t read the JSON/)
  await refuse({...data,version:2}, /not a Clatter board/)
  await refuse({...data,pieces:[...data.pieces,data.pieces[0]]}, /repeated item ID/)
  await refuse({...data,pieces:data.pieces.slice(1)}, /missing piece/)
  await refuse({...data,pieces:Array(601).fill(data.pieces[0])}, /too large/)
  await refuse(Buffer.alloc(2*1024*1024+1),/smaller than 2 MB/)
  await page.click('#undo')
  assert.deepEqual(await saved(),beforeReset)
  const custom = {...blank.board,name:'My <b>favourite</b> board'}
  await upload(custom)
  await page.waitForFunction(() => window.clatter.board().name.includes('favourite'))
  assert.equal(await page.locator('#board-name').innerText(),custom.name)
  assert.equal(await page.locator('#board-name b').count(),0)
  assert.deepEqual((await saved()).board,custom)
  // Named fixtures are intentionally isolated from the personal board.
  await launchBoard(page,url,'?board=tower&frames=16')
  await page.click('#gravity')
  await launchBoard(page,url,'?frames=0')
  assert.deepEqual((await saved()).board,custom)
  console.log('Real JSON download, re-import, undo, reload, reset, fixture isolation and 6 rejections OK.',buffer.length,'bytes')

  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('Storage unavailable') } })
  })
  await launchBoard(page,url,'?frames=0')
  await page.click('#gravity')
  await page.getByText(/Autosave unavailable/).waitFor()
  assert.equal((await stats()).gravity,false)
  await page.click('#mute')
  assert.equal((await stats()).audio.muted,true)
  await page.click('#undo')
  assert.equal((await stats()).gravity,true)
  assert.deepEqual(errors,[])
  console.log('Local storage blocked fallback OK')
}, {production:true,engine:process.env.ENGINE ?? 'chromium'})
