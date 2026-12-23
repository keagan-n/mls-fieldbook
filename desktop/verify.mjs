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
  [
    'package.json',
    'links.json',
    'web',
    'web/assets',
    ...(updates ? ['updates'] : []),
    ...expected.keys(),
  ].sort(),
)
for (const [name, path] of expected) {
  assert.ok(packaged(name).equals(await readFile(path)), 'Stale or altered asset ' + name)
}

const bank = JSON.parse(await readFile(join(root, 'app/generated.json'), 'utf8'))
const urls = [
  ...bank.guide,
  ...bank.amtGuide,
  ...bank.lessons.flatMap((l) => l.sources),
  ...bank.cases.flatMap((q) => q.sources),
]
const allowed = new Set(urls.map(([, url]) => new URL(url).href))
const links = json('links.json')
assert.ok(links.every((url) => url.startsWith('https://')))
assert.deepEqual(links.sort(), [...allowed].sort())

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
  links.length,
  'approved references.',
)
