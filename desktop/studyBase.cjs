// Append-only, content-addressed source library for prompt-free installations.
// A matching edition is necessary but never sufficient to request an image.
// Only the mappings shipped with the app authorize specific rectangles.
const { createHash, randomUUID } = require('node:crypto')
const { lstat, mkdir, readFile, readdir, rename, rm, writeFile } = require('node:fs/promises')
const { join } = require('node:path')
const { promisify } = require('node:util')
const zlib = require('node:zlib')
const compress = promisify(zlib.brotliCompress)
const decompress = promisify(zlib.brotliDecompress)
const maxBytes = 300_000_000
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const isBook = (value) => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
function check(ok) {
  if (!ok) throw Error('Invalid local resource')
}
async function directory(path) {
  check((await lstat(path)).isDirectory())
}
async function boundedRead(path, limit) {
  const stat = await lstat(path)
  check(stat.isFile() && stat.size > 0 && stat.size <= limit)
  const bytes = await readFile(path)
  check(bytes.length === stat.size)
  return bytes
}
async function readVolume(path, hash) {
  const file = await boundedRead(path, maxBytes + 13)
  check(file.subarray(0, 8).equals(Buffer.from('MLSBASE1')) && file[8] <= 1)
  const size = file.readUInt32BE(9)
  check(size > 0 && size <= maxBytes)
  const body = file.subarray(13)
  const data = file[8] ? await decompress(body, { maxOutputLength: size }) : body
  check(data.length === size && digest(data) === hash)
  return data
}
function studyBase(root) {
  const volumes = join(root, 'Volumes')
  function path(hash) {
    check(isBook(hash))
    return join(volumes, hash + '.mlsbase')
  }
  async function available() {
    const files = new Set()
    try {
      await directory(root)
      await directory(volumes)
      for (const entry of await readdir(volumes, { withFileTypes: true })) {
        if (entry.isFile() && /^[a-f0-9]{64}\.mlsbase$/.test(entry.name))
          files.add(entry.name.slice(0, 64))
      }
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    return files
  }
  async function load(hash) {
    await directory(root)
    await directory(volumes)
    return readVolume(path(hash), hash)
  }
  async function add(source) {
    await directory(source)
    const files = (await readdir(source, { recursive: true, withFileTypes: true })).filter(
      (f) => f.isFile() && /\.pdf$/i.test(f.name),
    )
    check(files.length > 0)
    await mkdir(root, { recursive: true, mode: 0o700 })
    await directory(root)
    await mkdir(volumes, { recursive: true, mode: 0o700 })
    await directory(volumes)
    let added = 0
    for (const entry of files) {
      const bytes = await boundedRead(join(entry.parentPath, entry.name), maxBytes)
      check(bytes.subarray(0, 1024).includes('%PDF-') && bytes.subarray(-4096).includes('%%EOF'))
      const hash = digest(bytes)
      const dest = path(hash)
      try {
        await readVolume(dest, hash)
        continue
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
      const smaller = await compress(bytes, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } })
      const compressed = smaller.length < 0.99 * bytes.length
      const header = Buffer.alloc(13)
      header.write('MLSBASE1')
      header[8] = Number(compressed)
      header.writeUInt32BE(bytes.length, 9)
      const temp = join(volumes, randomUUID() + '.tmp')
      try {
        await writeFile(temp, Buffer.concat([header, compressed ? smaller : bytes]), {
          mode: 0o600,
          flag: 'wx',
          flush: true,
        })
        await readVolume(temp, hash)
        await rename(temp, dest)
        added++
      } finally {
        await rm(temp, { force: true })
      }
    }
    return added
  }
  async function verify() {
    await directory(root)
    await directory(volumes)
    const hashes = await available()
    check(hashes.size > 0)
    let inputBytes = 0
    let storedBytes = 0
    for (const hash of hashes) {
      inputBytes += (await load(hash)).length
      storedBytes += (await lstat(path(hash))).size
    }
    return { books: hashes.size, inputBytes, storedBytes }
  }
  return { add, available, load, verify }
}

