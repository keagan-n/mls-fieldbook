import type { PDFDocumentProxy } from 'pdfjs-dist'
import chapters from './bocPages.json'
import cuts from './bocOptions.json'
import type { BookSet, Region } from './pages'

export type BocItem = { prompt: Region[]; options?: Region[][]; key?: number }

// The edition's eight answer grids run down each column. PDF.js can join a
// number and its letter, or return the letter separately. Both end at the
// same horizontal position. Reject incomplete grids instead of shifting keys.
const rowsPerColumn = [56, 56, 52, 40, 34, 56, 54, 54]
type Cell = { x: number; y: number; index: number }
const byDocument = new WeakMap<PDFDocumentProxy, Map<number, Promise<number[] | undefined>>>()

async function readGrid(pdf: PDFDocumentProxy, chapter: number) {
  const page = await pdf.getPage(721 + chapter)
  const { items } = await page.getTextContent()
  const cells: Cell[] = []
  for (const part of items) {
    if (!('str' in part)) continue
    const y = part.transform[5]
    if (y <= 125 || y >= 750) continue
    const match = /^(?:\d{1,3}\s*)?,?([a-d])$/i.exec(part.str.trim())
    if (match) {
      const index = 'abcd'.indexOf(match[1].toLowerCase())
      cells.push({ x: part.transform[4] + part.width, y, index })
    }
  }
  if (cells.length !== chapters[chapter].starts.length) return undefined
  const height = rowsPerColumn[chapter]
  const result: number[] = []
  cells.sort((a, b) => a.x - b.x)
  for (let offset = 0; offset < cells.length; offset += height) {
    const column = cells.slice(offset, offset + height)
    if (column[column.length - 1].x - column[0].x > 12) return undefined
    if (offset && column[0].x - cells[offset - 1].x < 40) return undefined
    column.sort((a, b) => b.y - a.y)
    if (column.some((cell, i) => i > 0 && column[i - 1].y - cell.y < 6)) return undefined
    for (const cell of column) result.push(cell.index)
  }
  return result
}

function grid(pdf: PDFDocumentProxy, chapter: number) {
  let grids = byDocument.get(pdf)
  if (!grids) {
    grids = new Map()
    byDocument.set(pdf, grids)
  }
  let pending = grids.get(chapter)
  if (!pending) {
    pending = readGrid(pdf, chapter).catch(() => undefined)
    grids.set(chapter, pending)
  }
  return pending
}

// Call only for a verified BOC edition. Set order can change with the selected
// subject. The printed item is one-based, and its original option index is zero-based.
export async function bocItem(pdf: PDFDocumentProxy, set: BookSet, item: number): Promise<BocItem> {
  const chapter = chapters.findIndex((entry) => entry.subject === set.title)
  if (
    pdf.numPages !== 730 ||
    chapter < 0 ||
    set.count !== chapters[chapter].starts.length ||
    !Number.isInteger(item) ||
    item < 1 ||
    item > set.count
  ) {
    return { prompt: [] }
  }
  const view = set.locate(item)
  if (view.unavailable) return { prompt: [] }
  const key = (await grid(pdf, chapter))?.[item - 1]
  const figure = view.questionFigure ? [view.questionFigure] : []
  const full = view.prompt
  // Each row contains only geometry: left edge after the letter, tops of
  // choices A–D and the final bottom. An empty row keeps the entire prompt.
  const row = cuts[chapter][item - 1]
  const [x, ...edges] = row
  if (
    view.continuation?.length ||
    row.length !== 6 ||
    x < full.x ||
    x >= full.x + full.width ||
    edges[0] <= full.y ||
    edges[4] > full.y + full.height ||
    edges.some((edge, i) => i > 0 && edge <= edges[i - 1])
  ) {
    return { prompt: [...figure, full, ...(view.continuation ?? [])], key }
  }
  const width = Math.min(425, full.x + full.width - x)
  const options = edges
    .slice(0, 4)
    .map((y, i) => [{ page: full.page, x, y, width, height: edges[i + 1] - y }])
  return { prompt: [...figure, { ...full, height: edges[0] - full.y }], options, key }
}
