import regions from '../../desktop/studyLinks.json'
import {
  clearIncludedQuestions,
  lessonMap,
  lessons,
  libraryLessons,
  libraryExams,
  mockExams,
  type Lesson,
  byId,
  cases,
  caseIndex,
  previous,
  studyBank,
  type StudyImage,
  type Case,
} from './library'
import matches from './studyMatches.json'
import { refreshRecall } from './drills'

const catalog = new Map(libraryLessons.map((l) => [l.id, l]))

const historicalTopics = new Map(previous.topics.map((t) => [t.id, t]))

type LocalItem = {
  id: string
  slot?: string
  lessonId: string
  stem: string
  options: Case['options']
  explanation: string
  images?: StudyImage[]
  reviewImages?: StudyImage[]
}
type Pack = { version: 1; items: LocalItem[]; figures: Record<string, StudyImage[][]> }
const text = (s: unknown) => typeof s === 'string' && !!s.trim() && s.length < 10000
const validPointers = (points: NonNullable<StudyImage['pointers']>) =>
  Array.isArray(points) &&
  points.length > 0 &&
  points.length <= 8 &&
  points.every(
    (p) => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isFinite(n) && n >= 0 && n <= 1),
  )
const images = (xs: StudyImage[], lesson = false) =>
  Array.isArray(xs) &&
  xs.length <= 8 &&
  xs.every(
    (f) =>
      f &&
      /^[0-9a-f]{32}$/.test(f.id) &&
      text(f.label) &&
      (f.pointers === undefined || (lesson && validPointers(f.pointers))),
  )

// Previewing a bank never switches question sources or edits a saved session.
export function prepareLocalLibrary(raw: string, replacing = false) {
  const pack = JSON.parse(raw) as Pack
  if (
    !pack ||
    pack.version !== 1 ||
    !Array.isArray(pack.items) ||
    !pack.items.length ||
    pack.items.length > 15000 ||
    !pack.figures ||
    typeof pack.figures !== 'object' ||
    Array.isArray(pack.figures)
  )
    throw Error('Invalid local study material')
  const records = new Map<string, Case>()
  const swaps = new Map<string, string>()
  for (const q of pack.items) {
    const lesson = historicalTopics.get(q.lessonId)
    const original = q.slot ? caseIndex.get(q.slot) : undefined
    if (
      !lesson ||
      typeof q.id !== 'string' ||
      !/^LX[0-9a-f]{20}$/.test(q.id) ||
      (caseIndex.has(q.id) && !(replacing && caseIndex.get(q.id)?.local)) ||
      records.has(q.id) ||
      !text(q.stem) ||
      !text(q.explanation) ||
      !Array.isArray(q.options) ||
      q.options.length !== 4 ||
      !q.options.every(text) ||
      new Set(q.options).size !== 4 ||
      (q.images !== undefined &&
        (!images(q.images) || q.images.some((i) => Object.keys(i).length !== 2))) ||
      (q.reviewImages !== undefined && !images(q.reviewImages)) ||
      q.images?.some((f) => f.label !== 'Case figure') ||
      (q.slot !== undefined &&
        (!original ||
          !previous.cases.some((old) => old.id === q.slot) ||
          original.local ||
          !['exam', 'amt'].includes(original.pool) ||
          original.area !== lesson.area ||
          swaps.has(q.slot)))
    )
      throw Error('Invalid local item')
    if (q.slot) swaps.set(q.slot, q.id)
    records.set(q.id, {
      id: q.id,
      local: true,
      area: lesson.area,
      lessonId: lesson.id,
      topic: lesson.title,
      pool: original?.pool ?? 'study',
      level: original?.level ?? 'Application',
      amtArea: original?.amtArea,
      stem: q.stem,
      options: q.options,
      why: [q.explanation, '', '', ''],
      sources: [],
      images: q.images,
    })
  }
  for (const [id, sections] of Object.entries(pack.figures)) {
    const count =
      historicalTopics.get(id)?.sectionCount ??
      lessonMap.get(id)?.sections.length ??
      catalog.get(id)?.sections.length
    if (
      !count ||
      !Array.isArray(sections) ||
      sections.length > count ||
      !sections.every((block) => images(block, true))
    )
      throw Error('Invalid local figure')
  }
  return { records, swaps, figures: pack.figures }
}

