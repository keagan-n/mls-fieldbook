// Per-user storage only. A book is immutable. Publish new files by committing the
// encrypted catalog last so a failed import cannot replace a working collection.
const {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
} = require('node:crypto')
const { lstat, mkdir, open, readFile, readdir, rename, rm } = require('node:fs/promises')
const { join, basename, extname } = require('node:path')
const { promisify } = require('node:util')
const { brotliCompress, brotliDecompress, constants } = require('node:zlib')

const compress = promisify(brotliCompress)
const decompress = promisify(brotliDecompress)
const derive = promisify(scrypt)
const block = 1024 * 1024
const overhead = 12 + 16
const limit = 300_000_000
const magic = Buffer.from('MLSBOOK1')
const maxIndex = 16 * block
const imageId = /^[a-f0-9]{32}$/
const imageFile = /^[a-f0-9]{32}\.webp$/
const parts = Symbol('backup parts')
const maxBank = 64 * block
const maxImage = 16 * block

function validateHeader(kind, data) {
  if (kind === 'pdf') check(data.subarray(0, 1024).includes('%PDF-'))
  if (kind === 'image')
    check(data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP')
}
function parseBank(data, files) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(data)
  const bank = JSON.parse(text)
  check(bank?.version === 1 && Array.isArray(bank.items) && bank.items.length > 0)
  check(bank.figures && typeof bank.figures === 'object' && !Array.isArray(bank.figures))
  // The renderer validates lesson IDs and question semantics. Require a complete
  // set of local files before superseding the last working snapshot.
  if (files) {
    function images(list = []) {
      check(
        Array.isArray(list) &&
          list.every(
            (f) => typeof f?.id === 'string' && imageId.test(f.id) && files.has(f.id + '.webp'),
          ),
      )
    }
    for (const item of bank.items) {
      images(item.images)
      images(item.reviewImages)
    }
    for (const sections of Object.values(bank.figures)) {
      check(Array.isArray(sections))
      for (const section of sections) images(section)
    }
  }
  return text
}

function check(ok) {
  if (!ok) throw Error('Invalid private library data')
}
function seal(key, bytes, label) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, nonce)
  cipher.setAAD(Buffer.from(label))
  const encrypted = Buffer.concat([cipher.update(bytes), cipher.final()])
  return Buffer.concat([nonce, cipher.getAuthTag(), encrypted])
}
function unseal(key, bytes, label) {
  const cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12))
  cipher.setAAD(Buffer.from(label))
  cipher.setAuthTag(bytes.subarray(12, overhead))
  return Buffer.concat([cipher.update(bytes.subarray(overhead)), cipher.final()])
}
function number(n) {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(n)
  return b
}
async function backupKey(password, salt) {
  check(typeof password === 'string' && password.length >= 12 && password.length <= 512)
  return derive(password, salt, 32, { N: 131072, r: 8, p: 1, maxmem: 192 * block })
}
async function exact(input, start, length) {
  const data = Buffer.alloc(length)
  let offset = 0
  while (offset < length) {
    const { bytesRead } = await input.read(data, offset, length - offset, start + offset)
    check(bytesRead > 0)
    offset += bytesRead
  }
  return data
}
async function writeNew(path, fill) {
  const file = await open(path, 'wx', 0o600)
  try {
    try {
      await fill(file)
      await file.sync()
    } finally {
      await file.close()
    }
  } catch (error) {
    await rm(path, { force: true })
    throw error
  }
}
// Each block has its own nonce and authentication tag. Bind it to the
// document and its position. A negative length means uncompressed bytes.
function label(book, i) {
  return 'MLSBOOK1:' + book.digest + ':' + i
}
function validate(books) {
  check(Array.isArray(books) && books.length <= 32768)
  const ids = new Set(),
    names = new Set()
  for (const b of books) {
    check(typeof b.id === 'string' && /^[a-f0-9-]{36}$/.test(b.id) && !ids.has(b.id))
    ids.add(b.id)
    check(typeof b.digest === 'string' && /^[a-f0-9]{64}$/.test(b.digest))
    check(['pdf', 'bank', 'image'].includes(b.kind))
    if (b.kind === 'bank') check(b.title === 'bank.json' && b.size <= maxBank)
    if (b.kind === 'image') check(imageFile.test(b.title) && b.size <= maxImage)
    const identity = b.kind === 'pdf' ? b.digest : b.title
    check(!names.has(identity))
    names.add(identity)
    check(typeof b.title === 'string' && b.title.length > 0 && b.title.length <= 300)
    check(typeof b.key === 'string' && /^[a-f0-9]{64}$/.test(b.key))
    check(Number.isInteger(b.size) && b.size > 0 && b.size <= limit)
    check(Array.isArray(b.blocks) && b.blocks.length === Math.ceil(b.size / block))
    let stored = 0
    for (const n of b.blocks) {
      check(Number.isInteger(n) && Math.abs(n) > overhead && Math.abs(n) <= block + overhead)
      stored += Math.abs(n)
    }
    check(stored === b.stored)
  }
  return books
}
async function decode(b, i, data) {
  const raw = unseal(Buffer.from(b.key, 'hex'), data, label(b, i))
  const length = Math.min(block, b.size - i * block)
  const plain = b.blocks[i] < 0 ? raw : await decompress(raw, { maxOutputLength: length })
  check(plain.length === length)
  return plain
}
async function verifyCopy(b, input, offset, output, files) {
  const hash = createHash('sha256')
  const json = []
  for (const [i, n] of b.blocks.entries()) {
    const data = await exact(input, offset, Math.abs(n))
    const plain = await decode(b, i, data)
    if (i === 0) validateHeader(b.kind, plain)
    if (b.kind === 'bank') json.push(plain)
    hash.update(plain)
    if (output) await output.writeFile(data)
    offset += data.length
  }
  check(hash.digest('hex') === b.digest)
  if (b.kind === 'bank') parseBank(Buffer.concat(json), files)
}

