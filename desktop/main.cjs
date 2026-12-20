const { app, BrowserWindow, protocol, session, shell } = require('electron')
const { readFile } = require('node:fs/promises')
const { join, extname } = require('node:path')
const links = new Set(require('./links.json'))
const home = 'fieldbook://study/index.html'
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
function createWindow() {
  const win = new BrowserWindow({
    width: 1320,
    height: 900,
    minWidth: 760,
    minHeight: 560,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      devTools: false,
    },
  })
  const contents = win.webContents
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
  app.quit()
} else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  })
  app.whenReady().then(() => {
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
