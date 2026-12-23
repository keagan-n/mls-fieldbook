import { byId, cases, lessonMap, forms, amtForm, studyBank, type StudyImage, type Case } from './library'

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
const images = (xs: StudyImage[]) =>
  Array.isArray(xs) &&
  xs.length <= 8 &&
  xs.every((f) => f && /^[0-9a-f]{32}$/.test(f.id) && text(f.label))

// Validate the entire addition first. Original IDs remain resolvable for in-progress sessions.
export function prepareLocalLibrary(raw: string, replacing = false) {
  const pack = JSON.parse(raw) as Pack
  if (
    !pack ||
    pack.version !== 1 ||
    !Array.isArray(pack.items) ||
    !pack.items.length ||
    pack.items.length > 15000 ||
    !pack.figures
  )
    throw Error('Invalid local study material')
  const records = new Map<string, Case>()
  const swaps = new Map<string, string>()
  for (const q of pack.items) {
    const lesson = lessonMap.get(q.lessonId)
    const original = q.slot ? byId.get(q.slot) : undefined
    if (
      !lesson ||
      typeof q.id !== 'string' ||
      !/^LX[0-9a-f]{20}$/.test(q.id) ||
      (byId.has(q.id) && !(replacing && byId.get(q.id)?.local)) ||
      records.has(q.id) ||
      !text(q.stem) ||
      !text(q.explanation) ||
      !Array.isArray(q.options) ||
      q.options.length !== 4 ||
      !q.options.every(text) ||
      new Set(q.options).size !== 4 ||
      (q.images && !images(q.images)) ||
      (q.reviewImages && !images(q.reviewImages)) ||
      q.images?.some((f) => f.label !== 'Case figure') ||
      (q.slot !== undefined &&
        (!original ||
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
      reviewImages: q.reviewImages,
    })
  }
  for (const [id, sections] of Object.entries(pack.figures)) {
    const lesson = lessonMap.get(id)
    if (
      !lesson ||
      !Array.isArray(sections) ||
      sections.length > lesson.sections.length ||
      !sections.every(images)
    )
      throw Error('Invalid local figure')
  }
  return { records, swaps, figures: pack.figures }
}

export function installLocalLibrary(raw: string) {
  const { records, swaps, figures } = prepareLocalLibrary(raw)
  for (const q of records.values()) {
    byId.set(q.id, q)
    cases.push(q)
    if (q.pool === 'study') studyBank.push(q)
  }
  for (const form of [...forms, amtForm]) {
    form.forEach((id, i) => {
      form[i] = swaps.get(id) ?? id
    })
  }
  for (const [id, sections] of Object.entries(figures)) lessonMap.get(id)!.images = sections
}
