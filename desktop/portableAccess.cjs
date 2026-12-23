const { app } = require('electron')
const { mkdirSync, lstatSync } = require('node:fs')
const { join, isAbsolute } = require('node:path')
const { bindLibraryIPC } = require('./libraryIPC.cjs')
const { linkedLibrary, studyBase } = require('./studyBase.cjs')
const { renderRegion } = require('./renderRegion.cjs')
const { portableBooks } = require('./portableBooks.cjs')
const portable = require('./package.json').fieldbookPortable === true

// Only the separately named ZIP edition has a different Chromium profile.
// Set both paths before the single-instance lock and before ready.
if (portable) {
  const base =
    app.commandLine.getSwitchValue('user-data-dir') ||
    (process.platform === 'win32' && process.env.LOCALAPPDATA) ||
    app.getPath('appData')
  if (!isAbsolute(base)) throw Error('An absolute portable data directory is required')
  const profile = join(base, 'MLS Fieldbook Portable')
  mkdirSync(profile, { recursive: true, mode: 0o700 })
  if (!lstatSync(profile).isDirectory()) throw Error('Invalid portable profile')
  app.setPath('userData', profile)
  app.setPath('sessionData', profile)
}
const location = join(app.getPath('userData'), 'Study Library')
const shelf = portableBooks(location)
const baseLibrary = studyBase(location)
function bindLibrary(win, home) {
  bindLibraryIPC(
    win,
    home,
    portable
      ? linkedLibrary(shelf, baseLibrary, require('./studyLinks.json'), renderRegion)
      : require('./transfer.cjs').desktopTransfer(win, shelf, baseLibrary, renderRegion),
  )
}

const commands = process.argv.filter((arg) =>
  /^--(?:import|provision|verify|backup|restore)-(?:private|study)-/.test(arg),
)
async function runLibraryCommand() {
  if (commands.length !== 1) throw Error('Expected one local operation')
  const [op, ...parts] = commands[0].split('=')
  const path = parts.join('=')
  const both = op === '--provision-study-library'
  const books = op === '--import-study-books'
  const bank = op === '--import-study-library'
  if (both || books || bank) {
    if (!isAbsolute(path) || !lstatSync(path).isDirectory())
      throw Error('Expected an absolute directory')
    console.log('Local study data is unencrypted and stays outside the app.')
    if (both || books)
      console.log('Added books', await baseLibrary.add(both ? join(path, 'books') : path))
    if (both || bank) await shelf.importPack(path)
  } else if (parts.length || !['--verify-study-books', '--verify-study-library'].includes(op)) {
    throw Error('Unsupported local operation')
  }
  if (both || books || op === '--verify-study-books')
    console.log('Verified local books', JSON.stringify(await baseLibrary.verify()))
  if (both || bank || op === '--verify-study-library')
    console.log('Verified local study pack', JSON.stringify(await shelf.verify()))
}
module.exports = { bindLibrary, hasLibraryCommand: commands.length > 0, runLibraryCommand }
