const { app, ipcMain, shell } = require('electron')
const { readFileSync } = require('node:fs')
const { lstat } = require('node:fs/promises')
const { join } = require('node:path')
const { createUpdater } = require('./controller.cjs')
const { backups } = require('./install.cjs')
const { latest } = require('./feed.cjs')

function bindUpdates(win, home) {
  const wc = win.webContents
  const profile = app.getPath('userData')
  const trusted = () => !wc.isDestroyed() && wc.getURL() === home
  let canQuit = false
  const updater = createUpdater({
    target: process.platform + '-' + process.arch,
    current: app.getVersion(),
    profile,
    exe: app.getPath('exe'),
    publicKey: readFileSync(join(__dirname, 'public.pem')),
    notify: (state) => {
      if (trusted()) wc.send('fieldbook:update-state', state)
    },
    quit: () => {
      canQuit = true
      wc.session.flushStorageData()
      app.quit()
    },
  })
  let ready
  let firstCheck
  let repeat
  function schedule() {
    // A failed background request never opens a dialog or blocks study.
    const check = () => {
      if (['idle', 'current', 'updated', 'error'].includes(updater.status().phase)) void updater.check()
    }
    if (updater.status().phase === 'idle') firstCheck = setTimeout(check, 5000)
    repeat = setInterval(check, 6 * 60 * 60 * 1000)
  }
  const actions = {
    status: () => updater.status(),
    check: () => {
      void updater.check()
      return updater.status()
    },
    install: (snapshot) => {
      void updater.install(snapshot)
      return updater.status()
    },
    cancel: () => updater.cancel(),
    backups: async () => {
      const path = backups(profile)
      if (!(await lstat(path).catch(() => undefined))?.isDirectory()) return false
      return (await shell.openPath(path)) === ''
    },
    releases: () => shell.openExternal(latest),
  }
  const channels = []
  for (const [verb, run] of Object.entries(actions)) {
    const channel = 'fieldbook:updates:' + verb
    channels.push(channel)
    ipcMain.handle(channel, async (event, value) => {
      if (
        !trusted() ||
        event.sender !== wc ||
        !event.senderFrame ||
        event.senderFrame !== wc.mainFrame ||
        event.senderFrame.url !== home
      )
        throw Error('Unexpected update caller')
      // The first request arrives after React has rendered. Acknowledge the
      // replacement only then, so a failed page load keeps the old copy.
      ready ??= updater.initialize().then(schedule)
      await ready
      return run(value)
    })
  }
  win.on('close', (event) => {
    if (!canQuit && ['downloading', 'installing'].includes(updater.status().phase)) {
      event.preventDefault()
      win.show()
    }
  })
  win.once('closed', () => {
    clearTimeout(firstCheck)
    clearInterval(repeat)
    for (const channel of channels) ipcMain.removeHandler(channel)
  })
}
module.exports = { bindUpdates }
