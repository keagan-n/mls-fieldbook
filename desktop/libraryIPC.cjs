const { ipcMain } = require('electron')

// Only the packaged main frame can use these operations. Native dialogs choose
// the paths. The OS keys, original PDFs and directory names stay in main.
function bindLibraryIPC(win, home, shelf) {
  const wc = win.webContents
  const handlers = []
  for (const action of ['bank', 'image', ...(shelf.transfer ? ['transfer'] : [])]) {
    const channel = 'fieldbook:library:' + action
    handlers.push(channel)
    ipcMain.handle(channel, async (event, value) => {
      if (
        wc.isDestroyed() ||
        event.sender !== wc ||
        wc.getURL() !== home ||
        !event.senderFrame ||
        event.senderFrame !== wc.mainFrame ||
        event.senderFrame.url !== home
      )
        throw Error('Unexpected library caller')
      try {
        return await shelf[action](value)
      } catch {
        // Only an absent bank returns null on the portable and legacy bridges.
        // Reject failures without passing source paths or the native error to the renderer.
        if (action === 'bank') throw Error('The selected study library could not be opened.')
        console.error('A private library entry could not be authenticated or read.')
        return null
      }
    })
  }
  win.once('closed', () => {
    for (const channel of handlers) ipcMain.removeHandler(channel)
  })
}

module.exports = { bindLibraryIPC }
