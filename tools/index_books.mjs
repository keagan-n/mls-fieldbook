// Preparation only. The app never opens a PDF or receives a file path.
import { readFile, writeFile, realpath } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { runnerImport } from 'vite'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

const [input, output] = process.argv.slice(2)
if (!input || !output) throw Error('Pass a private titles index and a private output folder.')
const dir = await realpath(output)
const root = await realpath(resolve(import.meta.dirname, '..'))
if (dir === root || dir.startsWith(root + sep))
  throw Error('Keep prepared files outside the repository.')
const inventory = JSON.parse(await readFile(input, 'utf8'))
const feature = async (name) =>
  (await runnerImport(resolve(root, 'app/features/books/' + name + '.ts'))).module
const { identify } = await feature('originals')
const { bocSets, harrSets } = await feature('pages')
const { bocItem } = await feature('bocLocal')
const { harrItem } = await feature('harrLocal')
for (const [idx, kind] of [
  [1, 'boc'],
  [17, 'harr'],
]) {
  const data = new Uint8Array(await readFile(inventory[idx].path))
  if ((await identify(data.buffer)) !== kind)
    throw Error('Unverified PDF edition. No automatic matching.')
  const task = getDocument({ data, useWorkerFetch: false, useWasm: false })
  try {
    const pdf = await task.promise
    const results = []
    const sets = kind === 'boc' ? bocSets('') : harrSets('')
    for (const [i, set] of sets.entries()) {
      if (set.title === 'Microbiology') continue
      for (let item = 1; item <= set.count; item++) {
        const view = set.locate(item)
        if (view.unavailable) continue
        const q = kind === 'boc' ? await bocItem(pdf, set, item) : await harrItem(pdf, set, item)
        if (q.key === undefined || !q.prompt.length) continue
        results.push(
          kind === 'boc'
            ? { chapter: i + 1, item, ...q }
            : { mock: !!set.mock, item, ...q, images: view.images, answer: view.answer },
        )
      }
    }
    await writeFile(
      resolve(dir, kind === 'boc' ? 'boc-parsed.json' : 'harr-views.json'),
      JSON.stringify(results),
      { mode: 0o600, flag: 'wx' },
    )
    console.log(kind, results.length, 'item locations')
  } finally {
    await task.destroy()
  }
}
