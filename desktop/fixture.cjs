// Included only in "npm test" packages, never the release app.
app.once('browser-window-created', (_event, win) => {
  const wc = win.webContents
  win.on('ready-to-show', () => win.hide())
  wc.once('did-finish-load', async () => {
    try {
      const result = await wc.executeJavaScript(`(async()=>{
        localStorage.setItem("probe","ok")
        return [
          document.getElementById("root")?.textContent,
          typeof require,
          localStorage.getItem("probe"),
          (await fetch("/main.cjs")).status
        ]
      })()`)
      require('node:assert/strict').deepEqual(result, ['MLS Fieldbook fixture', 'undefined', 'ok', 403])
      console.log('Fixture passed: module loaded, isolated renderer, local storage, restricted paths')
      app.exit(0)
    } catch (error) {
      console.error(error)
      app.exit(1)
    }
  })
})
setTimeout(() => app.exit(1), 15000)
