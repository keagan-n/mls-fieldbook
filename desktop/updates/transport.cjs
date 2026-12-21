const { createHash } = require('node:crypto')
const { writeFile, unlink } = require('node:fs/promises')
const { get } = require('node:https')
const { assetURL, feedURL, maxManifest, readManifest } = require('./feed.cjs')

const hosts = new Set([
  'github.com',
  'release-assets.githubusercontent.com',
  'objects.githubusercontent.com',
])
function permitted(url) {
  return (
    url.protocol === 'https:' && !url.port && !url.username && !url.password && hosts.has(url.hostname)
  )
}
function request(url, signal) {
  return new Promise((resolve, reject) => {
    const req = get(
      url,
      {
        signal,
        headers: {
          'User-Agent': 'MLS-Fieldbook-Updater',
          Accept: 'application/octet-stream',
          'Cache-Control': 'no-cache',
        },
      },
      resolve,
    )
    req.setTimeout(30_000, () => req.destroy(Error('Update connection timed out')))
    req.once('error', reject)
  })
}

// Redirects go to GitHub's signed asset links. Never forward cookies, tokens,
// profile data, redirect query strings in logs, or a custom request origin.
async function responseFor(url, signal, send = request) {
  let destination = new URL(url)
  for (let redirects = 0; redirects <= 5; redirects++) {
    if (!permitted(destination)) throw Error('Unexpected update host')
    const response = await send(destination, signal)
    if (response.statusCode === 200) return response
    response.destroy()
    if (![301, 302, 303, 307, 308].includes(response.statusCode) || !response.headers.location)
      throw Error('Update request failed')
    destination = new URL(response.headers.location, destination)
  }
  throw Error('Too many redirects')
}

async function fetchFeed(key, send) {
  const response = await responseFor(feedURL, AbortSignal.timeout(20_000), send)
  const chunks = []
  let size = 0
  for await (const part of response) {
    size += part.length
    if (size > maxManifest) throw Error('Manifest too large')
    chunks.push(part)
  }
  return readManifest(Buffer.concat(chunks), key)
}

async function download(file, release, target, signal, onProgress, send) {
  const { size, sha256 } = release.assets[target]
  const combined = AbortSignal.any([signal, AbortSignal.timeout(20 * 60 * 1000)])
  const url = assetURL(release.version, target)
  const response = await responseFor(url, combined, send)
  const length = response.headers['content-length']
  if (length !== undefined && Number(length) !== size) {
    response.destroy()
    throw Error('Wrong update length')
  }
  const digest = createHash('sha256')
  let received = 0,
    previous = -1
  async function* chunks() {
    for await (const bytes of response) {
      combined.throwIfAborted()
      received += bytes.length
      if (received > size) throw Error('Unexpected update size')
      digest.update(bytes)
      const percent = Math.floor((100 * received) / size)
      if (percent > previous) {
        previous = percent
        onProgress(percent)
      }
      yield bytes
    }
    if (received !== size || digest.digest('hex') !== sha256)
      throw Error('Package did not match the signed release')
  }
  try {
    await writeFile(file, chunks(), { flag: 'wx', mode: 0o600, signal: combined })
  } catch (error) {
    response.destroy()
    if (error.code !== 'EEXIST') await unlink(file).catch(() => {})
    throw error
  }
}
module.exports = { fetchFeed, download, responseFor }
