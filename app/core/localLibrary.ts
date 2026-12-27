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
  topicByFingerprint,
  type StudyImage,
  type Case,
} from './library'
import matches from './studyMatches.json'
import notes from './figureReview.json'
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
      pool: 'study',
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
  33: 17,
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
      ? 'Harr, Medical Laboratory Science Review, 4th ed. (601-page PDF)'
      : book === 41
        ? 'Harr, Medical Laboratory Science Review, 4th ed. (301-page PDF)'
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
export async function matchedPractice(
  records: ReadonlyMap<string, Case>,
  swaps: ReadonlyMap<string, string> = new Map(),
) {
  const slots = new Map(Array.from(swaps, ([slot, id]) => [id, slot]))
  const legacy = new Map(
    libraryExams.flatMap((f) => f.entries.map((e) => [e.digest, { ...e, target: f.target }] as const)),
  )
  const accepted: { item: Case; expected: string[]; digest: string }[] = []
  for (const q of records.values()) {
    if (q.pool !== 'study') continue
    const slot = slots.get(q.id)
    const actual = await itemFingerprint(q, slot ?? null)
    const digest = plateVersions.get(actual) ?? actual
    const old = legacy.get(digest)
    if (
      old &&
      (!slot ||
        old.area !== q.area ||
        caseIndex.get(slot)?.pool !== (old.target === 'ASCP' ? 'exam' : 'amt'))
    )
      continue
    const ref: Decision | undefined = old
      ? [old.book, old.page, old.keyPage, ...(old.imageDigests ?? [])]
      : matched.get(digest)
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
  archive?: { lookup: string; digest: string }
}
export const lessonRegions = new Set<string>()

// Preview uses the hashes of the authenticated staged images. Reading the
// active library here would accept missing replacements or reject new plates.
export async function reviewReplacement(
  records: ReadonlyMap<string, Case>,
  swaps: ReadonlyMap<string, string>,
  images: Readonly<Record<string, string>> = {},
) {
  const proposed = await matchedPractice(records, swaps)
  const ids = new Set<string>()
  for (const { item, expected } of proposed) {
    if (!expected.every((hash, i) => images[item.images![i].id] === hash)) return null
    ids.add(item.id)
  }
  if (studyBank.some((q) => q.local && !ids.has(q.id))) return null
  return ids.size
}

// The desktop bridge reserves these IDs for verified volumes. A pack cannot
// choose an active lesson's caption, arrow positions, section or image.
type ReadImage = (id: string) => Promise<Uint8Array | null>
type ImageCache = Map<string, Uint8Array>

// Never use an archive's old topic, nearby caption or pointer as evidence.
// The lookup binds an existing crop ID. Check the actual bytes independently.
async function checkImage(id: string, expected: string, cache: ImageCache, read?: ReadImage) {
  try {
    const cached = cache.get(id)
    const bytes = cached ?? (await read?.(id))
    if (!bytes?.length) return false
    const copy = new Uint8Array(bytes)
    if ((await fingerprint(copy)) !== expected) return false
    if (!cached) cache.set(id, copy)
    return true
  } catch {
    return false
  }
}
async function reviewRegions(figures: Pack['figures'], cache: ImageCache, read?: ReadImage) {
  const stored = new Map<string, string>()
  const ids = new Set(
    Object.values(figures)
      .flat(2)
      .map((i) => i.id),
  )
  for (const id of ids) stored.set(await fingerprint(new TextEncoder().encode(id)), id)
  const found = new Map<string, StudyImage[][]>()
  for (const region of regions as Region[]) {
    const { book, page, x, y, width, height, lessonId, section, label, pointers } = region
    const lesson = lessonMap.get(lessonId) ?? catalog.get(lessonId)
    const supplied = figures[lessonId]?.[section]
    if (!lesson?.sections[section]) continue
    const bytes = new TextEncoder().encode(
      JSON.stringify(['region-v1', book, { page, x, y, width, height }]),
    )
    let id = (await fingerprint(bytes)).slice(0, 32)
    const local = region.archive && stored.get(region.archive.lookup)
    if (local && region.archive && (await checkImage(local, region.archive.digest, cache, read)))
      id = local
    else if (!supplied?.some((i) => i.id === id)) continue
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
      const blocks = pictures.get(template.id)
      if (
        !blocks ||
        !regions
          .filter((r) => r.lessonId === template.id)
          .every((r) => blocks[r.section]?.some((img) => img.label === r.label))
      )
        continue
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
type FigureNote = {
  label: string
  pointers?: [number, number][]
  explanation?: string
  erratum?: string
  revision?: string
}
const reviewNotes = notes as unknown as Record<string, FigureNote>
// The expanded archive restores the original plate wording. Both texts were
// checked against the same printed item and use the same ID, key and bytes.
const plateVersions = new Map(
  Object.entries(reviewNotes).flatMap(([key, note]) =>
    note.revision ? [[note.revision, key] as const] : [],
  ),
)
function withImageFeedback(q: Case, digest: string): Case {
  const note = reviewNotes[digest]
  if (!note || q.images?.length !== 1) return q
  const why: Case['why'] = [...q.why]
  if (note.explanation) why[0] = note.explanation
  const image: StudyImage = { id: q.images[0].id, label: note.label }
  if (note.pointers) image.pointers = note.pointers
  return {
    ...q,
    why,
    teachingNote:
      note.erratum ??
      (note.explanation ? 'Fieldbook explanation based on the cited textbook.' : undefined),
    reviewImages: [image],
  }
}

async function verifiedPrompt(item: Case, hashes: string[], cache: ImageCache, read?: ReadImage) {
  const images = item.images ?? []
  if (images.length !== hashes.length) return false
  for (const [n, image] of images.entries())
    if (!(await checkImage(image.id, hashes[n], cache, read))) return false
  return true
}
// Historical sets are available only for restoring a complete older session.
// A partial set still contributes every verified question to Study.
function restoreForms(live: ReadonlyMap<string, Case>, swaps: ReadonlyMap<string, string>) {
  const pools = new Map(Array.from(swaps, ([slot, id]) => [id, caseIndex.get(slot)?.pool]))
  for (const { title, target, entries } of libraryExams) {
    const ids = entries.map((e) => live.get(e.digest)?.id).filter((id): id is string => !!id)
    if (
      ids.length &&
      ids.length === entries.length &&
      ids.every((id) => pools.get(id) === (target === 'ASCP' ? 'exam' : 'amt'))
    )
      mockExams.push({ title, target, local: true, ids })
  }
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
  const live = new Map<string, Case>()
  const figures = new Map<string, Uint8Array>()
  for (const { item, expected, digest } of await matchedPractice(records, swaps)) {
    if (await verifiedPrompt(item, expected, figures, read))
      live.set(digest, withImageFeedback(item, digest))
  }
  const pictures = await reviewRegions(mapped, figures, read)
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
    for (const image of blocks.flat()) {
      const local = figures.get(image.id)
      if (local) checkedFigures.set(image.id, local)
      else lessonRegions.add(image.id)
    }
  }
  for (const { id, area, level, lessonId, pool, amtArea } of records.values())
    caseIndex.set(id, { id, area, level, lessonId, pool, amtArea, local: true })
  for (const [key, q] of live) {
    const topic = topicByFingerprint.get(key)
    if (topic && topic.area === q.area) q.practiceTopicId = topic.id
    byId.set(q.id, q)
    cases.push(q)
    studyBank.push(q)
    for (const img of q.images ?? []) checkedFigures.set(img.id, figures.get(img.id)!)
  }
  restoreForms(live, swaps)
  return live.size
}
