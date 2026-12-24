const { app, safeStorage } = require('electron')
const { join, isAbsolute, extname } = require('node:path')
const { readdir } = require('node:fs/promises')
const { bindLibraryIPC } = require('./libraryIPC.cjs')
const { privateBooks } = require('./privateBooks.cjs')

function library() {
  return privateBooks(join(app.getPath('userData'), 'Private Library'), safeStorage)
}

function bindLibrary(win, home) {
  const shelf = library()
  const { linkedLibrary } = require('./studyBase.cjs')
  const { renderRegion } = require('./renderRegion.cjs')
  bindLibraryIPC(win, home, linkedLibrary(shelf, shelf, require('./studyLinks.json'), renderRegion))
}

const operations = [
  'import-private-library',
  'import-private-originals',
  'verify-private-library',
  'backup-private-library',
  'restore-private-library',
]
const commands = process.argv.filter((arg) =>
  operations.some((op) => arg === '--' + op || arg.startsWith('--' + op + '=')),
)

async function password() {
  // Never accept a passphrase in argv, logs, profile storage or a renderer.
  if (process.stdin.isTTY) throw Error('Expected a private pipe on standard input')
  let value = ''
  process.stdin.setEncoding('utf8')
  for await (const chunk of process.stdin) {
    value += chunk
    if (value.length > 514) throw Error('Invalid passphrase length')
  }
  return value.replace(/\r?\n$/, '')
}

async function runLibraryCommand() {
  if (commands.length !== 1) throw Error('Expected one operation')
  const [op, ...parts] = commands[0].slice(2).split('=')
  const path = parts.join('=')
  if (op !== 'verify-private-library' && !isAbsolute(path)) throw Error('Expected absolute path')
  if (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')
    throw Error('An OS key store is required')
  if (!(await safeStorage.isAsyncEncryptionAvailable())) throw Error('No local encryption available')
  const shelf = library()
  if (op === 'import-private-library') {
    await shelf.importPack(path)
  } else if (op === 'import-private-originals') {
    const entries = await readdir(path, { withFileTypes: true, recursive: true })
    const paths = entries
      .filter((f) => f.isFile() && extname(f.name).toLowerCase() === '.pdf')
      .map((f) => join(f.parentPath, f.name))
      .sort()
    if (!paths.length) throw Error('Missing PDFs')
    await shelf.add(paths)
  } else if (op === 'backup-private-library') {
    await shelf.backup(path, await password())
  } else if (op === 'restore-private-library') {
    await shelf.restore(path, await password())
  }
  const stats = await shelf.verify()
  console.log('Verified private library', JSON.stringify(stats))
}
module.exports = { bindLibrary, hasLibraryCommand: commands.length > 0, runLibraryCommand }
