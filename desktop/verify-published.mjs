// Verify the public updater exactly as an installed client does. No GitHub
// login or release signing key is needed. No downloaded program is executed.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import feed from './updates/feed.cjs'
import transport from './updates/transport.cjs'
import release from './release-notes.json' with { type: 'json' }

const key = await readFile(join(import.meta.dirname, 'updates/public.pem'))
const manifest = await transport.fetchFeed(key)
assert.equal(manifest.version, release.version)
assert.deepEqual(manifest.notes, release.notes)
console.log('Public signature, version and notes verified for ' + manifest.version)
const directory = await mkdtemp(join(tmpdir(), 'fieldbook-download-'))
try {
  for (const [target, name] of Object.entries(feed.targets)) {
    const destination = join(directory, name)
    const asset = manifest.assets[target]
    // Check the stable README link and the versioned in-app download.
    const publicLink = await transport.responseFor(
      feed.latest + '/download/' + name,
      AbortSignal.timeout(20 * 60 * 1000),
    )
    const digest = createHash('sha256')
    let received = 0
    for await (const chunk of publicLink) {
      received += chunk.length
      assert.ok(received <= asset.size, 'Oversized public download ' + name)
      digest.update(chunk)
    }
    assert.equal(received, asset.size)
    assert.equal(digest.digest('hex'), asset.sha256, 'Wrong public download ' + name)
    await transport.download(destination, manifest, target, new AbortController().signal, () => {})
    await unlink(destination)
    console.log('Verified', name, asset.size, 'bytes', asset.sha256)
  }
  const response = await transport.responseFor(
    feed.latest + '/download/SHA256SUMS.txt',
    AbortSignal.timeout(30_000),
  )
  let sums = ''
  for await (const chunk of response) {
    sums += chunk.toString('utf8')
    assert.ok(sums.length < 2048)
  }
  const lines = sums.trimEnd().split('\n')
  assert.equal(lines.length, 4)
  for (const target of Object.keys(feed.targets)) {
    const entry = manifest.assets[target]
    assert.ok(lines.includes(entry.sha256 + '  ' + entry.name))
  }
  const raw = await transport.responseFor(feed.feedURL, AbortSignal.timeout(30_000))
  const hash = createHash('sha256')
  let bytes = 0
  for await (const chunk of raw) {
    bytes += chunk.length
    assert.ok(bytes <= feed.maxManifest)
    hash.update(chunk)
  }
  assert.ok(lines.includes(hash.digest('hex') + '  ' + feed.manifestName))
  console.log('Public checksums match the signed release and the manifest.')
} finally {
  await rm(directory, { recursive: true, force: true })
}
