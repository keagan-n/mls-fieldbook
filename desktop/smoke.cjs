// Included only in transient local tests. Test data and downloads live in the
// isolated profile that package.mjs removes after the process exits.
app.once('browser-window-created', (_event, win) => {
  const wc = win.webContents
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
              console.log(
                'Desktop checks passed. Offline content, isolated renderer, first case, recovery, feedback and real backup export.',
              )
              app.exit(0)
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
    const result=[first.textContent,typeof require,(await fetch("/main.cjs")).status]
    if(${pass}===0){
      await press("Start practice")
      const answer=await waitFor(()=>document.querySelector(".choice"),"answer")
      answer.click()
      await press("Check answer")
      await waitFor(()=>document.querySelector(".feedback"),"feedback")
      await document.fonts.ready
      result.push(document.fonts.check('16px "DM Sans Variable"'))
    }else{
      await press("Resume practice")
      await waitFor(()=>document.querySelector(".feedback"),"recovered feedback")
      await press("Save & exit")
      await press("Progress")
    }
    return result
   })()`)
      const base = [pass === 0 ? 'Choose sections' : 'Continue practice', 'undefined', 403]
      if (pass === 0) {
        assert.deepEqual(facts, [...base, true])
        pass++
        wc.reload()
      } else {
        assert.deepEqual(facts, base)
        await wc.executeJavaScript(
          `[...document.querySelectorAll('button')].find(el=>el.textContent.includes('Export progress')).click()`,
        )
      }
    } catch (err) {
      fail(err)
    }
  })
})
setTimeout(() => {
  console.error('Desktop checks timed out')
  app.exit(1)
}, 60000)
