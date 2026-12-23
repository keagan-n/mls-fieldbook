import chapters from './bocPages.json'
import details from './bocDetails.json'

export type Region = { page: number; x: number; y: number; width: number; height: number }
export type View = {
  prompt: Region
  images?: Region[]
  answerFigure?: Region
  questionFigure?: Region
  unavailable?: boolean
  answer: Region
  continuation?: Region[]
  answerContinuation?: Region[]
}
export type BookSet = {
  title: string
  count: number
  locate: (item: number) => View
  start: number
  mock?: boolean
}

// Locations only. PDF coordinates here are measured from the top left of the page.
function box(page: number, x: number, y: number, width: number, height: number): Region {
  return { page, x, y, width, height }
}

function pageIndex(counts: number[], item: number) {
  let total = 0
  return counts.findIndex((count) => (total += count) >= item)
}

export function bocSets(area: string): BookSet[] {
  const subject = area === 'Lab operations' ? 'Laboratory operations' : area
  const ordered = [...chapters].sort(
    (a, b) => Number(b.subject.startsWith(subject)) - Number(a.subject.startsWith(subject)),
  )
  return ordered.map((chapter) => ({
    title: chapter.subject,
    count: chapter.questions.reduce((a, b) => a + b, 0),
    start: 1,
    locate(item) {
      const firstAnswer = chapter.firstPage + chapter.questions.length
      const page = chapter.firstPage + pageIndex(chapter.questions, item)
      const answer = firstAnswer + pageIndex(chapter.explanations, item)
      const key = chapters.indexOf(chapter) + 1 + '-' + item
      const strip = (n: number, top: number, bottom: number) => box(n, 42, top, 526, bottom - top)
      function block(n: number, counts: number[], column: number) {
        const top = chapter.starts[item - 1][column]
        const lastOnPage = pageIndex(counts, item + 1) !== pageIndex(counts, item)
        const end = lastOnPage ? 690 : chapter.starts[item][column]
        const pieces: Record<number, number[]> = details.continuations
        const part = lastOnPage && pieces[n + 1]
        return { region: strip(n, top, end), rest: part ? [strip(n + 1, part[0], part[1])] : undefined }
      }
      const q = block(page, chapter.questions, 0)
      const a = block(answer, chapter.explanations, 1)
      const shared = (locations: Record<string, number[]>) => {
        const data = locations[key]
        return data && strip(data[0], data[1], data[2])
      }
      return {
        prompt: q.region,
        continuation: q.rest,
        questionFigure: shared(details.questionFigures),
        answer: a.region,
        answerContinuation: a.rest,
        answerFigure: shared(details.answerFigures),
        unavailable: ['1-186', '2-276', '4-59', '4-258', '6-33', '7-139'].includes(key),
      }
    },
  }))
}

// Questions and explanations have independent column boundaries on each Harr spread.
const plateColumns = [
  [
    [250, 339],
    [264, 337],
  ],
  [
    [106, 209, 277, 366],
    [120, 214, 273, 339],
  ],
  [
    [106, 188, 284, 345],
    [119, 179, 294, 367],
  ],
  [
    [106, 181, 270, 338, 406],
    [119, 200, 245, 304, 357],
  ],
  [
    [106, 174, 242, 310, 385],
    [119, 165, 238, 332, 406],
  ],
  [
    [106, 188, 249, 324, 392],
    [119, 186, 273, 339, 406],
  ],
  [
    [106, 174, 242, 317, 385],
    [119, 172, 280, 367, 413],
  ],
  [
    [106, 174, 242, 303, 365],
    [120, 186, 259, 381, 441],
  ],
  [
    [106, 167, 228, 296],
    [120, 214, 259, 339],
  ],
  [
    [106, 167, 277, 359],
    [119, 186, 287, 416],
  ],
  [
    [106, 195, 291, 352],
    [119, 200, 294, 353],
  ],
  [
    [106, 167, 228, 296, 372],
    [119, 200, 252, 325, 392],
  ],
  [
    [106, 181, 256, 324, 392],
    [120, 179, 210, 249, 350],
  ],
  [
    [106, 195, 284],
    [120, 193, 266],
  ],
]

function plateImages(n: number) {
  if (n <= 7) {
    return [
      [
        box(284, 432, 111, 140, 112),
        box(284, 596, 108, 147, 116),
        box(284, 432, 223, 108, 179),
        box(284, 540, 316, 100, 86),
        box(284, 641, 226, 105, 176),
        box(284, 432, 411, 145, 100),
        box(284, 589, 404, 155, 108),
      ][n - 1],
    ]
  }
  if (n <= 13) {
    return [box(285, n % 2 ? 208 : 54, 108 + Math.floor((n - 8) / 2) * 131, 146, 113)]
  }
  // Each later leaf has four rows of two panels. Plate 47 spans two rows.
  const panel = (index: number) => {
    const leaf = Math.floor(index / 8)
    const x = index % 2 ? [595, 210, 595, 210, 595, 210] : [456, 71, 442, 71, 442, 71]
    return box(
      285 + Math.floor((leaf + 1) / 2),
      x[leaf] - 2,
      108 + Math.floor((index % 8) / 2) * 105,
      130,
      104,
    )
  }
  if (n === 47) return [panel(33), panel(34)]
  return [panel(n < 47 ? n - 14 : n - 13)]
}

// The row ends just after choice D. The printed topic underneath can disclose the answer.
const promptEnds = [
  325, 407, 202, 262, 352, 441, 174, 269, 338, 399, 166, 256, 323, 391, 460, 160, 228, 296, 371, 446,
  174, 242, 309, 378, 446, 160, 228, 302, 370, 439, 167, 235, 296, 357, 446, 159, 221, 289, 392, 159,
  270, 352, 412, 188, 283, 345, 427, 160, 221, 289, 357, 432, 167, 241, 309, 378, 452, 187, 276, 351,
]
function plate(item: number): View {
  const counts = plateColumns.map(([q]) => q.length)
  const leaf = pageIndex(counts, item)
  const row = item - counts.slice(0, leaf).reduce((a, b) => a + b, 0) - 1
  const page = 277 + Math.floor((leaf + 1) / 2)
  const origin = leaf % 2 ? 0 : 385
  function column(c: number) {
    const starts = plateColumns[leaf][c]
    const end = starts[row + 1] ?? (leaf === 13 ? 369 : 514)
    const y = starts[row] + 2
    return c
      ? box(page, origin + 208, y, 150, end - starts[row])
      : box(page, origin + 52, y, 149, promptEnds[item - 1] - y)
  }
  return { prompt: column(0), images: plateImages(item), answer: column(1), unavailable: item === 58 }
}

const mockCounts = [4, 13, 12, 11, 12, 11, 11, 11, 8, 7]
function mockPage(item: number): View {
  const leaf = pageIndex(mockCounts, item)
  return {
    prompt: box(288 + Math.floor((leaf + 1) / 2), leaf % 2 ? 34 : 420, 70, 340, 490),
    answer: box(294, 420, 70, 340, 490),
  }
}

export function harrSets(area: string): BookSet[] {
  const firstPlate: Record<string, number> = {
    Chemistry: 2,
    Hematology: 30,
    Urinalysis: 23,
    Microbiology: 9,
  }
  return [
    { title: 'Color plates', start: firstPlate[area] ?? 1, count: 60, locate: plate },
    { title: 'Self-assessment', start: 1, count: 100, locate: mockPage, mock: true },
  ]
}
