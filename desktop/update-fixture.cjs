// Appended ONLY to a disposable predecessor by test-update.mjs.
// The replacement is the normal, uninstrumented release build.
;(() => {
  const assert = require('node:assert/strict')
  const fs = require('node:fs')
  const profile = app.getPath('userData')
  const source = join(profile, 'signed-test-feed.json')
  const snapshot = join(profile, 'expected.json')
  const inspect = fs.existsSync(snapshot)
  if (!profile.includes('fieldbook-upgrade-') || !fs.existsSync(join(profile, 'test-only'))) {
    throw Error('Expected an isolated test profile')
  }
  if (fs.existsSync(source)) {
    const network = require('./updates/transport.cjs')
    const { fetchFeed, download } = network
    const stream = (filename) =>
      Object.assign(fs.createReadStream(filename), { statusCode: 200, headers: {} })
    network.fetchFeed = (key) => fetchFeed(key, () => stream(source))
    network.download = (...args) => download(...args, () => stream(join(profile, 'test.zip')))
  }
  const system = require('./updates/install.cjs')
  const apply = system.apply
  system.apply = async (options) => {
    try {
      await apply(options)
      console.log('Verified bundle, started the native helper and received its ready signal.')
    } catch (error) {
      console.error('Test handoff failed', error)
      throw error
    }
  }
  app.once('browser-window-created', (_event, win) => {
    const wc = win.webContents
    win.on('ready-to-show', () => win.hide())
    wc.once('did-finish-load', async () => {
      try {
        const run = (body) => wc.executeJavaScript('(async()=>{' + helpers + '\n' + body + '})()')
        const helpers = `
          const tick=()=>new Promise(resolve=>setTimeout(resolve,75))
          async function waitFor(get,label){
            for(let i=0;i<500;i++){
              const el=get()
              if(el)return el
              await tick()
            }
            throw Error('Missing '+label+' / '+document.querySelector('dialog')?.textContent)
          }
          const press=async label=>{
            const b=await waitFor(()=>[...document.querySelectorAll("button")].find(el=>el.textContent.trim()===label&&!el.disabled&&el.offsetWidth),label)
            b.click()
            await tick()
          }
          const profile=()=>localStorage.getItem('mls-fieldbook.profile.v1')
          await waitFor(()=>document.querySelector("h1"),"study")
        `
        if (inspect) {
          const saved = await run('return profile()')
          assert.equal(saved, fs.readFileSync(snapshot, 'utf8'))
          await run(`
            await press('Resume practice')
            await waitFor(()=>document.querySelector('.feedback'), 'recovered feedback')
            await waitFor(()=>document.querySelector('.save-lesson[aria-pressed="true"]'),'related lesson')
          `)
          console.log('Cold launch restored the same profile, case, choice, feedback and reading list.')
          app.exit(0)
          return
        }
        const raw = await run(`
          await press('Start practice')
          const answer=await waitFor(()=>document.querySelector(".choice"),"answer")
          answer.click()
          await press("Check answer")
          await press("Save lesson")
          await press("Save & exit")
          await waitFor(()=>document.querySelector('.update-strip'),'automatic check')
          await press('Later')
          if(document.querySelector('.update-strip'))throw Error('Later did not dismiss')
          return profile()
        `)
        const data = JSON.parse(raw)
        assert.equal(data.log.length, 1)
        assert.equal(data.readingList.length, 1)
        fs.writeFileSync(snapshot, raw, { flag: 'wx' })
        Menu.getApplicationMenu().getMenuItemById('updates').click()
        await run(`
          await waitFor(()=>document.querySelector('dialog li'),'signed notes')
          await press('Update and restart')
        `)
        console.log('Automatic check, Later, manual check, release notes and restart action succeeded.')
        setInterval(async () => {
          if (wc.isDestroyed()) return
          const status = await wc
            .executeJavaScript('window.fieldbookDesktop.updates.status()')
            .catch(() => null)
          if (status?.phase === 'error') {
            console.error('Update failed', status.error)
            app.exit(1)
          }
        }, 500)
      } catch (error) {
        console.error(error)
        app.exit(1)
      }
    })
  })
  setTimeout(() => {
    console.error('Update fixture timed out')
    app.exit(1)
  }, 180_000)
})()
