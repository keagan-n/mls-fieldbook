const assert = require('node:assert/strict')
const { test } = require('node:test')
const { createHash, generateKeyPairSync, sign } = require('node:crypto')
const { existsSync } = require('node:fs')
const { mkdtemp, readFile, writeFile, readdir, stat, mkdir, rm, symlink } = require('node:fs/promises')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { Readable } = require('node:stream')
const {
  product,
  targets,
  assetURL,
  compare,
  feedURL,
  maxManifest,
  readManifest,
} = require('../desktop/updates/feed.cjs')
const { download, fetchFeed, responseFor } = require('../desktop/updates/transport.cjs')
const { acknowledge, backup, backups, cleanWindowsDownloads } = require('../desktop/updates/install.cjs')
const { createUpdater } = require('../desktop/updates/controller.cjs')

const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const target = 'win32-x64'
const content = Buffer.from('test package bytes')
const assets = Object.fromEntries(
  Object.entries(targets).map(([id, name]) => [
    id,
    {
      name,
      size: content.length,
      sha256: createHash('sha256').update(content).digest('hex'),
    },
  ]),
)
const example = { format: 1, product, version: '0.10.0', notes: ['New study tools'], assets }
const progress = JSON.stringify({ version: 1, saved: [], read: [], log: [], recent: [], notes: {} })
const storedSession = {
  mode: 'Study',
  phase: 'answer',
  title: 'Practice',
  started: 100,
  index: 0,
  items: [{ id: 'A01', order: [2, 1, 0, 3] }],
}
function signed(data) {
  const payload = JSON.stringify(data)
  const signature = sign(null, Buffer.from(payload), privateKey).toString('base64')
  return Buffer.from(JSON.stringify({ payload, signature }))
}
async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), 'fieldbook-verify-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}
const response = (chunks = [], statusCode = 200, headers = {}) =>
  Object.assign(Readable.from(chunks), { statusCode, headers })

