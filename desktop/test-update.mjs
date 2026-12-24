// macOS integration check. Only the temporary predecessor runs test code.
// --live downloads the published package using the shipping update client.
import assert from 'node:assert/strict'
import { packager } from '@electron/packager'
import { extractAll } from '@electron/asar'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, createReadStream } from 'node:fs'
import {
  appendFile,
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as pause } from 'node:timers/promises'
import config from './package.json' with { type: 'json' }
import release from './release-notes.json' with { type: 'json' }
import { product, targets } from './updates/feed.cjs'

assert.equal(process.platform, 'darwin')
const live = process.argv.includes('--live')
const withLibrary = process.argv.includes('--library')
const arch = process.argv.includes('--x64') ? 'x64' : process.arch
const target = 'darwin-' + arch
const here = import.meta.dirname
const bundled = resolve(here, '..', 'release', 'MLS Fieldbook-' + target, 'MLS Fieldbook.app')
const helpers = 'Contents/MacOS/Fieldbook Updater'
const main = 'Contents/MacOS/MLS Fieldbook'
const asar = 'Contents/Resources/app.asar'
const work = await realpath(await mkdtemp(join(tmpdir(), 'fieldbook-upgrade-')))
const profile = join(work, 'study profile')
const src = join(work, 'predecessor')
const run = (program, args) => execFileSync(program, args, { stdio: 'inherit', timeout: 205_000 })
const output = (program, args) => execFileSync(program, args, { encoding: 'utf8' }).trim()
async function waitFor(predicate, label) {
  for (let i = 0; i < 360; i++) {
    if (await predicate()) return
    await pause(250)
  }
  throw Error('Timed out waiting for ' + label)
}
async function fixtureFeed() {
  // No access to the release signing key. This public key is trusted only
  // by our disposable predecessor. The normal target retains its own key.
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  await writeFile(join(src, 'updates/public.pem'), publicKey.export({ format: 'pem', type: 'spki' }))
  const zip = join(profile, 'test.zip')
  run('/usr/bin/ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', bundled, zip])
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(zip)) hash.update(chunk)
  const sha256 = hash.digest('hex')
  const { size } = await stat(zip)
  const assets = Object.fromEntries(
    Object.entries(targets).map(([id, name]) => [id, { name, size, sha256 }]),
  )
  const payload = JSON.stringify({ format: 1, product, ...release, assets })
  const signature = sign(null, Buffer.from(payload), privateKey).toString('base64')
  await writeFile(join(profile, 'signed-test-feed.json'), JSON.stringify({ payload, signature }))
}
async function predecessor() {
  await mkdir(profile)
  await writeFile(join(profile, 'test-only'), '')
  extractAll(join(bundled, asar), src)
  if (!live) await fixtureFeed()
  const manifest = JSON.parse(await readFile(join(src, 'package.json'), 'utf8'))
  assert.equal(manifest.fieldbookUpdates, true)
  await writeFile(join(src, 'package.json'), JSON.stringify({ ...manifest, version: '0.0.0' }))
  await appendFile(
    join(src, 'main.cjs'),
    '\n' + (await readFile(join(here, 'update-fixture.cjs'), 'utf8')),
  )
  const [dir] = await packager({
    dir: src,
    out: join(work, 'original'),
    platform: 'darwin',
    arch,
    name: 'MLS Fieldbook',
    appBundleId: product + '.update-test',
    electronVersion: config.devDependencies.electron,
    asar: true,
    prune: false,
  })
  const original = join(dir, 'MLS Fieldbook.app')
  await copyFile(join(bundled, helpers), join(original, helpers))
  run('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', original])
  return original
}
function testProcess(executable) {
  // Only stop our own new foreground app, matched on both its exact private
  // bundle and isolated profile. No process selected by application name.
  if (!executable.startsWith(work + '/')) throw Error('Unexpected fixture path')
  const args = executable + ' --user-data-dir=' + profile
  const line = output('/bin/ps', ['-axww', '-o', 'pid=,command='])
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.replace(/^\d+\s+/, '') === args)
  return line ? Number(line.split(/\s+/)[0]) : undefined
}
async function verify() {
  const old = await predecessor()
  const install = join(work, 'MLS Fieldbook.app')
  run('/bin/cp', ['-cR', old, install])
  const executable = join(install, main)
  const args = ['--user-data-dir=' + profile]
  const local = join(profile, 'Study Library')
  let before
  if (withLibrary) {
    await writeFile(join(profile, 'library-test'), '')
    // Provision only the disposable predecessor. The replacement must see
    // these same files without access to the original input directory.
    const source = join(work, 'synthetic')
    await mkdir(join(source, 'books'), { recursive: true })
    await writeFile(join(source, 'books', 'test.pdf'), '%PDF-1.4\n' + 'example'.repeat(200) + '\n%%EOF')
    const item = {
      id: 'LX' + 'a'.repeat(20),
      lessonId: 'chem-acid',
      stem: 'Sample?',
      options: ['One', 'Two', 'Three', 'Four'],
      explanation: 'Sample explanation',
    }
    await writeFile(
      join(source, 'bank.json'),
      JSON.stringify({ version: 1, items: [item], figures: {} }),
    )
    run(executable, [...args, '--provision-study-library=' + source])
    await rm(source, { recursive: true })
    before = await readFile(join(local, 'study.mlsstudy'))
  }
  run(executable, args)
  const receipt = join(profile, 'pending-update.json')
  const version = () =>
    output('/usr/bin/plutil', [
      '-extract',
      'CFBundleShortVersionString',
      'raw',
      '-o',
      '-',
      join(install, 'Contents/Info.plist'),
    ])
  await waitFor(
    () => !existsSync(receipt) && version() === release.version,
    'replacement to display its study screen',
  )
  await waitFor(
    async () => !(await readdir(dirname(install))).some((f) => f.startsWith('.fieldbook-update-')),
    'old version cleanup',
  )
  const pid = testProcess(executable)
  assert.ok(pid > 1, 'Expected the updated app in the private smoke-test folder')
  await pause(800)
  assert.equal(testProcess(executable), pid)
  process.kill(pid, 'SIGTERM')
  await waitFor(() => !testProcess(executable), 'test window to quit')
  run('/usr/bin/codesign', ['--verify', '--deep', '--strict', install])
  assert.deepEqual(await readFile(join(install, asar)), await readFile(join(bundled, asar)))
  if (withLibrary) {
    assert.deepEqual(await readFile(join(local, 'study.mlsstudy')), before)
    run(executable, [...args, '--verify-study-library'])
    run(executable, [...args, '--verify-study-books'])
  }
  const folder = join(profile, 'Update backups')
  const files = await readdir(folder)
  assert.equal(files.length, 1)
  assert.deepEqual(
    await readFile(join(folder, files[0])),
    await readFile(join(profile, 'expected.json')),
  )
  console.log(
    'Verified automatic backup, signed replacement and startup acknowledgement on ' + target + '.',
  )
  run(join(old, main), args)
}
try {
  await verify()
  await rm(work, { recursive: true, force: true })
  console.log(
    'Passed ' +
      (live ? 'published' : 'local') +
      (withLibrary ? ' library' : ' public') +
      ' upgrade to ' +
      release.version,
  )
} catch (error) {
  console.error('Isolated test workspace preserved for inspection', work)
  throw error
}
