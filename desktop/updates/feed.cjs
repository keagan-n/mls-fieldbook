// Only the detached signature of the exact signed bytes authorizes a release.
// URLs and filenames always come from this client, never from release notes.
const { verify } = require('node:crypto')
const root = 'https://github.com/keagan-n/mls-fieldbook/releases'
const manifestName = 'fieldbook-update.json'
const latest = root + '/latest'
const feedURL = latest + '/download/' + manifestName
const targets = Object.freeze({
  'darwin-arm64': 'MLS-Fieldbook-Mac-Apple-Silicon.zip',
  'darwin-x64': 'MLS-Fieldbook-Mac-Intel.zip',
  'win32-x64': 'MLS-Fieldbook-Windows-x64-Setup.exe',
})
const product = 'io.github.keagan-n.mls-fieldbook'
const maxManifest = 32768
const maxPackage = 512 * 1024 * 1024

function requireValid(ok) {
  if (!ok) throw Error('Invalid MLS Fieldbook release')
}
function versionParts(value) {
  requireValid(typeof value === 'string' && /^(0|[1-9]\d{0,4})(\.(0|[1-9]\d{0,4})){2}$/.test(value))
  const numbers = value.split('.').map(Number)
  requireValid(numbers.every((n) => n <= 65535))
  return numbers
}
function compare(a, b) {
  const x = versionParts(a)
  const y = versionParts(b)
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
}
function assetURL(version, target) {
  versionParts(version)
  requireValid(Object.hasOwn(targets, target))
  return root + '/download/v' + version + '/' + targets[target]
}

function readManifest(raw, publicKey) {
  requireValid(Buffer.byteLength(raw) <= maxManifest)
  const { payload, signature } = JSON.parse(raw)
  requireValid(
    typeof payload === 'string' &&
      typeof signature === 'string' &&
      /^[A-Za-z0-9+/]{86}==$/.test(signature),
  )
  requireValid(verify(null, Buffer.from(payload), publicKey, Buffer.from(signature, 'base64')))
  const data = JSON.parse(payload)
  requireValid(data.format === 1 && data.product === product)
  versionParts(data.version)
  requireValid(Array.isArray(data.notes) && data.notes.length >= 1 && data.notes.length <= 5)
  for (const n of data.notes) {
    requireValid(
      typeof n === 'string' &&
        n.trim().length > 0 &&
        n.length <= 240 &&
        !/[\0-\x1f\u202a-\u202e\u2066-\u2069]/.test(n),
    )
  }
  for (const [id, name] of Object.entries(targets)) {
    const entry = data.assets[id]
    requireValid(
      entry?.name === name &&
        Number.isSafeInteger(entry.size) &&
        entry.size > 0 &&
        entry.size <= maxPackage,
    )
    requireValid(typeof entry.sha256 === 'string' && /^[0-9a-f]{64}$/.test(entry.sha256))
  }
  return data
}

module.exports = {
  readManifest,
  compare,
  targets,
  product,
  feedURL,
  latest,
  manifestName,
  maxManifest,
  assetURL,
}