// No local text, item IDs, answers or media are distributed with this index.
// The digest covers every presented field, including the original answer order.
// It proves equality to the reviewed transcription, not clinical currency.
type Decision = [book: number, page: number, keyPage: number, ...imageDigests: string[]]
const matched = new Map(Object.entries(matches) as [string, Decision][])
const chapters: Record<number, number> = {
  19: 1,
  22: 2,
  37: 3,
  21: 4,
  36: 5,
  31: 11,
  35: 13,
  34: 14,
  27: 15,
  28: 16,
}
export async function fingerprint(bytes: Uint8Array<ArrayBuffer>) {
  const result = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(result), (x) => x.toString(16).padStart(2, '0')).join('')
}
function citation(book: number) {
  return book === 1
    ? 'BOC Study Guide, 7th ed.'
    : book === 16
      ? 'Harr, Medical Laboratory Science Review, 4th ed.'
      : chapters[book]
        ? 'Success! in Clinical Laboratory Science, 4th ed., ch. ' + chapters[book]
        : ''
}
async function itemFingerprint(q: Case, slot: string | null) {
  const fields = [
    q.id,
    q.lessonId,
    slot,
    q.stem,
    q.options,
    q.why[0],
    (q.images ?? []).map((i) => [i.id, i.label]),
  ]
  return fingerprint(new TextEncoder().encode(JSON.stringify(fields)))
}
export async function matchedPractice(records: ReadonlyMap<string, Case>) {
  const accepted: { item: Case; expected: string[]; digest: string }[] = []
  for (const q of records.values()) {
    if (q.pool !== 'study') continue
    const digest = await itemFingerprint(q, null)
    const ref = matched.get(digest)
    if (!ref) continue
    const [book, page, key, ...expected] = ref
    if (expected.length !== (q.images?.length ?? 0)) continue
    const name = citation(book)
    if (!name) continue
    const sources = [name + ' · Question on PDF p. ' + page + ' · Key on PDF p. ' + key]
    // Old lesson assignments are retained for history. A topic inferred from a
    // keyword is not sufficient evidence for a reading link or teaching figure.
    accepted.push({
      item: { ...q, lessonId: 'local-' + name + ' · ' + q.area, topic: name + ' · ' + q.area, sources },
      expected,
      digest,
    })
  }
  return accepted
}

type Region = {
  book: string
  page: number
  x: number
  y: number
  width: number
  height: number
  section: number
  lessonId: string
  label: string
  pointers?: number[][]
}
export const lessonRegions = new Set<string>()

// The desktop bridge reserves these IDs for verified volumes. A pack cannot
// choose an active lesson's caption, arrow positions, section or image.
async function reviewRegions(figures: Pack['figures']) {
  const found = new Map<string, StudyImage[][]>()
  for (const region of regions as Region[]) {
    const { book, page, x, y, width, height, lessonId, section, label, pointers } = region
    const lesson = lessonMap.get(lessonId) ?? catalog.get(lessonId)
    const supplied = figures[lessonId]?.[section]
    if (!lesson?.sections[section] || !supplied?.length) continue
    const bytes = new TextEncoder().encode(
      JSON.stringify(['region-v1', book, { page, x, y, width, height }]),
    )
    const id = (await fingerprint(bytes)).slice(0, 32)
    if (!supplied.some((i) => i.id === id) || lessonRegions.has(id)) continue
    const image: StudyImage = { id, label }
    if (pointers) {
      const points = pointers as StudyImage['pointers']
      if (!points || !validPointers(points)) continue
      image.pointers = points
    }
    const blocks: StudyImage[][] = found.get(lessonId) ?? lesson.sections.map(() => [])
    blocks[section].push(image)
    found.set(lessonId, blocks)
  }
  return found
}

