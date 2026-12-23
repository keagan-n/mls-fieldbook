// Isolated, in-memory session with no preload or native bridge. Never register
// document routes in the learner session. Callers serialize requests.
const { WebContentsView, session } = require('electron')
const { readFile } = require('node:fs/promises')
const { join } = require('node:path')
const origin = 'fieldbook://figure/'
const assets = new Set(['draw.mjs', 'pdf.min.mjs', 'pdf.worker.min.mjs'])
const policy =
  "default-src 'none'; script-src 'self'; connect-src 'self'; font-src blob:; img-src data: blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
function reply(content, type) {
  return new Response(content, {
    headers: {
      'Content-Type': type,
      'Content-Security-Policy': policy,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
async function renderRegion(bytes, box) {
  const isolated = session.fromPartition('fieldbook-figure', { cache: false })
  isolated.setPermissionCheckHandler(() => false)
  isolated.setPermissionRequestHandler((_wc, _permission, reply) => reply(false))
  const view = new WebContentsView({
    webPreferences: {
      session: isolated,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      devTools: false,
    },
  })
  const wc = view.webContents
  wc.setWindowOpenHandler(() => ({ action: 'deny' }))
  for (const event of ['will-navigate', 'will-redirect', 'will-attach-webview'])
    wc.on(event, (e) => e.preventDefault())
  let timer
  try {
    isolated.protocol.handle('fieldbook', async ({ url, method }) => {
      if (method === 'GET' && url.startsWith(origin)) {
        const name = url.slice(origin.length)
        if (name === 'index.html')
          return reply('<!doctype html><script type="module" src="./draw.mjs"></script>', 'text/html')
        if (name === 'input') return reply(bytes, 'application/octet-stream')
        if (assets.has(name)) return reply(await readFile(join(__dirname, name)), 'text/javascript')
      }
      return new Response(null, { status: 403 })
    })
    const draw = async () => {
      await wc.loadURL(origin + 'index.html')
      if (wc.getURL() !== origin + 'index.html') throw Error('Invalid figure origin')
      const data = await wc.executeJavaScript('globalThis.draw(' + JSON.stringify(box) + ')')
      if (!(data instanceof Uint8Array) || data.length > 16 * 1024 * 1024)
        throw Error('Invalid figure output')
      const result = Buffer.from(data)
      if (result.toString('ascii', 0, 4) !== 'RIFF' || result.toString('ascii', 8, 12) !== 'WEBP')
        throw Error('Invalid figure type')
      return result
    }
    return await Promise.race([
      draw(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('Figure render timeout')), 30000)
      }),
    ])
  } finally {
    clearTimeout(timer)
    if (!wc.isDestroyed()) wc.close()
    isolated.protocol.unhandle('fieldbook')
  }
}
module.exports = { renderRegion }
