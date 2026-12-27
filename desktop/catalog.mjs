// Build-time record only. Never stage the record or the original source files.
// Detect stale dist after an editorial change, including a new hold list.
import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile, lstat } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '..')
const receipt = join(root, 'dist', 'catalog.sha256')
async function fingerprint() {
  const hash = createHash('sha256')
  const assets = await readdir(join(root, 'dist', 'assets'))
  for (const name of [
    'content/history.json',
    'content/textbooks.json',
    'content/mock-exams.json',
    'content/library-lessons.json',
    'app/generated.json',
    'app/core/studyMatches.json',
    'app/core/studyTopics.json',
    'app/core/figureReview.json',
    'desktop/studyLinks.json',
    'dist/index.html',
    ...assets.sort().map((asset) => 'dist/assets/' + asset),
  ]) {
    const file = join(root, name)
    if (!(await lstat(file)).isFile()) throw Error('Expected a regular file in the catalog build')
    const bytes = await readFile(file)
    hash.update(JSON.stringify([name, bytes.length])).update(bytes)
  }
  return hash.digest('hex')
}
export async function checkCatalog() {
  if ((await readFile(receipt, 'utf8')).trim() !== (await fingerprint()))
    throw Error('The study catalog or assets changed. Run npm run build before packaging.')
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href &&
  process.argv.includes('--record')
) {
  await writeFile(receipt, (await fingerprint()) + '\n', { flag: 'wx' })
}