// The selected library belongs to this installation. Only its verified records
// can satisfy a lesson's reading and practice requirements in this app version.
// Never restore a lesson object, a previous assignment or a past key from disk.
function resolveLessons(live: ReadonlyMap<string, Case>, pictures: ReadonlyMap<string, StudyImage[][]>) {
  const chapters: Lesson[] = []
  for (const template of libraryLessons) {
    const { requires, ...content } = template
    if (template.readingOnly) {
      // The desktop only supplies this reference for the exact local edition.
      if (!pictures.has(template.id)) continue
    } else if (requires.length < 3 || !requires.every((key) => live.get(key)?.area === template.area))
      continue
    const practice = requires.map((key) => live.get(key)!)
    const lesson = { ...content, cases: practice.map((q) => q.id) }
    for (const q of practice) {
      q.lessonId = lesson.id
      q.topic = lesson.title
    }
    chapters.push(lesson)
  }
  return chapters
}
// The private archive supplies only the original text. This app version owns
// the reviewed form, its subject order and its page references. A missing
// item disables only its form and never causes a practice substitution.
export async function resolveMocks(
  records: ReadonlyMap<string, Case>,
  swaps: ReadonlyMap<string, string>,
) {
  const matched = new Map<string, Case>()
  for (const [slot, id] of swaps) {
    const q = records.get(id)
    if (!q || q.images?.length) continue
    matched.set(await itemFingerprint(q, slot), q)
  }
  const resolved = []
  for (const { target, title, entries } of libraryExams) {
    const members: Case[] = []
    for (const { digest, area, book, page, keyPage } of entries) {
      const q = matched.get(digest)
      const name = citation(book)
      if (!q || !name || q.area !== area || q.pool !== (target === 'ASCP' ? 'exam' : 'amt')) break
      members.push({
        ...q,
        topic: area + ' · ' + name,
        sources: [name + ' · Question on PDF p. ' + page + ' · Key on PDF p. ' + keyPage],
      })
    }
    if (members.length && members.length === entries.length) resolved.push({ target, title, members })
  }
  return resolved
}
// An unavailable selected library cannot silently become the public bank.
export function withholdQuestions() {
  clearIncludedQuestions()
  refreshRecall()
}
export const checkedFigures = new Map<string, Uint8Array>()
export async function installLocalLibrary(
  raw: string,
  read?: (id: string) => Promise<Uint8Array | null>,
) {
  const { records, figures: mapped, swaps } = prepareLocalLibrary(raw)
  const mocks = await resolveMocks(records, swaps)
  const live = new Map<string, Case>()
  const figures = new Map<string, Uint8Array>()
  for (const { item, expected, digest } of await matchedPractice(records)) {
    try {
      const checked = await Promise.all(
        (item.images ?? []).map(async (i, n) => {
          const result = await read?.(i.id)
          if (!result?.length) return false
          const bytes = new Uint8Array(result)
          if ((await fingerprint(bytes)) !== expected[n]) return false
          figures.set(i.id, bytes)
          return true
        }),
      )
      if (checked.every(Boolean)) live.set(digest, item)
    } catch {
      /* A missing prompt must never leave an answerable question. */
    }
  }
  const pictures = await reviewRegions(mapped)
  const chapters = resolveLessons(live, pictures)
  // Commit only after checking the bank. An incomplete pool stays incomplete.
  clearIncludedQuestions()
  for (const chapter of chapters) {
    lessons.push(chapter)
    lessonMap.set(chapter.id, chapter)
  }
  refreshRecall()
  for (const [id, blocks] of pictures) {
    const lesson = lessonMap.get(id)
    if (!lesson) continue
    lesson.images = blocks
    for (const image of blocks.flat()) lessonRegions.add(image.id)
  }
  for (const { id, area, level, lessonId, pool, amtArea } of records.values())
    caseIndex.set(id, { id, area, level, lessonId, pool, amtArea, local: true })
  for (const q of live.values()) {
    byId.set(q.id, q)
    cases.push(q)
    studyBank.push(q)
    for (const img of q.images ?? []) checkedFigures.set(img.id, figures.get(img.id)!)
  }
  for (const { target, title, members } of mocks) {
    for (const q of members) byId.set(q.id, q)
    mockExams.push({ target, title, local: true, ids: members.map((q) => q.id) })
  }
  return live.size
}
