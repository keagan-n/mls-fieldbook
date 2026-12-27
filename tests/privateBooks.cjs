const test = require('node:test')
const assert = require('node:assert/strict')
const { mkdtemp, readFile, writeFile, readdir, rm } = require('node:fs/promises')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { randomBytes, createHash } = require('node:crypto')
const { privateBooks } = require('../desktop/privateBooks.cjs')

async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'private-books-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const store = {
    encryptStringAsync: async (s) => Buffer.from(s),
    decryptStringAsync: async (b) => ({ result: b.toString() }),
  }
  const file = join(root, 'Private volume.pdf')
  const bytes = Buffer.concat([
    Buffer.from('%PDF-1.6\n'),
    Buffer.alloc(1048576, 42),
    randomBytes(1048580),
    Buffer.from('%%EOF'),
  ])
  await writeFile(file, bytes)
  const library = (name = 'a') => privateBooks(join(root, name), store)
  return { root, file, bytes, library }
}

test('private copies survive restart and provide bounded, authenticated PDF ranges', async (t) => {
  const { root, file, bytes, library } = await setup(t)
  const shelf = library()
  assert.deepEqual(await shelf.list(), [])
  assert.equal(await shelf.add([file, file]), 1)
  const [item] = await library().list()
  assert.equal(item.title, 'Private volume')
  assert.equal(item.size, bytes.length)
  assert.ok(item.stored < bytes.length)
  assert.equal(item.key, undefined)
  assert.equal(JSON.stringify(item).includes(root), false)
  await rm(file)
  const next = library()
  assert.deepEqual(await next.read(item.id, 1048565, 1048699), bytes.subarray(1048565, 1048699))
  await assert.rejects(next.read('../file', 0, 2))
  await assert.rejects(next.read(item.id, -1, 5))
  await assert.rejects(next.read(item.id, 0, bytes.length + 1))
  const folder = join(root, 'a')
  for (const name of await readdir(folder)) {
    const data = await readFile(join(folder, name))
    assert.ok(!data.includes('Private volume') && !data.includes('%PDF-1.6'))
  }
  const output = join(folder, item.id + '.bin')
  const data = await readFile(output)
  data[18] ^= 1
  await writeFile(output, data)
  await assert.rejects(next.read(item.id, 0, 10))
  await next.remove(item.id)
  assert.deepEqual(await library().list(), [])
})

test('password backup merges, checks every block and keeps existing data on rejection', async (t) => {
  const { root, file, bytes, library } = await setup(t)
  const from = library(),
    to = library('b'),
    path = join(root, 'books.mlsbooks')
  const pass = 'synthetic long passphrase'
  await from.add([file])
  await from.backup(path, pass)
  await assert.rejects(to.restore(path, 'incorrect password'))
  assert.deepEqual(await to.list(), [])
  assert.equal(await to.restore(path, pass), 1)
  assert.equal(await to.restore(path, pass), 0)
  const [item] = await to.list()
  assert.deepEqual(await to.read(item.id, 0, 21), bytes.subarray(0, 21))
  const backup = await readFile(path)
  assert.equal(backup.includes('Private volume'), false)
  backup[backup.length - 1] ^= 1
  await writeFile(path, backup)
  await assert.rejects(to.restore(path, pass))
  assert.deepEqual(await to.list(), [item])
  await writeFile(path, backup.subarray(0, 32))
  await assert.rejects(to.restore(path, pass))
})

test('bad imports leave no partial additions or overwritten catalog', async (t) => {
  const { root, file, library } = await setup(t)
  const bad = join(root, 'bad.pdf')
  await writeFile(bad, 'not a pdf')
  await assert.rejects(library().add([file, bad]))
  assert.deepEqual(await library().list(), [])
  await library().add([file])
  const cat = join(root, 'a', 'catalog.enc')
  await writeFile(cat, 'bad')
  await assert.rejects(library().add([file]))
  assert.equal(await readFile(cat, 'utf8'), 'bad')
})

