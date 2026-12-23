// Included only in "npm test" packages, never the release app.
app.once('browser-window-created', (_event, win) => {
  const wc = win.webContents
  win.on('ready-to-show', () => win.hide())
  wc.once('did-finish-load', async () => {
    try {
      const assert = require('node:assert/strict')
      const empty = await wc.executeJavaScript(`(async()=>[
         Object.keys(window.fieldbookLibrary).sort(),
         await window.fieldbookLibrary.bank(),
         await window.fieldbookLibrary.image('../catalog.enc')
       ])()`)
      assert.deepEqual(empty, [['bank', 'image'], null, null])
      const { safeStorage } = require('electron')
      if (process.platform !== 'linux' && (await safeStorage.isAsyncEncryptionAvailable())) {
        const root = app.getPath('userData')
        const { writeFile } = require('node:fs/promises')
        const id = '0123456789abcdef0123456789abcdef'
        const bank = JSON.stringify({ version: 1, items: [{ images: [{ id }] }], figures: {} })
        const image = Buffer.from('RIFF\x08\0\0\0WEBPVP8L')
        await writeFile(join(root, 'bank.json'), bank)
        await writeFile(join(root, id + '.webp'), image)
        const shelf = require('./privateBooks.cjs').privateBooks(
          join(root, 'Private Library'),
          safeStorage,
        )
        await shelf.importPack(root)
        const values = await wc.executeJavaScript(`(async()=>[
          await window.fieldbookLibrary.bank(),
          Array.from(await window.fieldbookLibrary.image('${id}')),
          await window.fieldbookLibrary.image('f'.repeat(32))
        ])()`)
        assert.deepEqual(values, [bank, Array.from(image), null])
        console.log('Encrypted study pack accessible through named operations')
      }
      const result = await wc.executeJavaScript(`(async()=>{
        localStorage.setItem("probe","ok")
        return [
          document.getElementById("root")?.textContent,
          typeof require,
          localStorage.getItem("probe"),
          (await fetch("/main.cjs")).status
        ]
      })()`)
      assert.deepEqual(result, ['MLS Fieldbook fixture', 'undefined', 'ok', 403])
      console.log('Fixture passed: module loaded, isolated renderer, local storage, restricted paths')
      app.exit(0)
    } catch (error) {
      console.error(error)
      app.exit(1)
    }
  })
})
setTimeout(() => app.exit(1), 15000)
