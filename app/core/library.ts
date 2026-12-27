import raw from '../generated.json?raw'
import topicLinks from './studyTopics.json'

export type Reference = string
export type StudyImage = { id: string; label: string; pointers?: [number, number][] }
export type Case = {
  // Derived on admission. Never read from a bank, profile or question text.
  practiceTopicId?: string
  teachingNote?: string
  local?: boolean
  images?: StudyImage[]
  reviewImages?: StudyImage[]
  id: string
  area: string
  lessonId: string
  topic: string
  stem: string
  amtArea?: string
  options: [string, string, string, string]
  why: [string, string, string, string]
  sources: Reference[]
  pool: 'exam' | 'study' | 'checkpoint' | 'amt'
  level: 'Foundation' | 'Application' | 'Challenge'
  table?: string[][]
}
type Exercise = { prompt: string; solution: string }
export type Lesson = {
  readingOnly?: boolean
  images?: StudyImage[][]
  id: string
  area: string
  title: string
  objective: string
  buildsOn?: string
  cases: string[]
  sections: { title: string; body: string; table?: string[][] }[]
  sources: Reference[]
  example: Exercise
  walkthrough: { prompt: string; steps: string[] }
  recall?: Exercise
  checks?: Exercise[]
}
export type Credential = 'ASCP' | 'AMT'
export type Topic = Pick<Lesson, 'id' | 'area' | 'title'>
export type CaseRecord = Pick<Case, 'id' | 'pool' | 'level' | 'lessonId' | 'amtArea' | 'local' | 'area'>
// These are reviewed teaching notes and references, without the original items.
// Only a matching local bank can populate a practice chapter's case IDs.
export type LibraryLesson = Omit<Lesson, 'images' | 'cases'> & { group: string; requires: string[] }
export type MockExam = {
  target: Credential
  title: string
  ids: string[]
  local: boolean
}
export type ExamReference = {
  digest: string
  area: string
  book: number
  page: number
  keyPage: number
  imageDigests?: string[]
}
type Library = {
  mockCases: Case[]
  libraryExams: { target: Credential; title: string; entries: ExamReference[] }[]
  libraryLessons: LibraryLesson[]
  history: {
    topics: (Topic & { sectionCount: number })[]
    cases: Omit<CaseRecord, 'area'>[]
    drills: { id: string; lessonId: string }[]
    forms: string[][]
    amtForm: string[]
  }
  areas: string[]
  cases: Case[]
  lessons: Lesson[]
  forms: string[][]
  guide: Reference[]
  amtGuide: Reference[]
  amtForm: string[]
  amtAreas: { area: string; count: number; name: string }[]
}
export const {
  history: previous,
  libraryLessons = [],
  mockCases = [],
  libraryExams = [],
  areas,
  cases,
  lessons,
  forms,
  guide,
  amtGuide,
  amtForm,
  amtAreas,
} = JSON.parse(raw) as Library
export const secondsPerCase = (exam: Credential = 'ASCP') => (exam === 'AMT' ? 60 : 90)
// Keep the old form IDs only to resume existing sessions and read past results.
// The user-facing bank contains each question once, including these items.
for (const q of mockCases) {
  cases.push({ ...q, pool: 'study' })
  lessons.find((l) => l.id === q.lessonId)?.cases.push(q.id)
}
export const mockExams: MockExam[] = [
  ...forms.map((ids) => ({ target: 'ASCP' as const, title: 'ASCP · Foundations', ids, local: false })),
  ...(amtForm.length
    ? [{ target: 'AMT' as const, title: 'AMT · Foundations', ids: amtForm, local: false }]
    : []),
]
export const byId = new Map(cases.map((q) => [q.id, q]))
export const reserved = (id: string) => {
  const pool = caseIndex.get(id)?.pool
  return pool === 'exam' || pool === 'amt'
}
export const lessonMap = new Map(lessons.map((l) => [l.id, l]))
export const studyBank = cases.filter((c) => c.pool === 'study')
// Titles and slot metadata are sufficient to read a v1 backup. The history index
// is never a source of stems, answers, lesson text, figures or study actions.
export const topicIndex = new Map<string, Topic>(previous.topics.map((t) => [t.id, t]))
for (const { id, title, area } of libraryLessons) topicIndex.set(id, { id, title, area })
for (const { id, title, area } of lessons) topicIndex.set(id, { id, title, area })
// Known topics keep v1 selections readable even when a volume is missing.
// Membership is installed only after the item and its image bytes passed review.
const readingIds = new Set(topicIndex.keys())
export const topicByFingerprint = new Map<string, Topic>()
for (const { id, area, title, requires } of topicLinks) {
  const t = { id, area, title }
  topicIndex.set(id, t)
  for (const key of requires) topicByFingerprint.set(key, t)
}
export const knownReading = (id: string) => readingIds.has(id)
export const caseIndex = new Map<string, CaseRecord>(
  previous.cases.map((q) => [q.id, { ...q, area: topicIndex.get(q.lessonId)!.area }]),
)
for (const { id, area, lessonId, pool, level, amtArea } of byId.values())
  caseIndex.set(id, { id, area, lessonId, pool, level, amtArea })
