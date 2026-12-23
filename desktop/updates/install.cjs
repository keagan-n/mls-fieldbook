const { execFile, spawn } = require('node:child_process')
const {
  access,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  rmdir,
  unlink,
  writeFile,
} = require('node:fs/promises')
const { constants } = require('node:fs')
const { dirname, join, resolve } = require('node:path')
const { promisify } = require('node:util')
const { targets, product } = require('./feed.cjs')
const run = promisify(execFile)

const backups = (profile) => join(profile, 'Update backups')
const pending = (profile) => join(profile, 'pending-update.json')

// An update can restore access to cases that this release cannot display.
// Check the stored records without resolving IDs, grading or changing timers.
const validId = (id) => typeof id === 'string' && id.trim().length > 0
const choice = (n) => Number.isInteger(n) && n >= 0 && n <= 3
const mode = (m) => ['Study', 'Timed', 'Exam'].includes(m)
const validAttempt = (a) =>
  validId(a?.id) && Number.isSafeInteger(a.at) && a.at >= 0 && typeof a.unsure === 'boolean'

function safeSession(s) {
  if (
    !mode(s?.mode) ||
    typeof s.title !== 'string' ||
    !Number.isFinite(s.started) ||
    !Array.isArray(s.items) ||
    !s.items.length ||
    !Number.isInteger(s.index) ||
    s.index < 0 ||
    s.index >= s.items.length
  )
    return false
  const done = s.phase === 'done'
  if (done && !Number.isFinite(s.finished)) return false
  if (s.mode === 'Study') {
    if (s.deadline !== undefined || (!done && !['answer', 'feedback'].includes(s.phase))) return false
  } else if (!done || !Number.isFinite(s.deadline)) {
    // Even a past deadline needs the study engine to commit the result first.
    return false
  }
  // Expired timed sets may have blanks. Every checked study item has a pick.
  const checked = done ? s.items.length : s.index + Number(s.phase === 'feedback')
  return s.items.every(
    (item, i) =>
      validId(item?.id) &&
      Array.isArray(item.order) &&
      item.order.length === 4 &&
      item.order.every(choice) &&
      new Set(item.order).size === 4 &&
      (item.firstPick === undefined || choice(item.firstPick)) &&
      (item.pick === undefined ? s.mode !== 'Study' || i >= checked : choice(item.pick)),
  )
}

function validateProgress(raw) {
  if (typeof raw !== 'string' || Buffer.byteLength(raw) > 6_000_000 || !raw.isWellFormed())
    throw Error('Missing or oversized progress')
  const p = JSON.parse(raw)
  if (
    p?.version !== 1 ||
    !Array.isArray(p.log) ||
    !p.log.every((a) => validAttempt(a) && choice(a.pick) && mode(a.mode)) ||
    (p.drills !== undefined &&
      (!Array.isArray(p.drills) ||
        !p.drills.every((a) => validAttempt(a) && typeof a.success === 'boolean'))) ||
    !Array.isArray(p.recent) ||
    !p.recent.every((s) => s?.phase === 'done' && safeSession(s)) ||
    !Array.isArray(p.saved) ||
    !p.saved.every(validId) ||
    !Array.isArray(p.read) ||
    !p.read.every(validId) ||
    !p.notes ||
    typeof p.notes !== 'object' ||
    Array.isArray(p.notes) ||
    !Object.entries(p.notes).every(
      ([id, n]) => validId(id) && typeof n?.reason === 'string' && typeof n.rule === 'string',
    )
  )
    throw Error('Invalid progress')
  if (p.session !== undefined && !safeSession(p.session))
    throw Error('Invalid session or exam in progress')
}

// Use the original bytes. There is no destination or filename in the IPC
// payload, and the file is closed and synced before quit.
async function backup(profile, version, raw) {
  validateProgress(raw)
  const folder = backups(profile)
  await mkdir(folder, { recursive: true, mode: 0o700 })
  if (!(await lstat(folder)).isDirectory()) throw Error('Invalid backup directory')
  const name =
    'MLS-Fieldbook-backup-' + version + '-' + new Date().toISOString().replaceAll(':', '-') + '.json'
  const path = join(folder, name)
  await writeFile(path, raw, { flag: 'wx', mode: 0o600, flush: true })
  if ((await readFile(path, 'utf8')) !== raw) throw Error('Backup check failed')
  return path
}