function reference(link) {
  const { book, page, x, y, width, height } = link
  check(isBook(book) && Number.isSafeInteger(page) && page > 0 && page <= 100000)
  check(
    [x, y, width, height].every((n) => Number.isFinite(n) && n >= 0 && n <= 20000) &&
      width >= 1 &&
      height >= 1,
  )
  const box = { page, x, y, width, height }
  const id = digest(JSON.stringify(['region-v1', book, box])).slice(0, 32)
  return { id, book, box }
}
function linkedLibrary(shelf, base, links, render) {
  // Reserved illustrations must come from the mapped PDF bytes. Imported
  // files, labels and pointers cannot stand in for an unavailable edition.
  const managed = (id) => typeof id === 'string' && /^(book|volume)-/.test(id)
  const reserved = new Set(
    links.filter((link) => managed(link.lessonId)).map((link) => reference(link).id),
  )
  let allowed = new Map()
  let pending
  async function bank() {
    allowed = new Map()
    let raw = await shelf.bank()
    if (!raw) return raw
    const pack = JSON.parse(raw)
    let stripped = false
    for (const id of Object.keys(pack.figures)) {
      if (!managed(id)) continue
      delete pack.figures[id]
      stripped = true
    }
    if (stripped) raw = JSON.stringify(pack)
    if (!links.length) return raw
    try {
      const hashes = await base.available()
      if (!hashes.size) return raw
      const next = new Map()
      const items = new Map(pack.items.map((item) => [item.id, item]))
      for (const link of links) {
        if (!hashes.has(link.book)) continue
        const ref = reference(link)
        const { lessonId, section, caseId, role, label } = link
        check(typeof label === 'string' && label.trim() && label.length < 10000)
        let list
        if (caseId) {
          const item = items.get(caseId)
          if (!item) continue
          check(role === 'images' || role === 'reviewImages')
          list = item[role] ??= []
        } else {
          check(typeof lessonId === 'string' && /^[a-z0-9-]+$/.test(lessonId))
          check(Number.isInteger(section) && section >= 0 && section < 100)
          const blocks = (pack.figures[lessonId] ??= [])
          while (blocks.length <= section) blocks.push([])
          list = blocks[section]
        }
        const caption = role === 'images' ? 'Case figure' : label
        if (
          list.length >= 8 ||
          list.some((f) => f.id === ref.id || (role !== 'images' && f.label === caption))
        )
          continue
        // Only mapped study illustrations may carry pointers, never case figures.
        const pointers = !caseId && link.pointers
        list.push({ id: ref.id, label: caption, ...(pointers ? { pointers } : {}) })
        next.set(ref.id, ref)
      }
      allowed = next
      return next.size ? JSON.stringify(pack) : raw
    } catch {
      // A damaged optional volume must not disable the already provisioned bank.
      return raw
    }
  }
  // Serialize PDF work and coalesce repeat requests. Retain a small number
  // of rendered images in memory, never the original PDF or a disk cache.
  const cache = new Map()
  async function image(id) {
    const ref = allowed.get(id)
    if (!ref) return reserved.has(id) ? null : shelf.image(id)
    if (cache.has(id)) return cache.get(id)
    const job = Promise.resolve(pending).then(async () => {
      const picture = await render(await base.load(ref.book), ref.box)
      check(picture?.length > 12 && picture.length <= 16 * 1024 * 1024)
      return picture
    })
    pending = job.then(
      () => undefined,
      () => undefined,
    )
    cache.set(id, job)
    try {
      const result = await job
      if (cache.size > 8) cache.delete(cache.keys().next().value)
      return result
    } catch (error) {
      cache.delete(id)
      throw error
    }
  }
  return { bank, image }
}
module.exports = { studyBase, linkedLibrary }