export const practiceGroup = (q: Case) => q.lessonId
export const practiceLesson = (id: string) => {
  const lesson = lessonMap.get(id)
  return !!lesson && !lesson.readingOnly
}
export const isStudyTopic = (id: string) =>
  practiceLesson(id) || studyBank.some((q) => !!q.practiceTopicId && q.practiceTopicId === id)
type Membership = Pick<Case, 'lessonId' | 'practiceTopicId'>
export function topicMatches(q: Membership, ids: readonly string[]) {
  return (
    !ids.length || ids.includes(q.lessonId) || (!!q.practiceTopicId && ids.includes(q.practiceTopicId))
  )
}
export function primaryTopic(q: Membership, target: Credential = 'ASCP') {
  return (target === 'ASCP' && q.practiceTopicId) || q.lessonId
}
export function studyTopics(subjects: string[], target: Credential = 'ASCP'): Topic[] {
  const selected = new Set(subjects)
  const choices: Topic[] = lessons.filter((l) => !l.readingOnly && selected.has(l.area))
  if (target === 'ASCP') {
    const live = new Set(studyBank.map((q) => q.practiceTopicId))
    for (const { id, area } of topicLinks)
      if (selected.has(area) && live.has(id)) choices.push(topicIndex.get(id)!)
  }
  return choices
}
// Retain book-and-subject access in Custom practice and Progress.
export function practiceTopics(target: Credential = 'ASCP') {
  const topics = new Map(studyTopics(areas, target).map((l) => [l.id, l]))
  for (const q of studyBank) {
    const key = practiceGroup(q)
    if (q.local && !topics.has(key)) topics.set(key, { id: key, title: q.topic, area: q.area })
  }
  return topics
}
export const practiceAreas = () => areas.filter((a) => studyBank.some((q) => q.area === a))
export function openable(session: {
  items: { id: string }[]
  mode: string
  target?: Credential
  stream?: { lessonId?: string; subjects: string[]; topics?: string[] }
}) {
  if (!session.items.length || !session.items.every((i) => byId.has(i.id))) return false
  if (session.mode === 'Exam') {
    const ids = new Set(session.items.map((i) => i.id))
    return (
      !session.stream &&
      ids.size === session.items.length &&
      mockExams.some(
        (f) =>
          f.target === (session.target ?? 'ASCP') &&
          f.ids.length === ids.size &&
          f.ids.every((id) => ids.has(id)),
      )
    )
  }
  if (session.items.some((i) => reserved(i.id))) return false
  const stream = session.stream
  if (!stream) return true
  if (stream.lessonId && !practiceLesson(stream.lessonId)) return false
  if (stream.topics?.some((id) => !isStudyTopic(id))) return false
  return studyBank.some((q) => stream.subjects.includes(q.area) && topicMatches(q, stream.topics ?? []))
}
export const checkpoints = cases.filter((c) => c.pool === 'checkpoint')
// Startup switches the active bank before the shell reads progress. Keep the
// metadata indexes intact so an earlier backup can still be validated exactly.
export function clearIncludedQuestions() {
  byId.clear()
  cases.length = 0
  studyBank.length = 0
  checkpoints.length = 0
  mockExams.length = 0
  mockCases.length = 0
  forms.length = 0
  amtForm.length = 0
  // Fresh lesson objects also invalidate search entries containing old prompts.
  for (const [index, lesson] of lessons.entries()) {
    const reading = { ...lesson, cases: [], readingOnly: true, recall: undefined }
    lessons[index] = reading
    lessonMap.set(reading.id, reading)
  }
}

export function progressCoverage(history: ReadonlyMap<string, unknown>) {
  // Exam marks have their own results and never increase the practice denominator.
  const counts = () => ({ total: 0, attempted: 0, earlier: 0 })
  const overall = counts()
  const subjects = new Map(areas.map((area) => [area, counts()]))
  for (const { id, area, pool } of caseIndex.values()) {
    if (reserved(id)) continue
    const current = byId.has(id) && (pool === 'study' || pool === 'checkpoint')
    const tried = history.has(id)
    for (const tally of [overall, subjects.get(area)!]) {
      if (current) {
        tally.total++
        if (tried) tally.attempted++
      } else if (tried) tally.earlier++
    }
  }
  return { overall, subjects }
}
export function getCase(id: string): Case {
  const result = byId.get(id)
  if (!result) throw Error('Unknown case ' + id)
  return result
}
export const lessonsIn = (area: string) => lessons.filter((l) => l.area === area)
export const officialName = (area: string) =>
  area === 'Urinalysis'
    ? 'Urinalysis & body fluids'
    : area === 'Chemistry'
      ? 'Clinical chemistry'
      : area === 'Lab operations'
        ? 'Laboratory operations'
        : area
const greek: Record<string, string> = {
  α: 'alpha',
  β: 'beta',
  γ: 'gamma',
  δ: 'delta',
  ε: 'epsilon',
  κ: 'kappa',
  λ: 'lambda',
  μ: 'micro',
  σ: 'sigma',
  ω: 'omega',
}
export const normalize = (s: string) =>
  s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[αβγδεκλμσω]/g, (c) => ' ' + greek[c] + ' ')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
export function matches(text: string, term: string) {
  const needle = normalize(term)
  if (!needle) return true
  const haystack = normalize(text)
  return needle.split(' ').every((word) => haystack.includes(word))
}
export function caseCount(n: number) {
  return n + ' ' + (n === 1 ? 'case' : 'cases')
}
