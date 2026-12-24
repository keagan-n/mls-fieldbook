// Included only in transient local tests. Test data and downloads live in the
// isolated profile that package.mjs removes after the process exits.
app.once('browser-window-created', (_event, win) => {
  const wc = win.webContents
  // Keep the hidden test window's short UI waits on the foreground clock.
  // Throttled timers can exhaust the smoke test budget on headless Mac runners.
  wc.setBackgroundThrottling(false)
  const assert = require('node:assert/strict')
  let pass = 0
  const fail = (err) => {
    console.error(err)
    app.exit(1)
  }
  win.on('ready-to-show', () => win.hide())
  wc.on('did-finish-load', async () => {
    try {
      const download = join(app.getPath('userData'), 'saved-backup.json')
      if (pass === 2) {
        const fresh = await wc.executeJavaScript(`(async () => {
          for(let i=0;i<80;i++){
            if(document.querySelector("h1")?.textContent==="Choose sections")return JSON.parse(localStorage.getItem("mls-fieldbook.profile.v1"))
            await new Promise(resolve=>setTimeout(resolve,50))
          }
          throw Error("Reset did not survive a renderer reload")
        })()`)
        assert.deepEqual(fresh, { version: 1, log: [], recent: [], saved: [], read: [], notes: {} })
        console.log('Desktop checks passed, including reset and same-page reload.')
        app.exit(0)
        return
      }
      if (pass === 1) {
        wc.session.once('will-download', (_event, item) => {
          item.setSavePath(download)
          item.once('done', async (_, state) => {
            try {
              assert.equal(state, 'completed')
              const backup = JSON.parse(await readFile(download, 'utf8'))
              assert.equal(backup.log.length, 1)
              assert.equal(backup.session.phase, 'feedback')
              assert.equal(backup.session.stream.subjects.length, 3)
              assert.deepEqual(backup.plan.topics, ['book-photometry'])
              assert.deepEqual(backup.readingList, ['book-photometry'])
              assert.deepEqual(backup.session.stream.topics, backup.plan.topics)
              console.log(
                'Desktop checks passed. Bundled content, isolated renderer, topic selection, worked cases, recovery, feedback and backup export.',
              )
              await wc.executeJavaScript(`(async()=>{
                const wait=()=>new Promise(resolve=>setTimeout(resolve,60))
                async function press(label){
                  const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===label&&x.offsetWidth&&!x.disabled)
                  if(!b)throw Error("Missing "+label)
                  b.click()
                  await wait()
                }
                const raw=()=>localStorage.getItem("mls-fieldbook.profile.v1")
                const before=raw()
                await press("Start fresh")
                await press("Cancel")
                if(raw()!==before)throw Error("Cancelled reset changed saved progress")
                await press("Start fresh")
                await press("Reset progress")
                for(let i=0;i<40;i++){
                  if(document.querySelector('h1')?.textContent==="Choose sections"&&
                    !document.querySelector("dialog[open]")&&
                    document.querySelector('.profile-notice [role="status"]')?.textContent.includes('Progress reset')&&
                    JSON.parse(raw()).log.length===0)return
                  await wait()
                }
                throw Error("Progress screen did not reset. Saved answers: "+JSON.parse(raw()).log.length)
              })()`)
              console.log(
                'Cancelled reset kept progress. Confirmed reset cleared the screen and local data.',
              )
              pass = 2
              void wc.executeJavaScript('window.location.reload()').catch(() => {})
            } catch (err) {
              fail(err)
            }
          })
        })
      }
      const facts = await wc.executeJavaScript(`(async()=>{
    const tick=()=>new Promise(resolve=>setTimeout(resolve,50))
    async function waitFor(find,name){
      for(let i=0;i<80;i++){const el=find();if(el)return el;await tick()}
      throw Error("Missing "+name)
    }
    const press=async name=>{
     const b=await waitFor(()=>[...document.querySelectorAll("button")].find(el=>el.textContent.includes(name)&&!el.disabled&&el.offsetWidth),name)
     b.click()
     await tick()
    }
    const first=await waitFor(()=>document.querySelector("h1"),"heading")
    const result=[first.textContent,typeof require,(await fetch("/main.cjs")).status,typeof window.fieldbookDesktop?.onCommand,typeof window.ipcRenderer]
    if(${pass}===0){
      await press("Choose topics")
      const topic=await waitFor(()=>document.querySelector('dialog input[aria-label="Transmittance and absorbance"]'),"chemistry topic")
      topic.click()
      await press("Use 1 topic")
      await press("Start practice")
      const answer=await waitFor(()=>document.querySelector(".choice"),"answer")
      answer.click()
      await press("Check answer")
      await waitFor(()=>document.querySelector(".feedback"),"feedback")
      await press("Save lesson")
      await waitFor(()=>document.querySelector('.lesson-tools .manage-list'),"saved reading list")
      await press("Read lesson")
      await waitFor(()=>document.querySelector("article h1")?.textContent==="Transmittance and absorbance","linked lesson")
      await waitFor(()=>document.querySelectorAll("article .walkthrough li").length>=3,"three steps")
      await press("Back to question")
      await waitFor(()=>document.querySelector(".feedback"),"return to answer")
      await document.fonts.ready
      result.push(document.fonts.check('16px "DM Sans Variable"'))
    }else{
      await press("Resume practice")
      await waitFor(()=>document.querySelector(".feedback"),"recovered feedback")
      await waitFor(()=>document.querySelector('.actions .save-lesson[aria-pressed="true"]'),"recovered reading list")
      await press("Save & exit")
      await waitFor(()=>document.querySelector('.topic-cards button')?.textContent.includes('Transmittance and absorbance'),"saved topic")
    }
    return result
   })()`)
      const base = [
        pass === 0 ? 'Choose sections' : 'Continue practice',
        'undefined',
        403,
        'function',
        'undefined',
      ]
      if (pass === 0) {
        assert.deepEqual(facts, [...base, true])
        pass++
        wc.reload()
      } else {
        assert.deepEqual(facts, base)
        const menu = Menu.getApplicationMenu()
        const trigger = (id) => menu.getMenuItemById(id).click()
        trigger('Progress')
        await wc.executeJavaScript(`(async()=>{
          for(let i=0;i<100;i++) {
            if(document.querySelector('h1')?.textContent==='Progress')return
            await new Promise(resolve=>setTimeout(resolve,40))
          }
          throw Error('Desktop navigation command failed')
        })()`)
        trigger('export')
      }
    } catch (err) {
      fail(err)
    }
  })
})
setTimeout(() => {
  console.error('Desktop checks timed out')
  app.exit(1)
}, 120_000)
