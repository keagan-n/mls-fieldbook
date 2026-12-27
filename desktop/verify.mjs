import { checkCatalog } from './catalog.mjs'
import { listPackage, extractFile } from '@electron/asar'
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { open, readFile, readdir } from 'node:fs/promises'
import { join, normalize, resolve } from 'node:path'
import config from './package.json' with { type: 'json' }

const root = resolve(import.meta.dirname, '..')
const target =
  process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? process.platform + '-' + process.arch
assert.match(target, /^(darwin|win32|linux)-(arm64|x64)$/)
const portable = process.argv.includes('--portable')
const product = portable ? 'MLS Fieldbook Portable' : 'MLS Fieldbook'
const base = join(root, 'release', product + '-' + target)
const mac = target.startsWith('darwin-')
const app = join(base, product + '.app')
const archive = mac ? join(app, 'Contents/Resources/app.asar') : join(base, 'resources/app.asar')
// ASAR traverses nested directories using the host path separator.
const packaged = (name) => extractFile(archive, normalize(name))
const json = (name) => JSON.parse(packaged(name).toString('utf8'))
const manifest = json('package.json')
const updates = !portable && !process.argv.includes('--local') && (mac || target === 'win32-x64')
assert.deepEqual(manifest, {
  name: portable ? 'mls-fieldbook-portable' : 'mls-fieldbook',
  productName: product,
  ...(portable ? { fieldbookPortable: true } : {}),
  version: config.version,
  fieldbookUpdates: updates,
  main: 'main.cjs',
})
const out = join(root, 'dist')
const expected = new Map([
  ['web/index.html', join(out, 'index.html')],
  ['main.cjs', join(import.meta.dirname, 'main.cjs')],
  ['libraryIPC.cjs', join(import.meta.dirname, 'libraryIPC.cjs')],
  ['preload.cjs', join(import.meta.dirname, 'preload.cjs')],
  ['THIRD_PARTY_NOTICES.txt', join(root, 'THIRD_PARTY_NOTICES.txt')],
])
const libraryFiles = [
  'portableAccess.cjs',
  'portableBooks.cjs',
  ...(portable ? [] : ['bookAccess.cjs', 'privateBooks.cjs', 'transfer.cjs']),
]
for (const file of ['renderRegion.cjs', 'draw.mjs', 'studyBase.cjs', 'studyLinks.json', ...libraryFiles])
  expected.set(file, join(import.meta.dirname, file))
