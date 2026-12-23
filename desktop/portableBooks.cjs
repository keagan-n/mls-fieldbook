// The prompt-free study file stores the supplied bank and its referenced WebPs.
// No credentials, PDF archive, OS keystore, or access to the installed edition.
// Digests detect damaged files. They cannot establish who produced the content.
const { createHash, randomUUID } = require('node:crypto')
const { lstat, mkdir, open, rename, rm } = require('node:fs/promises')
const { join } = require('node:path')

const zlib = require('node:zlib')
const { promisify } = require('node:util')
const compress = promisify(zlib.brotliCompress)
const decompress = promisify(zlib.brotliDecompress)
const magic = Buffer.from('MLSSTUD1')
const packed = Buffer.from('MLSSTUD2')
const maxBank = 64 * 1024 * 1024
const maxImage = 16 * 1024 * 1024
const isId = (id) => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id)
const digest = (bytes) => createHash('sha256').update(bytes).digest()
function requireValid(ok) {
  if (!ok) throw Error('Invalid portable study pack')
}
function references(text) {
  const bank = JSON.parse(text)
  const ids = new Set()
  const cases = new Set()
  const validText = (v) => typeof v === 'string' && v.trim().length > 0 && v.length < 10000
  function collect(images) {
    requireValid(Array.isArray(images) && images.length <= 8)
    for (const image of images) {
      requireValid(isId(image?.id) && validText(image.label))
      ids.add(image.id)
    }
  }
  // Lesson membership and reserved mock slots are also checked by the renderer.
  requireValid(
    bank?.version === 1 &&
      Array.isArray(bank.items) &&
      bank.items.length > 0 &&
      bank.items.length <= 15000,
  )
  for (const item of bank.items) {
    requireValid(typeof item?.id === 'string' && /^LX[0-9a-f]{20}$/.test(item.id) && !cases.has(item.id))
    cases.add(item.id)
    requireValid(validText(item.lessonId) && validText(item.stem) && validText(item.explanation))
    requireValid(
      Array.isArray(item.options) &&
        item.options.length === 4 &&
        item.options.every(validText) &&
        new Set(item.options).size === 4,
    )
    if (item.images !== undefined) {
      collect(item.images)
      requireValid(item.images.every((image) => image.label === 'Case figure'))
    }
    if (item.reviewImages !== undefined) collect(item.reviewImages)
  }
  requireValid(bank.figures && typeof bank.figures === 'object' && !Array.isArray(bank.figures))
  for (const sections of Object.values(bank.figures)) {
    requireValid(Array.isArray(sections))
    for (const images of sections) collect(images)
  }
  requireValid(ids.size <= 32000)
  return [...ids].sort()
}
async function regularFile(path, limit) {
  const stat = await lstat(path)
  requireValid(stat.isFile() && stat.size > 0 && stat.size <= limit)
  const file = await open(path, 'r')
  try {
    const bytes = await readAt(file, 0, stat.size)
    requireValid((await file.stat()).size === bytes.length)
    return bytes
  } finally {
    await file.close()
  }
}
async function readAt(file, position, length) {
  const bytes = Buffer.alloc(length)
  let n = 0
  while (n < length) {
    const { bytesRead } = await file.read(bytes, n, length - n, position + n)
    requireValid(bytesRead > 0)
    n += bytesRead
  }
  return bytes
}
// Each record has a 32-bit byte count, SHA-256 and original bytes. The JSON
// comes first. Its sorted, distinct image IDs determine the remaining records.
async function append(file, bytes) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(bytes.length)
  await file.writeFile(Buffer.concat([length, digest(bytes)]))
  await file.writeFile(bytes)
}
async function record(file, offset, limit) {
  const header = await readAt(file, offset, 36)
  const length = header.readUInt32BE()
  requireValid(length > 0 && length <= limit)
  return { position: offset + 36, length, hash: header.subarray(4) }
}
async function load(file, entry) {
  const bytes = await readAt(file, entry.position, entry.length)
  requireValid(digest(bytes).equals(entry.hash))
  return bytes
}
const decode = (bytes) => new TextDecoder('utf-8', { fatal: true }).decode(bytes)
function checkImage(bytes) {
  requireValid(bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP')
}
async function inspect(path, full) {
  const info = await lstat(path)
  requireValid(info.isFile())
  const file = await open(path, 'r')
  try {
    const header = await readAt(file, 0, magic.length)
    requireValid(header.equals(magic) || header.equals(packed))
    const first = await record(file, magic.length, maxBank)
    const stored = await load(file, first)
    const bank = decode(
      header.equals(packed) ? await decompress(stored, { maxOutputLength: maxBank }) : stored,
    )
    let offset = first.position + first.length
    const images = new Map()
    for (const id of references(bank)) {
      const entry = await record(file, offset, maxImage)
      if (full) checkImage(await load(file, entry))
      images.set(id, entry)
      offset = entry.position + entry.length
    }
    requireValid(info.size === offset)
    return { bank, images, size: offset }
  } finally {
    await file.close()
  }
}

function portableBooks(directory) {
  const path = join(directory, 'study.mlsstudy')
  let current
  async function index() {
    if (current) return current
    try {
      requireValid((await lstat(directory)).isDirectory())
      current = await inspect(path, false)
      return current
    } catch (error) {
      if (error.code === 'ENOENT') return null
      throw error
    }
  }
  async function importPack(source) {
    requireValid((await lstat(source)).isDirectory())
    const bank = await regularFile(join(source, 'bank.json'), maxBank)
    const ids = references(decode(bank))
    await mkdir(directory, { recursive: true, mode: 0o700 })
    requireValid((await lstat(directory)).isDirectory())
    const temp = join(directory, randomUUID() + '.tmp')
    const output = await open(temp, 'wx', 0o600)
    try {
      try {
        const smaller = await compress(bank, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } })
        const useBrotli = smaller.length < bank.length * 0.99
        await output.writeFile(useBrotli ? packed : magic)
        await append(output, useBrotli ? smaller : bank)
        for (const id of ids) {
          const bytes = await regularFile(join(source, id + '.webp'), maxImage)
          checkImage(bytes)
          await append(output, bytes)
        }
        await output.sync()
      } finally {
        await output.close()
      }
      const next = await inspect(temp, true)
      await rename(temp, path)
      current = next
    } catch (error) {
      await rm(temp, { force: true })
      throw error
    }
  }
  async function image(id) {
    if (!isId(id)) return null
    const entry = (await index())?.images.get(id)
    if (!entry) return null
    const file = await open(path, 'r')
    try {
      return await load(file, entry)
    } finally {
      await file.close()
    }
  }
  async function verify() {
    requireValid((await lstat(directory)).isDirectory())
    const result = await inspect(path, true)
    return {
      bank: true,
      cases: JSON.parse(result.bank).items.length,
      images: result.images.size,
      size: result.size,
    }
  }
  return { importPack, verify, bank: async () => (await index())?.bank ?? null, image }
}
module.exports = { portableBooks, references }
