import raw from '../generated.json?raw'

export type Reference = [title: string, url: string]
export type StudyImage = { id: string; label: string }
export type Case = {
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
  recall: Exercise
}
export type Credential = 'ASCP' | 'AMT'
type Library = {
  areas: string[]
  cases: Case[]
  lessons: Lesson[]
  forms: string[][]
  guide: Reference[]
  amtGuide: Reference[]
  amtForm: string[]
  amtAreas: { area: string; count: number; name: string }[]
}
export const { areas, cases, lessons, forms, guide, amtGuide, amtForm, amtAreas } = JSON.parse(
  raw,
) as Library
export function areaWeight(subject: string, exam: Credential = 'ASCP') {
  return exam === 'AMT'
    ? amtAreas.filter((a) => a.area === subject).reduce((sum, a) => sum + a.count, 0) + ' of 210'
    : weighting(subject) + ' of exam'
}
export const secondsPerCase = (exam: Credential = 'ASCP') => (exam === 'AMT' ? 60 : 90)
export const byId = new Map(cases.map((q) => [q.id, q]))
export const lessonMap = new Map(lessons.map((l) => [l.id, l]))
export const studyBank = cases.filter((c) => c.pool === 'study')
export const checkpoints = cases.filter((c) => c.pool === 'checkpoint')
// Replaced exam cases remain in the catalog so saved attempts and sessions still resolve.
export function progressCoverage(history: ReadonlyMap<string, unknown>) {
  const examIds = new Set([...forms.flat(), ...amtForm])
  const counts = () => ({ total: 0, attempted: 0, earlier: 0 })
  const overall = counts()
  const subjects = new Map(areas.map((area) => [area, counts()]))
  for (const { id, area, pool } of cases) {
    const current = pool === 'study' || pool === 'checkpoint' || examIds.has(id)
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
export const weighting = (area: string) => (areas.indexOf(area) < 4 ? '17–22%' : '5–10%')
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