async function directory(target, profile, exe) {
  if (target.startsWith('darwin-')) {
    const app = resolve(dirname(exe), '../..')
    if (
      join(app, 'Contents', 'MacOS', 'MLS Fieldbook') !== exe ||
      !app.endsWith('/MLS Fieldbook.app') ||
      app.includes('/AppTranslocation/') ||
      (await realpath(app)) !== app ||
      !(await lstat(app)).isDirectory()
    )
      throw Error('Install the Mac app first')
    await access(dirname(app), constants.W_OK)
    return dirname(app)
  }
  if (
    target !== 'win32-x64' ||
    !process.env.LOCALAPPDATA ||
    join(process.env.LOCALAPPDATA, 'Programs', 'MLS Fieldbook', 'MLS Fieldbook.exe').toLowerCase() !==
      exe.toLowerCase()
  )
    throw Error('Run the Windows installer first')
  const folder = join(profile, 'Update downloads')
  await mkdir(folder, { recursive: true, mode: 0o700 })
  if (!(await lstat(folder)).isDirectory()) throw Error('Invalid update directory')
  return folder
}

async function stage(target, profile, exe) {
  const folder = await mkdtemp(join(await directory(target, profile, exe), '.fieldbook-update-'))
  const path = join(folder, targets[target])
  return { folder, path, cleanup: () => rm(folder, { recursive: true, force: true }) }
}

async function verifyMac(pkg, version) {
  const app = join(pkg.folder, 'MLS Fieldbook.app')
  await run('/usr/bin/ditto', ['-x', '-k', pkg.path, pkg.folder], { timeout: 180000 })
  if (!(await lstat(app)).isDirectory()) throw Error('Invalid bundle')
  const plist = join(app, 'Contents', 'Info.plist')
  for (const [field, expected] of [
    ['CFBundleIdentifier', product],
    ['CFBundleShortVersionString', version],
    ['CFBundleExecutable', 'MLS Fieldbook'],
  ]) {
    const { stdout } = await run('/usr/bin/plutil', ['-extract', field, 'raw', '-o', '-', plist])
    if (stdout.trim() !== expected) throw Error('Wrong application')
  }
  await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', app], { timeout: 120000 })
  await unlink(pkg.path)
}

function handoff(pkg, profile, exe, mac) {
  const program = mac ? join(dirname(exe), 'Fieldbook Updater') : pkg.path
  const args = mac ? [String(process.pid), pkg.folder, profile] : ['/S', '/FIELDUPDATE=' + process.pid]
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, {
      detached: true,
      windowsHide: true,
      cwd: profile,
      stdio: ['ignore', mac ? 'pipe' : 'ignore', 'ignore'],
    })
    const timeout = setTimeout(() => fail(Error('Update handoff timed out')), 15000)
    function fail(error) {
      clearTimeout(timeout)
      child.stdout?.destroy()
      reject(error)
    }
    function ready() {
      clearTimeout(timeout)
      child.stdout?.destroy()
      child.unref()
      resolve()
    }
    child.once('error', fail)
    if (mac) {
      child.stdout.once('end', () => fail(Error('Could not start the Mac helper')))
      child.stdout.once('data', (chunk) =>
        chunk.toString().trim() === 'ready' ? ready() : fail(Error('Unexpected helper response')),
      )
    } else child.once('spawn', ready)
  })
}

async function apply({ target, profile, exe, version, pkg }) {
  if (!Object.hasOwn(targets, target)) throw Error('Unsupported platform')
  const mac = target.startsWith('darwin-')
  if (mac) await verifyMac(pkg, version)
  await writeFile(pending(profile), JSON.stringify({ version }), {
    flag: 'wx',
    mode: 0o600,
    flush: true,
  })
  try {
    await handoff(pkg, profile, exe, mac)
  } catch (error) {
    await unlink(pending(profile)).catch(() => {})
    throw error
  }
}

async function acknowledge(profile, version) {
  const receipt = pending(profile)
  try {
    const raw = await readFile(receipt, 'utf8')
    // A partial write from a power loss must not block every future update.
    await unlink(receipt)
    return JSON.parse(raw).version === version ? 'updated' : 'interrupted'
  } catch (error) {
    if (error.code === 'ENOENT') return 'idle'
    return 'interrupted'
  }
}

// The installer may still be running at first launch. Retry on the next
// start. Only a known Setup file in one of our own temp folders is removed.
async function cleanWindowsDownloads(profile) {
  const base = join(profile, 'Update downloads')
  if (!(await lstat(base)).isDirectory()) return
  for (const entry of await readdir(base, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^\.fieldbook-update-[a-zA-Z0-9]{6}$/.test(entry.name)) continue
    const folder = join(base, entry.name)
    await unlink(join(folder, targets['win32-x64'])).catch(() => {})
    await rmdir(folder).catch(() => {})
  }
}

module.exports = {
  acknowledge,
  apply,
  backup,
  backups,
  cleanWindowsDownloads,
  stage,
  validateProgress,
  verifyMac,
}
