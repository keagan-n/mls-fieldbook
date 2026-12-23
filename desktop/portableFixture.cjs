// Appended only to the synthetic local-library fixture.
require('electron').app.once('browser-window-created', (_event, win) => {
  const assert = require('node:assert/strict')
  const wc = win.webContents
  win.on('ready-to-show', () => win.hide())
  wc.once('did-finish-load', async () => {
    const { app } = require('electron')
    try {
      const { join } = require('node:path')
      const root = app.commandLine.getSwitchValue('user-data-dir')
      const profile = require('./package.json').fieldbookPortable
        ? join(root, 'MLS Fieldbook Portable')
        : root
      const { realpathSync } = require('node:fs')
      assert.equal(realpathSync(app.getPath('userData')), realpathSync(profile))
      assert.equal(realpathSync(app.getPath('sessionData')), realpathSync(profile))
      const result = await wc.executeJavaScript(`(async()=>{
       localStorage.setItem('probe','ok')
       const lib=window.fieldbookLibrary
       return [typeof require,localStorage.getItem('probe'),(await fetch('/main.cjs')).status,
         typeof window.fieldbookDesktop.updates,await lib.bank(),await lib.image('../catalog.enc')]
    })()`)
      assert.deepEqual(result, ['undefined', 'ok', 403, 'undefined', null, null])
      const { writeFile } = require('node:fs/promises')
      const id = '0'.repeat(32)
      const bank = JSON.stringify({
        version: 1,
        items: [
          {
            id: 'LX' + '1'.repeat(20),
            lessonId: 'demo',
            stem: 'Demo?',
            explanation: 'Answer',
            options: ['A', 'B', 'C', 'D'],
            images: [{ id, label: 'Case figure' }],
          },
        ],
        figures: {},
      })
      const image = Buffer.from('RIFF\x08\0\0\0WEBPVP8L')
      await writeFile(join(root, 'bank.json'), bank)
      await writeFile(join(root, id + '.webp'), image)
      await require('./portableBooks.cjs').portableBooks(join(profile, 'Study Library')).importPack(root)
      const values = await wc.executeJavaScript(
        `(async()=>[await window.fieldbookLibrary.bank(),Array.from(await window.fieldbookLibrary.image('${id}'))])()`,
      )
      assert.deepEqual(values, [bank, Array.from(image)])
      // A subsequent mapping can use a previously unreferenced region of
      // an already provisioned book. The study window never sees the PDF.
      let pdf = '%PDF-1.4\n'
      const ops = '1 0 0 rg 20 40 30 50 re f\n'
      const objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources <<>> /Contents 4 0 R >>',
        '<< /Length ' + ops.length + ' >>\nstream\n' + ops + 'endstream',
      ]
      let table = 'xref\n0 5\n0000000000 65535 f \n'
      for (const [i, obj] of objects.entries()) {
        table += String(pdf.length).padStart(10, '0') + ' 00000 n \n'
        pdf += i + 1 + ' 0 obj\n' + obj + '\nendobj\n'
      }
      pdf += table + 'trailer\n<< /Root 1 0 R /Size 5 >>\nstartxref\n' + pdf.length + '\n%%EOF\n'
      await writeFile(join(root, 'example.pdf'), pdf)
      const base = require('./studyBase.cjs').studyBase(join(profile, 'Study Library'))
      assert.equal(await base.add(root), 1)
      assert.equal(await wc.executeJavaScript('window.fieldbookLibrary.bank()'), bank)
      const [book] = await base.available()
      require('./studyLinks.json').push({
        book,
        page: 1,
        x: 20,
        y: 10,
        width: 30,
        height: 50,
        label: 'Example',
        lessonId: 'demo',
        section: 0,
      })
      const pixel = await wc.executeJavaScript(`(async()=>{
        const lib=window.fieldbookLibrary
        const ref = JSON.parse(await lib.bank()).figures.demo[0][0]
        const bytes = await lib.image(ref.id)
        const image = await createImageBitmap(new Blob([bytes],{type:'image/webp'}))
        const c=document.createElement('canvas').getContext('2d')
        c.drawImage(image,0,0)
        return [image.width,image.height,c.getImageData(45,75,1,1).data[1]<5,(await fetch('fieldbook://figure/input').catch(()=>null))?.ok || false]
      })()`)
      assert.deepEqual(pixel, [90, 150, true, false])
      const transferAvailable = await wc.executeJavaScript("typeof window.fieldbookTransfer==='object'")
      assert.equal(transferAvailable, !require('./package.json').fieldbookPortable)
      if (transferAvailable) {
        const stats = await wc.executeJavaScript('window.fieldbookTransfer.status()')
        assert.equal(stats.count, 1)
        assert.equal(stats.encrypted, false)
        assert.equal(stats.books, 1)
      }
      console.log(
        'Local fixture passed: isolated profile, clean first launch, existing content and later figure',
      )
      app.exit(0)
    } catch (error) {
      console.error(error)
      app.exit(1)
    }
  })
})
setTimeout(() => require('electron').app.exit(1), 47000)
