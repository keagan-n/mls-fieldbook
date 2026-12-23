const { app, BrowserWindow, Menu, protocol, session, shell } = require('electron')
const { readFile } = require('node:fs/promises')
const { join, extname } = require('node:path')
const portable = require('./package.json').fieldbookPortable === true
// Never probe an OS-backed store on a normal launch, even when a previous
// installation has one. Only an explicit encrypted operation can load it.
const encrypted =
  !portable &&
  process.argv.some(
    (arg) => arg === '--encrypted-library' || /^--(?:import|verify|restore|backup)-private-/.test(arg),
  )
const { bindLibrary, hasLibraryCommand, runLibraryCommand } = encrypted
  ? require('./bookAccess.cjs')
  : require('./portableAccess.cjs')
const links = new Set(require('./links.json'))
const home = 'fieldbook://study/index.html'
const updatesEnabled = !portable && require('./package.json').fieldbookUpdates === true
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
}
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'fieldbook',
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
])
app.enableSandbox()

async function serve({ url, method }) {
  const u = new URL(url)
  const name = u.pathname
  const type = mime[extname(name)]
  if (
    method !== 'GET' ||
    u.host !== 'study' ||
    u.username ||
    u.password ||
    !type ||
    !(name === '/index.html' || /^\/assets\/[\w-][\w.-]*$/.test(name))
  ) {
    return new Response(null, { status: 403 })
  }
  try {
    return new Response(await readFile(join(__dirname, 'web', name)), {
      headers: {
        'Content-Type': type,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      },
    })
  } catch {
    return new Response(null, { status: 404 })
  }
}
function external(url) {
  if (typeof url === 'string' && url.startsWith('https://') && links.has(url)) {
    shell.openExternal(url).catch((error) => console.error(error.message))
  }
}
function installMenu() {
  const mac = process.platform === 'darwin'
  const item = (id, label, accelerator) => ({
    id,
    label,
    ...(accelerator ? { accelerator } : {}),
    click() {
      const win = BrowserWindow.getAllWindows()[0]
      if (win && !win.isDestroyed() && win.webContents.getURL() === home) {
        win.webContents.send('fieldbook:menu', id)
      }
    },
  })
  const preferences = item('preferences', 'Exam preferences…', 'CmdOrCtrl+,')
  const separator = { type: 'separator' }
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      ...(mac
        ? [
            {
              label: app.name,
              submenu: [
                { role: 'about' },
                separator,
                preferences,
                separator,
                { role: 'services' },
                separator,
                { role: 'hide' },
                { role: 'hideOthers' },
                { role: 'unhide' },
                separator,
                { role: 'quit' },
              ],
            },
          ]
        : []),
      {
        label: 'File',
        submenu: [
          item('resume', 'Return to study', 'CmdOrCtrl+Shift+R'),
          item('export', 'Export progress…', 'CmdOrCtrl+Shift+S'),
          ...(!mac ? [separator, preferences] : []),
          separator,
          { role: mac ? 'close' : 'quit' },
        ],
      },
      { role: 'editMenu' },
      {
        label: 'Go',
        submenu: ['Study', 'Library', 'Exams', 'Progress'].map((page, index) =>
          item(page, page, 'CmdOrCtrl+' + (index + 1)),
        ),
      },
      {
        label: 'View',
        submenu: [
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          separator,
          { role: 'togglefullscreen' },
        ],
      },
      { role: 'windowMenu' },
      {
        role: 'help',
        submenu: [
          item('guide', 'Exam guide'),
          ...(updatesEnabled ? [item('updates', 'Check for updates…')] : []),
          {
            label: 'Get the latest desktop release…',
            click: () =>
              shell
                .openExternal('https://github.com/keagan-n/mls-fieldbook/releases/latest')
                .catch((error) => console.error(error.message)),
          },
          ...(!mac ? [separator, { role: 'about' }] : []),
        ],
      },
    ]),
  )
}
function createWindow() {
  const win = new BrowserWindow({
    width: 1320,
    height: 900,
    minWidth: 760,
    minHeight: 560,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      devTools: false,
      additionalArguments: [
        ...(updatesEnabled ? ['--fieldbook-updates'] : []),
        ...(!portable && !encrypted ? ['--library-transfer'] : []),
      ],
    },
  })
  const contents = win.webContents
  bindLibrary(win, home)
  if (updatesEnabled) require('./updates/bind.cjs').bindUpdates(win, home)
  contents.setWindowOpenHandler(({ url }) => {
    external(url)
    return { action: 'deny' }
  })
  contents.on('will-navigate', (event, url) => {
    event.preventDefault()
    external(url)
  })
  contents.on('will-redirect', (event) => event.preventDefault())
  contents.on('will-attach-webview', (event) => event.preventDefault())
  win.once('ready-to-show', () => win.show())
  win.loadURL(home).catch((error) => {
    console.error(error)
    app.exit(1)
  })
}
if (!app.requestSingleInstanceLock()) {
  if (hasLibraryCommand) {
    console.error('Close MLS Fieldbook before managing the private library.')
    app.exit(1)
  } else app.quit()
} else if (hasLibraryCommand) {
  app
    .whenReady()
    .then(runLibraryCommand)
    .then(() => app.exit(0))
    .catch((error) => {
      console.error(
        !encrypted
          ? 'Study library operation failed. Check the folder, bank and images.'
          : 'Private library operation failed. Check the files, OS key store and passphrase.',
        error.code || error.name,
      )
      app.exit(1)
    })
} else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  })
  app.whenReady().then(() => {
    if (process.platform === 'win32')
      app.setAppUserModelId(
        portable ? 'io.github.keagan-n.mls-fieldbook.portable' : 'io.github.keagan-n.mls-fieldbook',
      )
    app.setAboutPanelOptions({
      applicationName: 'MLS Fieldbook',
      applicationVersion: app.getVersion(),
      copyright: 'Independent study software · Clinical review pending',
    })
    installMenu()
    protocol.handle('fieldbook', serve)
    session.defaultSession.setPermissionCheckHandler(() => false)
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, reply) => reply(false))
    createWindow()
    app.on('activate', () => {
      if (!BrowserWindow.getAllWindows().length) createWindow()
    })
  })
  app.on('window-all-closed', () => app.quit())
}
