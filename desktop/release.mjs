// Run on the release maintainer's computer. Only the public verification key
// belongs in the repository, packaged application or GitHub release.
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import feed from './updates/feed.cjs'
import config from './package.json' with { type: 'json' }
import renderer from '../package.json' with { type: 'json' }
import release from './release-notes.json' with { type: 'json' }

const here = import.meta.dirname
const directory = resolve(here, '..', 'release')
const signingDirectory = join(homedir(), '.config', 'mls-fieldbook')
const privateKey = join(signingDirectory, 'release-signing.pem')
const publicKey = join(here, 'updates', 'public.pem')
const manifest = join(directory, feed.manifestName)
const checksums = join(directory, 'SHA256SUMS.txt')

async function init() {
  // Fail before creating either file if this is already a provisioned checkout.
  if (
    await lstat(publicKey).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
  ) {
    throw Error('This checkout already trusts a release key. Refusing to change it.')
  }
  await mkdir(signingDirectory, { recursive: true, mode: 0o700 })
  const folder = await lstat(signingDirectory)
  if (!folder.isDirectory() || (process.platform !== 'win32' && folder.mode & 0o077))
    throw Error('Use a private signing directory.')
  const pair = generateKeyPairSync('ed25519')
  await writeFile(privateKey, pair.privateKey.export({ format: 'pem', type: 'pkcs8' }), {
    mode: 0o600,
    flag: 'wx',
  })
  await writeFile(publicKey, pair.publicKey.export({ format: 'pem', type: 'spki' }), { flag: 'wx' })
  console.log(
    'Saved the verification key for the desktop build. Keep the separate release-signing.pem private and backed up.',
  )
}

async function make(verifyOnly) {
  if (release.version !== config.version || config.version !== renderer.version)
    throw Error('Release versions differ')
  const key = await readFile(publicKey)
  const assets = {}
  const sums = []
  for (const [id, name] of Object.entries(feed.targets)) {
    const path = join(directory, name)
    const info = await lstat(path)
    if (!info.isFile() || info.size < 1_000_000) throw Error('Missing or incomplete package ' + name)
    const hash = createHash('sha256')
    for await (const bytes of createReadStream(path)) hash.update(bytes)
    const sha256 = hash.digest('hex')
    sums.push(sha256 + '  ' + name)
    assets[id] = { name, size: info.size, sha256 }
  }
  const data = {
    format: 1,
    product: feed.product,
    version: release.version,
    notes: release.notes,
    assets,
  }
  const payload = JSON.stringify(data)
  let raw
  if (verifyOnly) {
    raw = await readFile(manifest)
  } else {
    const info = await lstat(privateKey)
    if (!info.isFile() || (process.platform !== 'win32' && info.mode & 0o077))
      throw Error('Check release key permissions')
    const signature = sign(null, Buffer.from(payload), await readFile(privateKey)).toString('base64')
    raw = Buffer.from(JSON.stringify({ payload, signature }, null, 2) + '\n')
  }
  if (JSON.stringify(feed.readManifest(raw, key)) !== payload)
    throw Error('The signed metadata does not describe these release files.')
  sums.push(createHash('sha256').update(raw).digest('hex') + '  ' + feed.manifestName)
  const lines = sums.join('\n') + '\n'
  if (verifyOnly) {
    if ((await readFile(checksums, 'utf8')) !== lines) throw Error('Checksum file differs')
  } else {
    await writeFile(manifest, raw)
    await writeFile(checksums, lines)
  }
  console.log('Verified signed MLS Fieldbook ' + release.version + ' for all three desktop targets.')
}
switch (process.argv[2]) {
  case 'init':
    await init()
    break
  case 'sign':
    await make(false)
    break
  case 'verify':
    await make(true)
    break
  default:
    throw Error('Choose init, sign or verify.')
}