test('an asset refresh publishes exactly one bank, keeps source copies and rejects missing or unrelated files', async (t) => {
  const { root, file, library } = await setup(t)
  const shelf = library()
  const id = '0123456789abcdef0123456789abcdef'
  const pack = join(root, 'pack')
  await require('node:fs/promises').mkdir(pack)
  const bank = join(pack, 'bank.json')
  const path = join(pack, id + '.webp')
  const data = Buffer.from('RIFF\x08\0\0\0WEBPVP8L')
  await shelf.add([file])
  assert.equal(await shelf.bank(), null)
  assert.equal(await shelf.image(id), null)
  await writeFile(bank, JSON.stringify({ version: 1, items: [{ images: [{ id }] }], figures: {} }))
  await assert.rejects(shelf.importPack(pack))
  await writeFile(path, data)
  await shelf.importPack(pack)
  assert.deepEqual(await library().image(id), data)
  assert.equal(await library().bank(), await readFile(bank, 'utf8'))
  assert.equal(await shelf.image('../' + id), null)
  assert.equal(await shelf.image('a'.repeat(32)), null)
  await writeFile(bank, 'not JSON')
  await assert.rejects(shelf.importPack(pack))
  assert.deepEqual(await library().image(id), data)
  const updated = JSON.stringify({ version: 1, items: [{}], figures: {} })
  await writeFile(bank, updated)
  await rm(path)
  await shelf.importPack(pack)
  assert.equal(await library().bank(), updated)
  assert.equal(await library().image(id), null)
  assert.equal((await library().list()).length, 1)
})

test('a combined backup restores original documents, image bytes and the exact bank together', async (t) => {
  const { root, file, library } = await setup(t)
  const id = '1'.repeat(32)
  const pass = 'a private test phrase'
  const bank = JSON.stringify({
    version: 1,
    items: [{ reviewImages: [{ id }] }],
    figures: { lesson: [[{ id }]] },
  })
  const image = Buffer.concat([Buffer.from('RIFF\x08\0\0\0WEBPVP8L'), randomBytes(45)])
  await writeFile(join(root, 'bank.json'), bank)
  await writeFile(join(root, id + '.webp'), image)
  const shelf = library()
  await shelf.add([file])
  await shelf.importPack(root)
  const archive = join(root, 'backup.mlsbooks')
  await shelf.backup(archive, pass)
  await assert.rejects(shelf.backup(archive, pass))
  const bytes = await readFile(archive)
  assert.ok(!bytes.includes(image) && !bytes.includes(bank))
  const restored = library('restored')
  assert.equal(await restored.restore(archive, pass), 3)
  assert.deepEqual(await restored.verify(), await shelf.verify())
  assert.equal(await restored.bank(), bank)
  assert.deepEqual(await restored.image(id), image)
  const other = library('other')
  bytes[bytes.length - 1] ^= 1
  await writeFile(archive, bytes)
  await assert.rejects(other.restore(archive, pass))
  assert.deepEqual(await other.list(), [])
  assert.equal(await other.bank(), null)
  assert.deepEqual(await readdir(join(root, 'other')), [])
})

const { portableBooks } = require('../desktop/portableBooks.cjs')
async function samplePack(root) {
  const { mkdir } = require('node:fs/promises')
  const source = join(root, 'input')
  await mkdir(source)
  const id = '0'.repeat(32)
  const second = 'a'.repeat(32)
  const bank = JSON.stringify({
    version: 1,
    items: [
      {
        id: 'LX' + '1'.repeat(20),
        lessonId: 'demo',
        stem: 'Sample?',
        options: ['A', 'B', 'C', 'D'],
        explanation: 'Sample explanation',
        images: [{ id, label: 'Case figure' }],
        reviewImages: [{ id: second, label: 'Review' }],
      },
    ],
    figures: { demo: [[{ id, label: 'Sample' }]] },
  })
  const image = Buffer.from('RIFF\x08\0\0\0WEBPVP8L')
  const path = join(source, id + '.webp')
  await writeFile(join(source, 'bank.json'), bank)
  await writeFile(path, image)
  await writeFile(join(source, second + '.webp'), image)
  return { source, bank, id, image, path }
}
test('portable mode reads only its own unencrypted, provisioned files and preserves encrypted data', async (t) => {
  const { root, file, library } = await setup(t)
  const encrypted = library()
  await encrypted.add([file])
  const before = await readFile(join(root, 'a', 'catalog.enc'))
  const directory = join(root, 'portable')
  const shelf = portableBooks(directory)
  assert.equal(await shelf.bank(), null)
  assert.equal(await shelf.image('../a/catalog.enc'), null)
  const { source, bank, id, image } = await samplePack(root)
  await writeFile(join(source, 'extra.pdf'), 'not included')
  await writeFile(join(source, 'b'.repeat(32) + '.webp'), 'unused')
  await shelf.importPack(source)
  await rm(source, { recursive: true })
  const again = portableBooks(directory)
  assert.equal(await again.bank(), bank)
  assert.deepEqual(await again.image(id), image)
  assert.equal(await again.image('b'.repeat(32)), null)
  assert.equal(await again.image('invalid'), null)
  assert.equal((await again.verify()).images, 2)
  assert.deepEqual(await readFile(join(root, 'a', 'catalog.enc')), before)
  assert.equal((await library().verify()).originals, 1)
})
test('portable import rejects missing images, bad references, damaged files and incomplete replacements', async (t) => {
  const { root } = await setup(t)
  const { source, bank, path, id } = await samplePack(root)
  const directory = join(root, 'portable')
  const shelf = portableBooks(directory)
  await shelf.importPack(source)
  await rm(path)
  await assert.rejects(shelf.importPack(source))
  await writeFile(join(source, 'bank.json'), bank.replace(id, '../catalog.enc'))
  await assert.rejects(shelf.importPack(source))
  assert.equal(await portableBooks(directory).bank(), bank)
  const files = await readdir(directory)
  assert.equal(files.length, 1)
  const saved = join(directory, files[0])
  const data = await readFile(saved)
  assert.equal(data.subarray(0, 8).toString(), 'MLSSTUD2')
  data[data.length - 1] ^= 1
  await writeFile(saved, data)
  await assert.rejects(portableBooks(directory).verify())
  await writeFile(saved, data.subarray(0, 28))
  await assert.rejects(portableBooks(directory).bank())
})

