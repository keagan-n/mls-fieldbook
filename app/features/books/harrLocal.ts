import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { BookSet, Region } from './pages'
import rows from './harrOptions.json'

type Item = { prompt: Region[]; options?: Region[][]; key?: number }
type Run = { x: number; y: number; text: string }

// Retain the local answer page only for the life of this document. The mock
// prints all its answers on one page, whereas each plate has its own column.
const cache = new WeakMap<PDFDocumentProxy, Map<number, Promise<Run[]>>>()

async function answerPage(pdf: PDFDocumentProxy, page: number) {
  const source = await pdf.getPage(page)
  const { height } = source.getViewport({ scale: 1 })
  const { items } = await source.getTextContent()
  const runs: Run[] = []
  for (const run of items) {
    if (!('str' in run) || !run.str.trim()) continue
    runs.push({ x: run.transform[4], y: height - run.transform[5], text: run.str.trim() })
  }
  return runs
}

async function readKey(pdf: PDFDocumentProxy, box: Region, item: number, mock: boolean) {
  let pages = cache.get(pdf)
  if (!pages) {
    pages = new Map()
    cache.set(pdf, pages)
  }
  let pending = pages.get(box.page)
  if (!pending) {
    pending = answerPage(pdf, box.page)
    pages.set(box.page, pending)
  }
  const runs = (await pending).filter(
    ({ x, y }) => x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height,
  )
  const marker = item + '.'
  const matches: string[] = []
  for (const run of runs) {
    if (mock) {
      if (!run.text.startsWith(marker)) continue
      const letter = run.text.slice(marker.length).trim()
      if (/^[A-D]$/.test(letter)) matches.push(letter)
    } else if (run.text === marker && run.x < box.x + 10) {
      // A plate answer begins with separate number and letter runs. Ignore
      // letters in the explanation, even on the first line.
      for (const other of runs) {
        if (
          Math.abs(other.y - run.y) < 0.5 &&
          other.x > run.x &&
          other.x < box.x + 20 &&
          /^[A-D]$/.test(other.text)
        )
          matches.push(other.text)
      }
    }
  }
  return matches.length === 1 ? 'ABCD'.indexOf(matches[0]) : undefined
}

/** Geometry for the matched Harr fourth edition only. Items are one-based. */
export async function harrItem(pdf: PDFDocumentProxy, set: BookSet, item: number): Promise<Item> {
  if (!Number.isInteger(item) || item < 1 || item > set.count) throw new RangeError('Invalid item')
  const view = set.locate(item)
  const mock = Boolean(set.mock)
  const key = await readKey(pdf, view.answer, item, mock)
  // A row stores two left edges, then six horizontal cuts in top-left PDF
  // points. Each interval includes all wrapped lines and excludes the labels.
  const row = (mock ? rows.mock : rows.plate)[item - 1]
  if (!row || row.length !== 8) return { prompt: [view.prompt], key }
  const [stemX, optionX, ...cuts] = row
  const strip = (i: number): Region => ({
    page: view.prompt.page,
    x: i === 0 ? stemX : optionX,
    y: cuts[i],
    width: (mock ? 119 : 132) - (i === 0 ? 0 : 7),
    height: Math.round((cuts[i + 1] - cuts[i]) * 10) / 10,
  })
  return { prompt: [strip(0)], options: [1, 2, 3, 4].map((i) => [strip(i)]), key }
}
