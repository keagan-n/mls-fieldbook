// Optional offline authoring aid. Never stage this index or any input PDF.
// Coordinates use displayed page points from the upper left, including rotation.
import { getDocument, OPS, Util } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { createHash } from 'node:crypto'
import { lstat, readFile, realpath, readdir, writeFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'

const [source, output] = process.argv.slice(2)
if (!source || !output)
  throw Error('Supply a private inventory or PDF directory and an empty private output directory')
const root = await realpath(resolve(import.meta.dirname, '..'))
const dir = await realpath(output)
if (dir === root || dir.startsWith(root + sep) || (await readdir(dir)).length)
  throw Error('Use an empty directory outside the checkout')
const inputs = (await lstat(source)).isDirectory()
  ? (await readdir(source, { recursive: true, withFileTypes: true }))
      .filter((f) => f.isFile() && /\.pdf$/i.test(f.name))
      .map((f) => join(f.parentPath, f.name))
  : JSON.parse(await readFile(source, 'utf8')).map((row) => row.path)
if (!inputs.length) throw Error('No source documents')
const round = (n) => Math.round(n * 10) / 10
const marker =
  /\b(fig(?:ure)?\.?|plate|table|case|question|answer|rationale|explanation)\s*([0-9]{1,4}(?:[-.–][0-9]{1,4})?[A-Z]?)\b|^\s*([0-9]{1,4})[.)]\s+/i
function anchors(items, view) {
  const result = []
  for (const item of items) {
    if (!item.str) continue
    const match = item.str.match(marker)
    if (!match) continue
    const [x, y] = view.convertToViewportPoint(item.transform[4], item.transform[5])
    result.push([
      match[1]?.toLowerCase().replace(/^fig.*/, 'figure') || 'numbered',
      match[2] || match[3],
      round(x),
      round(y),
    ])
  }
  return result
}
function images(list, view) {
  const stack = []
  const result = []
  let matrix = view.transform
  for (let i = 0; i < list.fnArray.length; i++) {
    const args = list.argsArray[i]
    switch (list.fnArray[i]) {
      case OPS.save:
        stack.push(matrix)
        break
      case OPS.restore:
        matrix = stack.pop() ?? view.transform
        break
      case OPS.transform:
        matrix = Util.transform(matrix, args)
        break
      case OPS.paintFormXObjectBegin:
        stack.push(matrix)
        if (args[0]) matrix = Util.transform(matrix, args[0])
        break
      case OPS.paintFormXObjectEnd:
        matrix = stack.pop() ?? view.transform
        break
      case OPS.paintImageXObject:
      case OPS.paintInlineImageXObject: {
        const [a, b, c, d, e, f] = matrix
        const left = Math.max(0, Math.min(e, a + e, c + e, a + c + e))
        const top = Math.max(0, Math.min(f, b + f, d + f, b + d + f))
        const w = Math.min(view.width, Math.max(e, a + e, c + e, a + c + e)) - left
        const h = Math.min(view.height, Math.max(f, b + f, d + f, b + d + f)) - top
        if (w > 0 && h > 0) result.push([left, top, w, h].map(round))
        break
      }
    }
  }
  return result
}
const counts = { books: 0, pages: 0, withoutText: 0, images: 0, markers: 0, partial: 0 }
const seen = new Set()
for (const path of inputs) {
  const file = await lstat(path)
  if (!file.isFile() || !file.size || file.size > 300_000_000) throw Error('Invalid input file')
  const data = new Uint8Array(await readFile(path))
  const digest = createHash('sha256').update(data).digest('hex')
  if (seen.has(digest)) continue
  seen.add(digest)
  const task = getDocument({
    data,
    verbosity: 0,
    useWorkerFetch: false,
    useWasm: false,
    isEvalSupported: false,
    maxImageSize: 32000000,
  })
  const pages = []
  try {
    const pdf = await task.promise
    for (let page = 1; page <= pdf.numPages; page++) {
      const p = await pdf.getPage(page)
      const view = p.getViewport({ scale: 1 })
      const entry = { page, width: round(view.width), height: round(view.height) }
      try {
        const { items } = await p.getTextContent()
        entry.text = items.some((t) => t.str?.trim())
        if (!entry.text) counts.withoutText++
        entry.markers = anchors(items, view)
        counts.markers += entry.markers.length
        entry.images = images(await p.getOperatorList(), view)
        counts.images += entry.images.length
      } catch {
        entry.partial = true
        counts.partial++
      } finally {
        p.cleanup()
      }
      pages.push(entry)
      counts.pages++
    }
  } finally {
    await task.destroy()
  }
  await writeFile(join(dir, digest + '.json'), JSON.stringify({ version: 1, digest, pages }), {
    flag: 'wx',
    mode: 0o600,
  })
  counts.books++
  console.log(counts.books, counts.pages, counts.partial)
}
console.log(JSON.stringify(counts))