const { studyBase, linkedLibrary } = require('../desktop/studyBase.cjs')

test('a later update can use a new region offline without changing the base or exposing a book', async (t) => {
  const { root, file } = await setup(t)
  const { source, bank, image } = await samplePack(root)
  const folder = join(root, 'local')
  const shelf = portableBooks(folder)
  await shelf.importPack(source)
  const store = studyBase(folder)
  const bytes = await readFile(file)
  const book = require('node:crypto').createHash('sha256').update(bytes).digest('hex')
  const box = { page: 1, x: 1, y: 2, width: 3, height: 4 }
  const link = {
    ...box,
    book,
    lessonId: 'demo',
    section: 1,
    label: 'New illustration',
    pointers: [[0.25, 0.7]],
  }
  assert.equal(await linkedLibrary(shelf, store, [link]).bank(), bank)
  await writeFile(join(source, 'copy.pdf'), bytes)
  assert.equal(await store.add(source), 1)
  assert.equal(await store.add(source), 0)
  const stats = await store.verify()
  assert.equal(stats.books, 1)
  assert.ok(stats.storedBytes < stats.inputBytes)
  await rm(source, { recursive: true })
  await rm(file)
  const next = studyBase(folder)
  assert.equal(await linkedLibrary(shelf, next, []).bank(), bank)
  const caseId = JSON.parse(bank).items[0].id
  let renders = 0
  const updated = linkedLibrary(
    portableBooks(folder),
    next,
    [
      link,
      link,
      { ...link, book: '9'.repeat(64), section: 2 },
      { ...link, caseId, role: 'images' },
      { ...link, caseId, role: 'reviewImages' },
    ],
    async (data, rect) => {
      renders++
      assert.deepEqual(data, bytes)
      assert.deepEqual(rect, box)
      return image
    },
  )
  const raw = await updated.bank()
  assert.equal(renders, 0)
  assert.ok(!raw.includes(book))
  const { items, figures } = JSON.parse(raw)
  assert.equal(figures.demo.length, 2)
  assert.equal(figures.demo[1].length, 1)
  assert.deepEqual(figures.demo[1][0].pointers, link.pointers)
  const { id } = figures.demo[1][0]
  assert.match(id, /^[0-9a-f]{32}$/)
  assert.deepEqual(items[0].images.at(-1), { id, label: 'Case figure' })
  assert.deepEqual(items[0].reviewImages.at(-1), { id, label: link.label })
  assert.equal(await updated.image(book), null)
  assert.equal(await updated.image('../bank.json'), null)
  assert.deepEqual(await Promise.all([updated.image(id), updated.image(id)]), [image, image])
  assert.equal(renders, 1)
  assert.equal(await shelf.bank(), bank)
  assert.deepEqual(await next.verify(), stats)
})

