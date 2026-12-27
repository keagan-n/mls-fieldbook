// The selected encrypted snapshot is local to this OS account. A cancelled or
// invalid import cannot change the selection or replace a working library.
const { randomUUID } = require('node:crypto')
const { join, extname } = require('node:path')
const { lstat, mkdir, readFile, writeFile, rename, rm, mkdtemp } = require('node:fs/promises')
const fs = require('node:fs/promises')
const { privateBooks } = require('./privateBooks.cjs')
const { references } = require('./portableBooks.cjs')
const { linkedLibrary } = require('./studyBase.cjs')

async function info(path) {
  try {
    return await lstat(path)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}
function check(ok) {
  if (!ok) throw Error('Library unavailable')
}
function libraryTransfer(root, storage, plain, base, render, dialogs) {
  const marker = join(root, 'selected-library')
  const previous = join(root, 'Private Library')
  let active,
    staged,
    activation,
    busy = false,
    locked = false
  async function secure() {
    if (process.platform === 'linux' && storage.getSelectedStorageBackend?.() === 'basic_text')
      throw Error('OS storage unavailable')
    check(await storage.isAsyncEncryptionAvailable())
  }
  async function current() {
    if (active) return active
    const file = await info(marker)
    if (!file) return { shelf: plain, base, encrypted: false }
    check(file.isFile() && file.size < 100)
    const name = await readFile(marker, 'utf8')
    check(/^Library-[a-f0-9-]{36}$/.test(name))
    const folder = join(root, name)
    check((await info(folder))?.isDirectory() && (await info(join(folder, 'catalog.enc')))?.isFile())
    await secure()
    const shelf = privateBooks(folder, storage)
    return { shelf, base: shelf, encrypted: true }
  }
  let linked
  async function bank() {
    try {
      active = await current()
      linked = linkedLibrary(active.shelf, active.base, require('./studyLinks.json'), render)
      const data = await linked.bank()
      if (active.encrypted) check(data)
      return data
    } catch {
      locked = true
      return null
    }
  }
  async function discard() {
    if (activation) await activation
    const pending = staged
    staged = undefined
    if (pending) await rm(pending.folder, { recursive: true, force: true })
  }
  async function status() {
    if (locked) return { locked: true }
    const source = await current()
    const raw = await source.shelf.bank()
    const books = (await source.base.available()).size
    const legacy = !source.encrypted && (await info(join(previous, 'catalog.enc')))?.isFile()
    return {
      encrypted: source.encrypted,
      books,
      legacy: !!legacy,
      count: raw ? JSON.parse(raw).items.length : 0,
    }
  }
  async function preview(password) {
    await discard()
    const path = await dialogs.open()
    if (!path) return { cancelled: true }
    if (/\.(crdownload|part|download)$/i.test(path)) return { error: true, incomplete: true }
    const source = await lstat(path)
    check(extname(path).toLowerCase() === '.mlsbooks' && source.isFile())
    // Import writes a new snapshot beside the old one. Allow for the catalog
    // and filesystem allocation. Also catch ENOSPC if space changes later.
    const disk = await fs.statfs(root).catch(() => undefined)
    const requiredBytes = source.size + 8 * 1024 * 1024
    if (disk && disk.bavail >= 0 && disk.bsize > 0 && disk.bavail * disk.bsize < requiredBytes)
      return { error: true, space: true, requiredBytes }
    await secure()
    const name = 'Library-' + randomUUID()
    const folder = join(root, name)
    await mkdir(folder, { mode: 0o700 })
    staged = { folder, name }
    try {
      const shelf = privateBooks(folder, storage)
      await shelf.restore(path, password)
      const reopened = privateBooks(folder, storage)
      const raw = await reopened.bank()
      const ids = references(raw)
      const stats = await reopened.verify()
      check(ids.length === stats.images)
      const old = locked ? null : await (await current()).shelf.bank()
      if (old) {
        const next = new Map(JSON.parse(raw).items.map((item) => [item.id, item]))
        for (const item of JSON.parse(old).items) {
          const replacement = next.get(item.id)
          check(replacement && replacement.lessonId === item.lessonId && replacement.slot === item.slot)
        }
      }
      const imageDigests = await reopened.imageDigests()
      return {
        raw,
        count: JSON.parse(raw).items.length,
        books: stats.originals,
        images: stats.images,
        imageDigests,
      }
    } catch (error) {
      await discard()
      throw error
    }
  }
  async function commit() {
    check(staged)
    // The file chooser and final confirmation can be minutes apart.
    // Reopen and authenticate the staged files before changing the marker.
    await privateBooks(staged.folder, storage).verify()
    const temp = join(root, '.selection-' + randomUUID())
    try {
      await writeFile(temp, staged.name, { mode: 0o600, flag: 'wx', flush: true })
      await rename(temp, marker)
      staged = undefined
    } finally {
      await rm(temp, { force: true }).catch(() => {})
    }
    // Refresh on reload. Old data stays on disk for recovery.
    active = undefined
    locked = false
    return { ok: true }
  }
  async function save(password, includeBooks) {
    check(!locked && typeof includeBooks === 'boolean')
    const path = await dialogs.save()
    if (!path) return { cancelled: true }
    check(extname(path).toLowerCase() === '.mlsbooks' && !(await info(path)))
    const source = await current()
    const raw = await source.shelf.bank()
    check(raw)
    const images = references(raw).length
    let shelf = source.shelf
    let extraBooks, scratch
    try {
      if (!source.encrypted) {
        await secure()
        scratch = await mkdtemp(join(root, '.library-export-'))
        shelf = privateBooks(scratch, storage)
        await shelf.snapshot(source.shelf, includeBooks ? base : undefined)
        if (includeBooks && (await info(join(previous, 'catalog.enc')))?.isFile())
          extraBooks = privateBooks(previous, storage)
      }
      const hashes = includeBooks ? await shelf.available() : new Set()
      if (extraBooks) for (const hash of await extraBooks.available()) hashes.add(hash)
      await shelf.backup(path, password, { includeBooks, extraBooks })
      return { ok: true, count: JSON.parse(raw).items.length, images, books: hashes.size }
    } finally {
      if (scratch) await rm(scratch, { recursive: true, force: true })
    }
  }
  function failure(error) {
    return { error: true, space: error?.code === 'ENOSPC' }
  }
  async function transfer(request) {
    // A slow reload must never turn a second confirmation into a false
    // import failure. Keep the result until the next file selection.
    if (request?.op === 'activate' && activation) return activation
    if (request?.op === 'status') {
      if (activation) await activation
      return status().catch(failure)
    }
    if (busy) return { error: true }
    busy = true
    try {
      if (request?.op === 'cancel') {
        await discard()
        return { ok: true }
      }
      if (request?.op === 'activate') {
        activation = commit().catch(failure)
        const result = await activation
        if (!result.ok) activation = undefined
        return result
      }
      const password = request?.password
      check(
        typeof password === 'string' &&
          password.trim().length > 0 &&
          password.length >= 12 &&
          password.length <= 512,
      )
      if (request.op === 'import') {
        activation = undefined
        return await preview(password)
      }
      if (request.op === 'export') return await save(password, request.includeBooks)
      return { error: true }
    } catch (error) {
      return failure(error)
    } finally {
      busy = false
    }
  }
  return { bank, image: (id) => linked?.image(id) ?? null, transfer, discard }
}
function desktopTransfer(win, shelf, base, render) {
  const { app, dialog, safeStorage } = require('electron')
  const filters = [{ name: 'Encrypted Fieldbook library', extensions: ['mlsbooks'] }]
  const service = libraryTransfer(app.getPath('userData'), safeStorage, shelf, base, render, {
    async open() {
      const result = await dialog.showOpenDialog(win, {
        title: 'Import encrypted library',
        filters,
        properties: ['openFile'],
      })
      if (!result.canceled) return result.filePaths[0]
    },
    async save() {
      const result = await dialog.showSaveDialog(win, {
        title: 'Export encrypted library',
        filters,
        defaultPath: 'Fieldbook-Library.mlsbooks',
      })
      if (!result.canceled) return result.filePath
    },
  })
  win.once('closed', () => {
    void service.discard().catch(() => {})
  })
  return service
}
module.exports = { libraryTransfer, desktopTransfer }
