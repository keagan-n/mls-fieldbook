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
  'updates',
])
const updates = {
  status: () => ipcRenderer.invoke('fieldbook:updates:status'),
  check: () => ipcRenderer.invoke('fieldbook:updates:check'),
  install(expected) {
    const snapshot = window.localStorage.getItem('mls-fieldbook.profile.v1')
    if (typeof expected !== 'string' || snapshot !== expected) throw Error('Saved progress changed')
    return ipcRenderer.invoke('fieldbook:updates:install', snapshot)
  },
  cancel: () => ipcRenderer.invoke('fieldbook:updates:cancel'),
  backups: () => ipcRenderer.invoke('fieldbook:updates:backups'),
  releases: () => ipcRenderer.invoke('fieldbook:updates:releases'),
  subscribe(handler) {
    if (typeof handler !== 'function') throw new TypeError('An update handler is required')
    const listener = (_event, state) => handler(state)
    ipcRenderer.on('fieldbook:update-state', listener)
    return () => ipcRenderer.removeListener('fieldbook:update-state', listener)
  },
}
contextBridge.exposeInMainWorld('fieldbookDesktop', {
  updates: process.argv.includes('--fieldbook-updates') ? updates : undefined,
  onCommand(handler) {
    if (typeof handler !== 'function') throw new TypeError('A menu handler is required')
    const listener = (_event, command) => {
      if (commands.has(command)) handler(command)
    }
    ipcRenderer.on('fieldbook:menu', listener)
    return () => ipcRenderer.removeListener('fieldbook:menu', listener)
  },
})

contextBridge.exposeInMainWorld('fieldbookLibrary', {
  bank: () => ipcRenderer.invoke('fieldbook:library:bank'),
  image: (id) =>
    typeof id === 'string' && /^[a-f0-9]{32}$/.test(id)
      ? ipcRenderer.invoke('fieldbook:library:image', id)
      : Promise.resolve(null),
})

if (process.argv.includes('--library-transfer')) {
  contextBridge.exposeInMainWorld('fieldbookTransfer', {
    status: () => ipcRenderer.invoke('fieldbook:library:transfer', { op: 'status' }),
    inspect: (password) => ipcRenderer.invoke('fieldbook:library:transfer', { op: 'import', password }),
    save: (password, includeBooks) =>
      ipcRenderer.invoke('fieldbook:library:transfer', { op: 'export', password, includeBooks }),
    activate: () => ipcRenderer.invoke('fieldbook:library:transfer', { op: 'activate' }),
    cancel: () => ipcRenderer.invoke('fieldbook:library:transfer', { op: 'cancel' }),
  })
}