test('damaged volumes, truncated sources and invalid page locations fail safely', async (t) => {
  const { root, file } = await setup(t)
  const { source, bank } = await samplePack(root)
  const folder = join(root, 'store')
  const shelf = portableBooks(folder)
  await shelf.importPack(source)
  const base = studyBase(folder)
  const path = join(source, 'example.pdf')
  await writeFile(path, '%PDF-1.7\n')
  await assert.rejects(base.add(source))
  await writeFile(path, await readFile(file))
  await base.add(source)
  const [book] = await base.available()
  await assert.rejects(base.load('../test'))
  const link = { book, x: 1, y: 2, width: 3, height: 4, lessonId: 'demo', section: 1, label: 'Example' }
  const invalid = linkedLibrary(shelf, base, [{ ...link, page: -1 }])
  assert.equal(await invalid.bank(), bank)
  const published = linkedLibrary(shelf, base, [{ ...link, page: 1 }], () =>
    assert.fail('Corrupt PDF rendered'),
  )
  const ref = JSON.parse(await published.bank()).figures.demo[1][0]
  const location = join(folder, 'Volumes', book + '.mlsbase')
  const data = await readFile(location)
  data[data.length - 10] ^= 42
  await writeFile(location, data)
  await assert.rejects(base.verify())
  await assert.rejects(published.image(ref.id))
  await assert.rejects(base.add(source))
  assert.equal(await shelf.bank(), bank)
})

test('lesson regions require the exact volume and never fall back to an imported illustration', async () => {
  const book = 'b'.repeat(64)
  const link = {
    book,
    page: 3,
    x: 12,
    y: 14,
    width: 40,
    height: 40,
    lessonId: 'book-test',
    section: 0,
    label: 'Reviewed illustration',
    pointers: [[0.2, 0.4]],
  }
  const getBank = async () =>
    JSON.stringify({
      version: 1,
      items: [{ id: 'demo' }],
      figures: {
        'book-test': [[{ id: 'a'.repeat(32), label: 'Wrong' }]],
        'volume-fake': [[{ id: 'b'.repeat(32), label: 'Wrong' }]],
      },
    })
  const shelf = { bank: getBank, image: () => assert.fail('Used a pack image for a reserved figure') }
  const files = new Set([book])
  const base = { available: async () => files, load: async () => Buffer.alloc(10) }
  const bridge = linkedLibrary(shelf, base, [link], async () => Buffer.alloc(20, 12))
  const figure = JSON.parse(await bridge.bank()).figures['book-test'][0]
  assert.equal(figure.length, 1)
  assert.equal(figure[0].label, link.label)
  assert.deepEqual(figure[0].pointers, link.pointers)
  assert.equal((await bridge.image(figure[0].id)).length, 20)
  files.clear()
  assert.deepEqual(JSON.parse(await bridge.bank()).figures, {})
  assert.equal(await bridge.image(figure[0].id), null)
  assert.deepEqual(JSON.parse(await linkedLibrary(shelf, base, []).bank()).figures, {})
})

test('shipped lesson links point to valid sections and contain no file paths or embedded sources', async () => {
  const mappings = require('../desktop/studyLinks.json')
  const { lessons: base, libraryLessons } = JSON.parse(
    await readFile(join(__dirname, '../app/generated.json'), 'utf8'),
  )
  const lessons = [...base, ...libraryLessons]
  const initial = mappings.filter((r) => base.some((l) => l.id === r.lessonId))
  assert.equal(initial.length, 11)
  assert.equal(new Set(initial.map((r) => r.lessonId)).size, 5)
  assert.equal(initial.flatMap((r) => r.pointers ?? []).length, 8)
  assert.equal(mappings.length, 138)
  const archived = mappings.filter((m) => m.archive)
  assert.equal(archived.length, 116)
  for (const key of ['lookup', 'digest']) {
    assert.equal(new Set(archived.map((m) => m.archive[key])).size, 116)
    for (const m of archived) assert.match(m.archive[key], /^[0-9a-f]{64}$/)
  }
  assert.equal(new Set(mappings.map((r) => r.lessonId)).size, 39)
  assert.equal(mappings.flatMap((r) => r.pointers ?? []).length, 39)
  assert.ok(
    libraryLessons.filter((l) => l.readingOnly).every((l) => mappings.some((r) => r.lessonId === l.id)),
  )
  for (const region of mappings) {
    assert.ok(region.label.endsWith('PDF p. ' + region.page))
    assert.ok(
      lessons
        .find((l) => l.id === region.lessonId)
        ?.sources.some((s) => s.endsWith('PDF p. ' + region.page)),
    )
    assert.match(region.book, /^[a-f0-9]{64}$/)
    assert.equal(
      Object.keys(region)
        .filter((key) => key !== 'pointers' && key !== 'archive')
        .sort()
        .join(','),
      'book,height,label,lessonId,page,section,width,x,y',
    )
    if (region.pointers) {
      assert.ok(region.pointers.length > 0 && region.pointers.length <= 8)
      for (const point of region.pointers)
        assert.ok(point.length === 2 && point.every((n) => Number.isFinite(n) && n >= 0 && n <= 1))
    }
    assert.ok(lessons.find((l) => l.id === region.lessonId)?.sections[region.section])
    assert.ok(region.width > 0 && region.height > 0 && region.x >= 0 && region.y >= 0 && region.page > 0)
  }
})

