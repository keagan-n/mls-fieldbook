const { contextBridge, ipcRenderer } = require('electron')

const commands = new Set([
  'Study',
  'Library',
  'Exams',
  'Progress',
  'export',
  'preferences',
  'resume',
  'guide',
])
contextBridge.exposeInMainWorld('fieldbookDesktop', {
  onCommand(handler) {
    if (typeof handler !== 'function') throw new TypeError('A menu handler is required')
    const listener = (_event, command) => {
      if (commands.has(command)) handler(command)
    }
    ipcRenderer.on('fieldbook:menu', listener)
    return () => ipcRenderer.removeListener('fieldbook:menu', listener)
  },
})