test('Version comparisons are numeric. Release links use only known targets and canonical tags.', () => {
  assert.ok(compare('0.10.0', '0.9.9') > 0)
  assert.ok(compare('1.0.0', '0.11.99') > 0)
  assert.ok(compare('2.1.1', '2.1.9') < 0)
  assert.equal(compare('0.4.0', '0.4.0'), 0)
  for (const bad of ['v0.4.0', '1.2', '1.00.1', '1.2.3-rc1', '65536.0.0', '../1.2.3', null])
    assert.throws(() => assetURL(bad, target))
  assert.throws(() => assetURL('1.2.3', 'unknown'))
  assert.equal(
    assetURL('1.2.3', target),
    'https://github.com/keagan-n/mls-fieldbook/releases/download/v1.2.3/MLS-Fieldbook-Windows-x64-Setup.exe',
  )
})
test('Only authenticated release metadata for the right app is accepted', async () => {
  const raw = signed(example)
  assert.deepEqual(readManifest(raw, publicKey), example)
  assert.throws(() => readManifest(raw.toString().replace('study', 'other'), publicKey))
  assert.throws(() => readManifest(raw, generateKeyPairSync('ed25519').publicKey))
  assert.throws(() => readManifest(JSON.stringify(example), publicKey))
  for (const patch of [
    { format: 2 },
    { product: 'other' },
    { notes: [] },
    { notes: ['a\nb'] },
    { notes: ['a'.repeat(241)] },
    { assets: {} },
    { version: '2.1.3-beta' },
  ]) {
    assert.throws(() => readManifest(signed({ ...example, ...patch }), publicKey))
  }
  for (const patch of [{ name: 'elsewhere.exe' }, { size: 0 }, { size: 2 ** 30 }, { sha256: '00' }]) {
    assert.throws(() =>
      readManifest(
        signed({ ...example, assets: { ...assets, [target]: { ...assets[target], ...patch } } }),
        publicKey,
      ),
    )
  }
  const feed = await fetchFeed(publicKey, (u) => {
    assert.equal(u.href, feedURL)
    return response([raw.subarray(0, 4), raw.subarray(4)])
  })
  assert.deepEqual(feed, example)
  await assert.rejects(
    fetchFeed(publicKey, () => response([Buffer.alloc(maxManifest + 1)])),
    /too large/,
  )
})
test('Only bounded HTTPS redirects to GitHub are followed', async () => {
  const controller = new AbortController()
  const redirect = (location) => response([], 302, { location })
  for (const url of [
    'http://github.com/file',
    'https://invalid.example/',
    'https://name@github.com/',
    'https://github.com:444/',
  ]) {
    let count = 0
    await assert.rejects(
      responseFor(feedURL, controller.signal, () => {
        count++
        return redirect(url)
      }),
      /host/,
    )
    assert.equal(count, 1)
  }
  await assert.rejects(
    responseFor(feedURL, controller.signal, () => redirect('/loop')),
    /redirects/,
  )
  await assert.rejects(
    responseFor(feedURL, controller.signal, () => response([], 404)),
    /request failed/,
  )
  const final = response([content])
  assert.equal(
    await responseFor(feedURL, controller.signal, (url) =>
      url.hostname === 'github.com'
        ? redirect('https://release-assets.githubusercontent.com/data')
        : final,
    ),
    final,
  )
})
test('Complete packages match their signed digests and never overwrite an existing file', async (t) => {
  const file = join(await workspace(t), 'setup.exe')
  const progress = []
  const get = () =>
    download(
      file,
      example,
      target,
      new AbortController().signal,
      (n) => progress.push(n),
      () => response([content.subarray(0, 5), content.subarray(5)]),
    )
  await get()
  assert.deepEqual(progress, [Math.floor(500 / content.length), 100])
  assert.deepEqual(await readFile(file), content)
  await writeFile(file, 'existing')
  await assert.rejects(get(), { code: 'EEXIST' })
  assert.equal(await readFile(file, 'utf8'), 'existing')
})
test('Truncated, oversized, corrupted, cancelled and length-mismatched downloads are discarded', async (t) => {
  const file = join(await workspace(t), 'setup.exe')
  const controller = new AbortController()
  for (const stream of [
    response([content.subarray(0, -1)]),
    response([content, content]),
    response([Buffer.alloc(content.length)]),
    response([content], 200, { 'content-length': '1' }),
  ]) {
    await assert.rejects(
      download(
        file,
        example,
        target,
        controller.signal,
        () => {},
        () => stream,
      ),
    )
    assert.equal(existsSync(file), false)
  }
  await assert.rejects(
    download(
      file,
      example,
      target,
      controller.signal,
      () => controller.abort(),
      () => response([content.subarray(0, 1), content.subarray(1)]),
    ),
  )
  assert.equal(existsSync(file), false)
})
test('Automatic backups preserve the export bytes and exclude live exams and unreadable progress', async (t) => {
  const profile = await workspace(t)
  for (const unsafe of [
    '',
    null,
    '{}',
    'x'.repeat(6_000_001),
    JSON.stringify({ ...JSON.parse(progress), notes: [] }),
    JSON.stringify({ ...JSON.parse(progress), session: { mode: 'Study', phase: 'invalid' } }),
    JSON.stringify({ ...JSON.parse(progress), session: { mode: 'Exam', phase: 'answer' } }),
    JSON.stringify({ ...JSON.parse(progress), session: { mode: 'Timed', phase: 'check' } }),
  ])
    await assert.rejects(backup(profile, '0.4.0', unsafe))
  assert.equal(existsSync(backups(profile)), false)
  const path = await backup(profile, '0.4.0', progress)
  assert.equal(await readFile(path, 'utf8'), progress)
  if (process.platform !== 'win32') assert.equal((await stat(path)).mode & 0o077, 0)
  const saved = JSON.stringify({ ...JSON.parse(progress), session: storedSession })
  const activePath = await backup(profile, '0.3.0', saved)
  assert.equal(await readFile(activePath, 'utf8'), saved)
  const other = await workspace(t)
  await symlink(profile, backups(other), 'junction')
  await assert.rejects(backup(other, '0.4.0', progress))
})
test('A future or missing library ID survives an upgrade backup exactly as stored', async (t) => {
  const dir = await workspace(t)
  const id = 'local-unavailable-in-this-release'
  const item = { ...storedSession.items[0], id, pick: 0, firstPick: 2 }
  const finished = {
    ...storedSession,
    mode: 'Timed',
    phase: 'done',
    deadline: 90100,
    finished: 90100,
    items: [item],
    expired: true,
  }
  const profile = {
    ...JSON.parse(progress),
    log: [{ id, pick: 0, mode: 'Timed', at: 90100, unsure: false }],
    saved: [id],
    notes: { [id]: { reason: 'Résumé', rule: 'Review Δ' } },
    recent: [finished],
    session: { ...storedSession, items: [item], phase: 'feedback' },
  }
  const raw = JSON.stringify(profile, null, 2) + '\n'
  const file = await backup(dir, '0.5.0', raw)
  assert.deepEqual(await readFile(file), Buffer.from(raw))
})
test('An unavailable case cannot mask a corrupt record or unfinished timer', async (t) => {
  const dir = await workspace(t)
  const base = { ...JSON.parse(progress), saved: ['missing-local-id'] }
  const timed = { ...storedSession, mode: 'Exam', deadline: 90100 }
  for (const partial of [
    { log: [{ id: 'missing-local-id', pick: 4, at: 100, mode: 'Study', unsure: false }] },
    { notes: { A01: null } },
    { saved: [null] },
    { session: { ...storedSession, phase: 'feedback' } },
    { session: { ...storedSession, items: [{ id: 'X', order: [0, 0, 2, 3] }] } },
    { session: { ...storedSession, phase: 'done', finished: 100, deadline: 90100 } },
    { session: timed },
    { session: { ...timed, mode: 'Timed', phase: 'check', index: -1 } },
    { session: { ...timed, phase: 'done' } },
    { recent: [timed] },
  ]) {
    await assert.rejects(backup(dir, '0.5.0', JSON.stringify({ ...base, ...partial })))
  }
  assert.equal(existsSync(backups(dir)), false)
})
test('A restart acknowledges only the expected version and a pending interruption appears once', async (t) => {
  const profile = await workspace(t)
  const file = join(profile, 'pending-update.json')
  assert.equal(await acknowledge(profile, '0.4.0'), 'idle')
  await writeFile(file, JSON.stringify({ version: '0.4.0' }))
  assert.equal(await acknowledge(profile, '0.3.0'), 'interrupted')
  assert.equal(await acknowledge(profile, '0.3.0'), 'idle')
  await writeFile(file, JSON.stringify({ version: '0.4.0' }))
  assert.equal(await acknowledge(profile, '0.4.0'), 'updated')
  await writeFile(file, '{')
  assert.equal(await acknowledge(profile, '0.4.0'), 'interrupted')
  assert.equal(existsSync(file), false)
})
test('Windows cleanup only removes the exact setup file in a private staging folder', async (t) => {
  const profile = await workspace(t)
  const dir = join(profile, 'Update downloads', '.fieldbook-update-aB12C3')
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, targets[target]), content)
  await writeFile(join(dir, 'unrelated'), 'keep me')
  await cleanWindowsDownloads(profile)
  assert.deepEqual(await readdir(dir), ['unrelated'])
})
function controller({ failure, version = '0.10.0', wait } = {}) {
  const calls = []
  const states = []
  const operation = (name) => {
    calls.push(name)
    if (failure === name) throw Error('Example local path must stay private')
  }
  const updater = createUpdater({
    current: '0.9.9',
    target,
    profile: '/tmp/demo',
    exe: 'app',
    publicKey,
    notify: (s) => states.push(s),
    quit: () => operation('quit'),
    network: {
      async fetchFeed(key) {
        assert.equal(key, publicKey)
        operation('fetch')
        return { ...example, version }
      },
      async download(file, release, id, signal, percent) {
        assert.equal(id, target)
        assert.equal(file, 'file')
        assert.equal(release.version, version)
        operation('download')
        percent(53)
        if (wait) await wait()
        signal.throwIfAborted()
      },
    },
    system: {
      async stage() {
        operation('stage')
        return { path: 'file', cleanup: async () => operation('clean') }
      },
      async backup(_dir, old, raw) {
        assert.equal(old, '0.9.9')
        assert.equal(raw, progress)
        operation('backup')
      },
      async apply(options) {
        assert.equal(options.version, version)
        operation('apply')
      },
      async cleanWindowsDownloads() {},
      async acknowledge() {
        return 'idle'
      },
    },
  })
  return { updater, calls, states }
}
test('A newer release requires a separate action. Back up before installer handoff and quit only once.', async () => {
  const { updater, calls, states } = controller()
  await updater.initialize()
  await updater.install(progress)
  assert.deepEqual(calls, [])
  await Promise.all([updater.check(), updater.check()])
  assert.equal(updater.status().phase, 'available')
  assert.deepEqual(calls, ['fetch'])
  await Promise.all([updater.install(progress), updater.install(progress), updater.check()])
  assert.deepEqual(calls, ['fetch', 'stage', 'download', 'backup', 'apply', 'quit'])
  assert.deepEqual(
    states.map((s) => s.phase),
    ['idle', 'checking', 'available', 'downloading', 'downloading', 'installing'],
  )
})
test('No installs are offered for older or equal versions', async () => {
  for (const version of ['0.9.8', '0.9.9']) {
    const { updater, calls } = controller({ version })
    await updater.check()
    await updater.install(progress)
    assert.equal(updater.status().phase, 'current')
    assert.deepEqual(calls, ['fetch'])
  }
})
test('Unsafe progress blocks staging and downloading even if the renderer missed it', async () => {
  const overLimit = JSON.stringify({
    ...JSON.parse(progress),
    notes: { A01: { reason: '', rule: '€'.repeat(2_000_000) } },
  })
  assert.ok(overLimit.length < 6_000_000)
  for (const raw of [
    null,
    '{',
    overLimit,
    JSON.stringify({
      ...JSON.parse(progress),
      session: { ...storedSession, mode: 'Timed', deadline: 90100 },
    }),
  ]) {
    const { updater, calls } = controller()
    await updater.check()
    await updater.install(raw)
    assert.deepEqual(updater.status(), { phase: 'error', current: '0.9.9', error: 'backup' })
    assert.deepEqual(calls, ['fetch'])
    await updater.check()
    await updater.install(progress)
    assert.equal(calls.at(-1), 'quit')
  }
})
test('Cancellation after streaming starts cleans up, skips the backup and allows a retry', async () => {
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  const { updater, calls } = controller({ wait: () => gate })
  await updater.check()
  const busy = updater.install(progress)
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(updater.status().percent, 53)
  updater.cancel()
  release()
  await busy
  assert.deepEqual(calls, ['fetch', 'stage', 'download', 'clean'])
  assert.equal(updater.status().phase, 'available')
  await updater.install(progress)
  assert.equal(calls.at(-1), 'quit')
})
test('A failure at any step leaves Fieldbook open and does not expose internal messages', async () => {
  for (const [failure, error] of Object.entries({
    fetch: 'check',
    stage: 'location',
    download: 'download',
    backup: 'backup',
    apply: 'install',
  })) {
    const { updater, calls } = controller({ failure })
    await updater.check()
    await updater.install(progress)
    assert.deepEqual(updater.status(), { phase: 'error', current: '0.9.9', error })
    assert.equal(calls.includes('quit'), false)
    if (failure !== 'apply') assert.equal(calls.includes('apply'), false)
    if (!['fetch', 'stage'].includes(failure)) assert.equal(calls.at(-1), 'clean')
  }
})