test('standard library transfer uses a password once and reopens on the recipient account', async (t) => {
  const { root, file, bytes } = await setup(t)
  const { mkdir } = require('node:fs/promises')
  const { libraryTransfer } = require('../desktop/transfer.cjs')
  const { studyBase } = require('../desktop/studyBase.cjs')
  const { source, bank, id, image } = await samplePack(root)
  const plain = portableBooks(join(root, 'Study Library'))
  await plain.importPack(source)
  const pass = randomBytes(20).toString('hex')
  const storage = () => {
    const values = new Map()
    return {
      isAsyncEncryptionAvailable: async () => true,
      encryptStringAsync: async (s) => {
        const k = randomBytes(24)
        values.set(k.toString('hex'), s)
        return k
      },
      decryptStringAsync: async (b) => ({ result: values.get(b.toString('hex')) }),
    }
  }
  const sender = storage(),
    receiver = storage()
  const recipient = join(root, 'other')
  await mkdir(recipient)
  await privateBooks(join(root, 'Private Library'), sender).add([file])
  let path = join(root, 'pack.mlsbooks')
  const dialogs = { open: async () => path, save: async () => path }
  function open(account, store) {
    const dir = join(account, 'Study Library')
    return libraryTransfer(account, store, portableBooks(dir), studyBase(dir), null, dialogs)
  }
  const a = open(root, sender)
  assert.equal(await a.bank(), bank)
  const save = async (includeBooks) => a.transfer({ op: 'export', password: pass, includeBooks })
  assert.deepEqual(await save(false), { ok: true, count: 1, books: 0, images: 2 })
  assert.ok((await save(true)).error)
  let b = open(recipient, receiver)
  assert.equal(await b.bank(), null)
  const preview = async (password = pass) => b.transfer({ op: 'import', password })
  assert.ok((await preview(pass + 'x')).error)
  assert.equal((await preview()).books, 0)
  await b.transfer({ op: 'cancel' })
  assert.equal(await b.bank(), null)
  assert.equal((await readdir(recipient)).length, 0)
  path = join(root, 'all.mlsbooks')
  assert.deepEqual(await save(true), { ok: true, count: 1, books: 1, images: 2 })
  const data = await readFile(path)
  for (const value of ['Sample explanation', '%PDF', pass, 'Private volume'])
    assert.ok(!data.includes(value))
  const fs = require('node:fs/promises')
  const disk = t.mock.method(fs, 'statfs', async () => ({ bsize: 4096, bavail: 0 }))
  try {
    assert.deepEqual(await preview(), {
      error: true,
      space: true,
      requiredBytes: data.length + 8 * 1024 * 1024,
    })
    assert.deepEqual(await readdir(recipient), [])
  } finally {
    disk.mock.restore()
  }
  const complete = path
  path += '.crdownload'
  assert.deepEqual(await preview(), { error: true, incomplete: true })
  path = complete
  const result = await preview()
  assert.equal(result.raw, bank)
  assert.equal(result.imageDigests[id], createHash('sha256').update(image).digest('hex'))
  assert.equal(Object.keys(result.imageDigests).length, 2)
  assert.equal(result.books, 1)
  const activate = () => b.transfer({ op: 'activate' })
  const [selected, duplicate, status] = await Promise.all([
    activate(),
    activate(),
    b.transfer({ op: 'status' }),
  ])
  assert.ok(selected.ok)
  assert.ok(duplicate.ok)
  assert.equal(status.encrypted, true)
  assert.ok((await activate()).ok)
  await rm(path)
  b = open(recipient, receiver)
  assert.equal(await b.bank(), bank)
  assert.deepEqual(await b.image(id), image)
  assert.equal((await b.transfer({ op: 'status' })).encrypted, true)
  const folder = await readFile(join(recipient, 'selected-library'), 'utf8')
  const restored = privateBooks(join(recipient, folder), receiver)
  const [volume] = await restored.list()
  assert.deepEqual(await restored.load(volume.digest), bytes)
  const locked = open(recipient, storage())
  assert.equal(await locked.bank(), null)
  assert.equal((await locked.transfer({ op: 'status' })).locked, true)
  assert.equal(await plain.bank(), bank)
})