function privateBooks(directory, safeStorage) {
  const catalog = join(directory, 'catalog.enc')
  const location = (id) => join(directory, id + '.bin')
  let current
  async function load() {
    if (current) return current
    await mkdir(directory, { recursive: true, mode: 0o700 })
    check((await lstat(directory)).isDirectory())
    const info = await lstat(catalog).catch((error) => {
      if (error.code === 'ENOENT') return null
      throw error
    })
    if (!info) return []
    check(info.isFile() && info.size <= maxIndex)
    const data = await readFile(catalog)
    const end = 4 + data.readUInt32BE()
    check(end > 4 && end < data.length)
    const { result } = await safeStorage.decryptStringAsync(data.subarray(4, end))
    const index = unseal(Buffer.from(result, 'base64'), data.subarray(end), 'Fieldbook catalog 1')
    current = validate(JSON.parse(index.toString('utf8')))
    return current
  }
  async function commit(books) {
    const key = randomBytes(32)
    const wrapped = await safeStorage.encryptStringAsync(key.toString('base64'))
    check((await safeStorage.decryptStringAsync(wrapped)).result === key.toString('base64'))
    const entries = seal(key, Buffer.from(JSON.stringify(validate(books))), 'Fieldbook catalog 1')
    const data = Buffer.concat([number(wrapped.length), wrapped, entries])
    check(data.length <= maxIndex)
    const temp = join(directory, randomUUID() + '.tmp')
    await writeNew(temp, (handle) => handle.writeFile(data))
    try {
      await rename(temp, catalog)
      current = books
    } catch (error) {
      await rm(temp, { force: true })
      throw error
    }
  }
  async function merge(additions, replaceStudy = false) {
    const original = await load()
    const books = original.filter((b) => !replaceStudy || b.kind === 'pdf')
    const identity = (b) => (b.kind === 'pdf' ? b.digest : b.title)
    const saved = new Map(books.map((b) => [identity(b), b.digest]))
    const written = []
    try {
      await additions(async (book, fill) => {
        if (saved.has(identity(book))) {
          check(saved.get(identity(book)) === book.digest)
          return false
        }
        book.id = randomUUID()
        const path = location(book.id)
        await writeNew(path, fill)
        written.push(path)
        saved.set(identity(book), book.digest)
        books.push(book)
        return true
      })
      if (written.length) {
        const files = new Set(books.map((b) => b.title))
        for (const b of books.slice(books.length - written.length)) await verifyFile(b, files)
        await commit(books)
      }
      if (written.length && replaceStudy) {
        for (const old of original)
          if (old.kind !== 'pdf') await rm(location(old.id), { force: true }).catch(() => {})
      }
      return written.length
    } catch (error) {
      await Promise.all(written.map((path) => rm(path, { force: true })))
      throw error
    }
  }
  async function store(put, path, title, kind, files) {
    const info = await lstat(path)
    check(
      info.isFile() &&
        info.size > 0 &&
        info.size <= (kind === 'bank' ? maxBank : kind === 'image' ? maxImage : limit),
    )
    const bytes = await readFile(path)
    check(bytes.length === info.size)
    await storeBytes(put, bytes, title, kind, files)
  }
  async function storeBytes(put, bytes, title, kind, files) {
    check(
      Buffer.isBuffer(bytes) &&
        bytes.length > 0 &&
        bytes.length <= (kind === 'bank' ? maxBank : kind === 'image' ? maxImage : limit),
    )
    validateHeader(kind, bytes)
    if (kind === 'bank') parseBank(bytes, files)
    const key = randomBytes(32)
    const book = {
      kind,
      title,
      size: bytes.length,
      digest: createHash('sha256').update(bytes).digest('hex'),
      key: key.toString('hex'),
      stored: 0,
      blocks: [],
    }
    await put(book, async (file) => {
      for (let start = 0; start < bytes.length; start += block) {
        const plain = bytes.subarray(start, start + block)
        const compressed =
          kind === 'image'
            ? plain
            : await compress(plain, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } })
        const use = compressed.length < plain.length * 0.99
        const data = seal(key, use ? compressed : plain, label(book, book.blocks.length))
        await file.writeFile(data)
        book.blocks.push(use ? data.length : -data.length)
        book.stored += data.length
      }
    })
  }
  async function add(paths, titles = []) {
    return merge(async (put) => {
      for (const [position, path] of paths.entries()) {
        check(extname(path).toLowerCase() === '.pdf')
        await store(put, path, titles[position] || basename(path, extname(path)) || 'PDF', 'pdf')
      }
    })
  }
  async function importPack(folder) {
    check((await lstat(folder)).isDirectory())
    const files = await readdir(folder)
    const images = files.filter((f) => imageFile.test(f))
    check(files.includes('bank.json') && images.length <= 32000)
    return merge(async (put) => {
      await store(put, join(folder, 'bank.json'), 'bank.json', 'bank', new Set(images))
      for (const name of images) await store(put, join(folder, name), name, 'image')
    }, true)
  }
  async function asset(name) {
    const entry = (await load()).find((b) => b.kind !== 'pdf' && b.title === name)
    if (!entry) return null
    const chunks = []
    for (let start = 0; start < entry.size; start += 4 * block)
      chunks.push(await read(entry.id, start, Math.min(start + 4 * block, entry.size)))
    const bytes = Buffer.concat(chunks)
    check(createHash('sha256').update(bytes).digest('hex') === entry.digest)
    return bytes
  }
  async function bank() {
    const bytes = await asset('bank.json')
    return bytes ? parseBank(bytes) : null
  }
  async function image(id) {
    if (typeof id !== 'string' || !imageId.test(id)) return null
    return asset(id + '.webp')
  }
  async function verifyFile(book, files) {
    const file = await open(location(book.id), 'r')
    try {
      check((await file.stat()).size === book.stored)
      await verifyCopy(book, file, 0, undefined, files)
    } finally {
      await file.close()
    }
  }
  async function verify() {
    const books = await load()
    const files = new Set(books.map((b) => b.title))
    for (const book of books) await verifyFile(book, files)
    return {
      originals: books.filter((b) => b.kind === 'pdf').length,
      images: books.filter((b) => b.kind === 'image').length,
      bank: books.some((b) => b.kind === 'bank'),
      size: books.reduce((n, b) => n + b.size, 0),
      stored: books.reduce((n, b) => n + b.stored, 0),
    }
  }
  async function read(id, begin, end) {
    const b = (await load()).find((book) => book.id === id)
    check(
      b &&
        Number.isInteger(begin) &&
        Number.isInteger(end) &&
        begin >= 0 &&
        begin < end &&
        end <= b.size &&
        end - begin <= 4 * block,
    )
    const first = Math.floor(begin / block)
    let offset = b.blocks.slice(0, first).reduce((s, n) => s + Math.abs(n), 0)
    const file = await open(location(id), 'r')
    try {
      const chunks = []
      for (let i = first; i * block < end; i++) {
        const data = await exact(file, offset, Math.abs(b.blocks[i]))
        chunks.push(await decode(b, i, data))
        offset += data.length
      }
      return Buffer.concat(chunks).subarray(begin - first * block, end - first * block)
    } finally {
      await file.close()
    }
  }
  async function remove(id) {
    const books = await load()
    check(books.some((b) => b.kind === 'pdf' && b.id === id))
    await commit(books.filter((b) => b.id !== id))
    await rm(location(id), { force: true })
  }
  async function snapshot(shelf, base) {
    const raw = await shelf.bank()
    const ids = require('./portableBooks.cjs').references(raw)
    const files = new Set(ids.map((id) => id + '.webp'))
    await merge(async (put) => {
      await storeBytes(put, Buffer.from(raw), 'bank.json', 'bank', files)
      for (const id of ids) await storeBytes(put, await shelf.image(id), id + '.webp', 'image')
      if (base)
        for (const hash of await base.available()) {
          await storeBytes(put, await base.load(hash), hash, 'pdf')
        }
    })
  }
  async function available() {
    return new Set((await list()).map((entry) => entry.digest))
  }
  async function volume(hash) {
    const entry = (await list()).find((book) => book.digest === hash)
    check(entry)
    const chunks = []
    for (let start = 0; start < entry.size; start += 4 * block)
      chunks.push(await read(entry.id, start, Math.min(start + 4 * block, entry.size)))
    const data = Buffer.concat(chunks)
    check(createHash('sha256').update(data).digest('hex') === hash)
    return data
  }
  async function entries() {
    return (await load()).map((book) => ({ book, path: location(book.id) }))
  }
  async function backup(path, password, { includeBooks = true, extraBooks } = {}) {
    const selected = (await entries()).filter(({ book }) => includeBooks || book.kind !== 'pdf')
    if (includeBooks && extraBooks) {
      const seen = new Set(selected.map(({ book }) => book.digest))
      for (const file of await extraBooks[parts]()) {
        if (file.book.kind === 'pdf' && !seen.has(file.book.digest)) selected.push(file)
      }
    }
    const books = validate(selected.map((entry) => entry.book))
    check(books.length)
    const salt = randomBytes(16)
    const key = await backupKey(password, salt)
    const index = seal(key, Buffer.from(JSON.stringify(books)), 'MLSBOOK1')
    check(index.length <= maxIndex)
    await writeNew(path, async (output) => {
      await output.writeFile(Buffer.concat([magic, salt, number(index.length), index]))
      for (const { book, path: source } of selected) {
        const input = await open(source, 'r')
        try {
          await verifyCopy(book, input, 0, output)
        } finally {
          await input.close()
        }
      }
    })
  }
  async function restore(path, password) {
    const input = await open(path, 'r')
    try {
      const info = await input.stat()
      check(info.isFile())
      const header = await exact(input, 0, 28)
      check(header.subarray(0, 8).equals(magic))
      const length = header.readUInt32BE(24)
      check(length > overhead && length <= maxIndex)
      const key = await backupKey(password, header.subarray(8, 24))
      const index = unseal(key, await exact(input, 28, length), 'MLSBOOK1')
      const books = validate(JSON.parse(index.toString('utf8')))
      let offset = 28 + length
      check(books.reduce((s, b) => s + b.stored, offset) === info.size)
      return await merge(async (put) => {
        for (const b of books) {
          if (!(await put(b, (file) => verifyCopy(b, input, offset, file))))
            await verifyCopy(b, input, offset)
          offset += b.stored
        }
      })
    } finally {
      await input.close()
    }
  }
  async function list() {
    return (await load())
      .filter((b) => b.kind === 'pdf')
      .map(({ id, title, size, stored, digest }) => ({ id, title, size, stored, digest }))
  }
  async function imageDigests() {
    return Object.fromEntries(
      (await load()).filter((b) => b.kind === 'image').map((b) => [b.title.slice(0, -5), b.digest]),
    )
  }
  return {
    list,
    imageDigests,
    add,
    read,
    remove,
    backup,
    restore,
    importPack,
    bank,
    image,
    verify,
    snapshot,
    available,
    load: volume,
    [parts]: entries,
  }
}
module.exports = { privateBooks }