const pdf = join(root, 'node_modules', 'pdfjs-dist')
expected.set('PDFJS-LICENSE', join(pdf, 'LICENSE'))
for (const file of ['pdf.min.mjs', 'pdf.worker.min.mjs']) expected.set(file, join(pdf, 'build', file))
if (updates) {
  for (const file of [
    'public.pem',
    'feed.cjs',
    'controller.cjs',
    'transport.cjs',
    'install.cjs',
    'bind.cjs',
  ]) {
    expected.set('updates/' + file, join(import.meta.dirname, 'updates', file))
  }
}
for (const file of await readdir(join(out, 'assets'))) {
  assert.doesNotMatch(
    file,
    /^(?:[a-f0-9]{32}\.webp|bank\.json|catalog\.enc)$|\.(?:mlsbooks|mlsstudy|mlsbase|pdf|br)$/i,
  )
  expected.set('web/assets/' + file, join(out, 'assets', file))
}
const names = listPackage(archive, { isPack: false }).map((f) =>
  f.replaceAll('\\', '/').replace(/^\//, ''),
)
assert.deepEqual(
  names.sort(),
  ['package.json', 'web', 'web/assets', ...(updates ? ['updates'] : []), ...expected.keys()].sort(),
)
for (const [name, path] of expected) {
  assert.ok(packaged(name).equals(await readFile(path)), 'Stale or altered asset ' + name)
}

await checkCatalog()
const bank = JSON.parse(await readFile(join(root, 'app/generated.json'), 'utf8'))
assert.doesNotMatch(JSON.stringify(bank), /https?:\/\//i)
assert.equal(bank.history.cases.length, 1814)
assert.equal(bank.history.topics.length, 140)
assert.doesNotMatch(
  JSON.stringify(bank.history),
  /"(?:stem|options|why|body|sources|prompt|images|solution)"\s*:/i,
)
assert.deepEqual(
  bank.forms.map((f) => f.length),
  [12],
)
assert.equal(bank.amtForm.length, 12)
const prompts = new Set(bank.cases.map((q) => q.stem.trim().toLowerCase()))
const publicIds = new Set([...bank.forms[0], ...bank.amtForm])
assert.equal(publicIds.size, 24)
assert.equal(bank.mockCases.length, 24)
for (const q of bank.mockCases) {
  assert.ok(
    publicIds.delete(q.id) &&
      (q.pool === 'exam'
        ? bank.forms[0].includes(q.id) && /^SPK\d{3}$/.test(q.id)
        : q.pool === 'amt' && bank.amtForm.includes(q.id) && /^MTK\d{3}$/.test(q.id)),
  )
  const stem = q.stem.trim().toLowerCase()
  assert.ok(!prompts.has(stem) && new Set(q.options).size === 4 && new Set(q.why).size === 4)
  prompts.add(stem)
}
assert.deepEqual(
  bank.libraryExams.map((f) => [f.target, f.entries.length]),
  [
    ['ASCP', 13],
    ['ASCP', 13],
    ['ASCP', 13],
    ['AMT', 15],
  ],
)
assert.doesNotMatch(JSON.stringify(bank.libraryExams), /LX[0-9a-f]{20}/i)
assert.ok(bank.cases.every((q) => q.pool === 'study' && /^TX\d{3}$/.test(q.id)))
const eligible = JSON.parse(await readFile(join(root, 'app/core/studyMatches.json'), 'utf8'))
const claimed = new Set()
for (const f of bank.libraryExams)
  for (const r of f.entries) {
    assert.deepEqual(Object.keys(r).sort(), ['area', 'book', 'digest', 'keyPage', 'page'])
    assert.ok(/^[a-f0-9]{64}$/.test(r.digest) && !eligible[r.digest] && !claimed.has(r.digest))
    assert.ok(bank.areas.includes(r.area) && r.keyPage > 0 && r.page > 0)
    claimed.add(r.digest)
  }
const topicIndex = JSON.parse(await readFile(join(root, 'app/core/studyTopics.json'), 'utf8'))
const assigned = new Set()
const topicIds = new Set()
for (const topic of topicIndex) {
  assert.deepEqual(Object.keys(topic).sort(), ['area', 'group', 'id', 'requires', 'title'])
  assert.ok(topic.id.startsWith('ascp-') && !topicIds.has(topic.id))
  assert.ok(bank.areas.includes(topic.area) && topic.requires.length)
  topicIds.add(topic.id)
  for (const key of topic.requires) {
    assert.ok((eligible[key] || claimed.has(key)) && !assigned.has(key))
    assigned.add(key)
  }
}
assert.ok(assigned.size >= 700)
const regions = JSON.parse(await readFile(join(root, 'desktop/studyLinks.json'), 'utf8'))
assert.ok(bank.libraryLessons.length > 0)
assert.doesNotMatch(JSON.stringify(bank.libraryLessons), /LX[0-9a-f]{20}/i)
for (const l of bank.libraryLessons) {
  assert.ok(l.id.startsWith('volume-') && l.sections.length >= 4)
  if (l.readingOnly) {
    assert.equal(l.requires.length, 0)
    assert.ok(regions.some((r) => r.lessonId === l.id))
  } else assert.ok(l.requires.length >= 3)
  for (const key of l.requires) {
    assert.ok(eligible[key] && !claimed.has(key))
    claimed.add(key)
  }
}
for (const { sources } of [...bank.lessons, ...bank.libraryLessons, ...bank.cases, ...bank.mockCases]) {
  assert.ok(
    sources.length &&
      sources.every((title) => typeof title === 'string' && / · PDF pp?\. [1-9]/.test(title)),
  )
}

for (const name of ['LICENSE', 'LICENSES.chromium.html']) {
  const notice = await readFile(mac ? join(app, 'Contents/Resources', name) : join(base, name))
  assert.ok(notice.length > 1000, 'Missing runtime notice ' + name)
}
if (mac) {
  if (updates) {
    const helper = join(app, 'Contents/MacOS/Fieldbook Updater')
    execFileSync('lipo', [helper, '-verify_arch', target === 'darwin-arm64' ? 'arm64' : 'x86_64'])
    execFileSync('codesign', ['--verify', '--strict', helper])
  }
  const icon = await readFile(join(app, 'Contents/Resources/electron.icns'))
  assert.ok(icon.equals(await readFile(join(import.meta.dirname, 'Fieldbook.icns'))), 'Wrong app icon')
  execFileSync('codesign', ['--verify', '--strict', '--deep', app], { stdio: 'inherit' })
  execFileSync(
    'lipo',
    [
      join(app, 'Contents/MacOS', product),
      '-verify_arch',
      target === 'darwin-arm64' ? 'arm64' : 'x86_64',
    ],
    { stdio: 'inherit' },
  )
} else if (target.startsWith('win32-')) {
  const exe = await open(join(base, product + '.exe'))
  try {
    const header = Buffer.alloc(4096)
    await exe.read(header, 0, header.length, 0)
    assert.equal(header.toString('ascii', 0, 2), 'MZ')
    const pe = header.readUInt32LE(60)
    assert.equal(header.readUInt32LE(pe), 0x4550)
    assert.equal(header.readUInt16LE(pe + 4), target === 'win32-x64' ? 0x8664 : 0xaa64)
  } finally {
    await exe.close()
  }
}
console.log(
  'Verified',
  target,
  manifest.version,
  'with',
  names.length,
  'archive entries and',
  'offline study references.',
)
