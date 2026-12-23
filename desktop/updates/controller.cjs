const { compare, targets } = require('./feed.cjs')
const transport = require('./transport.cjs')
const installer = require('./install.cjs')

// Only the main process can hold a release. The renderer never chooses a
// version, download URL, file destination, executable or command arguments.
function createUpdater({
  target,
  current,
  profile,
  exe,
  publicKey,
  notify,
  quit,
  network = transport,
  system = installer,
}) {
  if (!Object.hasOwn(targets, target)) throw Error('Unsupported update target')
  let state = { phase: 'idle', current }
  let release
  let request
  const status = () => state
  function show(phase, details = {}) {
    state = { phase, current, ...details }
    notify(state)
    return state
  }
  function offer() {
    return { version: release.version, notes: release.notes, size: release.assets[target].size }
  }
  async function initialize() {
    if (target === 'win32-x64') await system.cleanWindowsDownloads(profile).catch(() => {})
    const result = await system.acknowledge(profile, current)
    if (result === 'interrupted') return show('error', { error: 'interrupted' })
    return show(result)
  }
  async function check() {
    if (['checking', 'downloading', 'installing'].includes(state.phase)) return state
    show('checking')
    try {
      const candidate = await network.fetchFeed(publicKey)
      release = compare(candidate.version, current) > 0 ? candidate : undefined
      return release ? show('available', offer()) : show('current')
    } catch {
      release = undefined
      return show('error', { error: 'check' })
    }
  }
  function cancel() {
    if (state.phase === 'downloading') request?.abort()
    return state
  }
  async function install(raw) {
    if (state.phase !== 'available' || !release) return state
    // Don't download an installer if this snapshot cannot be backed up.
    try {
      installer.validateProgress(raw)
    } catch {
      return show('error', { error: 'backup' })
    }
    request = new AbortController()
    const { signal } = request
    let pkg
    let issue = 'location'
    show('downloading', { ...offer(), percent: 0 })
    try {
      pkg = await system.stage(target, profile, exe)
      signal.throwIfAborted()
      issue = 'download'
      await network.download(pkg.path, release, target, signal, (percent) => {
        show('downloading', { ...offer(), percent })
      })
      signal.throwIfAborted()
      show('installing', offer())
      issue = 'backup'
      await system.backup(profile, current, raw)
      issue = 'install'
      await system.apply({ target, profile, exe, version: release.version, pkg })
    } catch {
      if (pkg) await pkg.cleanup().catch(() => {})
      return signal.aborted ? show('available', offer()) : show('error', { error: issue })
    } finally {
      request = undefined
    }
    // Once handed off, only the independent installer owns the staging folder.
    quit()
    return state
  }
  return { initialize, status, check, install, cancel }
}
module.exports = { createUpdater }
