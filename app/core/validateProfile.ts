import { validPlan, validTopics } from './plan'
import { knownDrills } from './drills'
import { areas, caseIndex, topicIndex, secondsPerCase, type Case, type CaseRecord } from './library'
import { reasons, type Profile, type Session, type Item } from './profile'

const modes = ['Study', 'Timed', 'Exam']
const isChoice = (n: unknown) => [0, 1, 2, 3].includes(n as number)
type Lookup = (id: string) => Case['pool'] | undefined
function validItem(t: Item, pool: Lookup) {
  return (
    t &&
    pool(t.id) !== undefined &&
    Array.isArray(t.order) &&
    t.order.length === 4 &&
    t.order.every(isChoice) &&
    new Set(t.order).size === 4 &&
    (t.pick === undefined || isChoice(t.pick)) &&
    (t.firstPick === undefined || isChoice(t.firstPick)) &&
    (t.elapsed === undefined || (Number.isFinite(t.elapsed) && t.elapsed >= 0)) &&
    (t.reason === undefined || reasons.includes(t.reason)) &&
    [t.flagged, t.unsure, t.revealed].every((v) => v === undefined || typeof v === 'boolean')
  )
}
function validSession(s: Session, pool: Lookup) {
  if (
    !s ||
    !modes.includes(s.mode) ||
    typeof s.title !== 'string' ||
    !Number.isFinite(s.started) ||
    !['answer', 'feedback', 'check', 'done'].includes(s.phase) ||
    !Array.isArray(s.items) ||
    !s.items.length ||
    !s.items.every((t) => validItem(t, pool)) ||
    (!s.stream && new Set(s.items.map((i) => i.id)).size !== s.items.length) ||
    !Number.isInteger(s.index) ||
    s.index >= s.items.length ||
    s.index < (s.phase === 'check' ? -1 : 0)
  )
    return false
  if (
    s.mode === 'Study'
      ? s.deadline !== undefined || s.phase === 'check'
      : !Number.isFinite(s.deadline) || s.phase === 'feedback'
  )
    return false
  if (s.target !== undefined && s.target !== 'AMT' && s.target !== 'ASCP') return false
  if (
    s.deadline !== undefined &&
    s.deadline !== s.started + 1000 * s.items.length * secondsPerCase(s.target)
  )
    return false
  if (s.stream !== undefined) {
    const v = s.stream
    if (
      !v ||
      s.mode !== 'Study' ||
      !Array.isArray(v.subjects) ||
      !v.subjects.length ||
      !v.subjects.every((a) => areas.includes(a)) ||
      new Set(v.subjects).size !== v.subjects.length ||
      (v.topics !== undefined && !validTopics(v.subjects, v.topics)) ||
      (s.phase !== 'done' && s.index !== s.items.length - 1)
    )
      return false
    if (
      v.lessonId !== undefined &&
      (!topicIndex.has(v.lessonId) ||
        !Number.isSafeInteger(v.lessonStart) ||
        v.lessonStart! < 0 ||
        v.lessonStart! > s.items.length)
    )
      return false
    if (s.items.some((t) => !['study', 'checkpoint'].includes(pool(t.id)!))) return false
  }
  if (s.expired !== undefined && typeof s.expired !== 'boolean') return false
  if (s.mode === 'Study' && s.phase === 'done' && s.items.some((item) => item.pick === undefined))
    return false
  if (s.adjustOrder !== undefined && typeof s.adjustOrder !== 'boolean') return false
  if (![s.entered, s.reviewStarted, s.finished].every((v) => v === undefined || Number.isFinite(v)))
    return false
  if (
    (s.phase === 'answer' || s.phase === 'feedback') &&
    s.items.slice(0, s.index).some((i) => i.pick === undefined)
  )
    return false
  if (s.phase === 'check' && s.items.some((i) => i.pick === undefined)) return false
  if (s.phase === 'feedback' && s.items[s.index].pick === undefined) return false
  return s.phase !== 'done' || Number.isFinite(s.finished)
}
// Replacement previews resolve local IDs only against the proposed library.
export function parseProfile(raw: string, local: ReadonlyMap<string, CaseRecord> = caseIndex): Profile {
  const value: unknown = JSON.parse(raw)
  const pool: Lookup = (id) =>
    (typeof id === 'string' && id.startsWith('LX') ? local : caseIndex).get(id)?.pool
  if (isProfile(value, pool)) return value
  throw Error("This backup doesn't match the installed question bank.")
}

// Check the full shape without exposing an unresolved profile to study or grading.
export function missingLibrary(raw: string) {
  const missing = new Set<string>()
  const pool: Lookup = (id) => {
    const known = caseIndex.get(id)
    if (known) return known.pool
    if (typeof id !== 'string' || !/^LX[0-9a-f]{20}$/.test(id)) return
    missing.add(id)
    // Stream membership is checked again against the real pool before activation.
    return 'study'
  }
  const value: unknown = JSON.parse(raw)
  if (!isProfile(value, pool) || !missing.size) return
  return {
    raw,
    answers: value.log.length,
    missing: missing.size,
    deadline: value.session?.phase !== 'done' ? value.session?.deadline : undefined,
  }
}
export type Recovery = NonNullable<ReturnType<typeof missingLibrary>>

function isProfile(value: unknown, pool: Lookup): value is Profile {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const p = value as Partial<Profile>
  if (
    p?.version === 1 &&
    (p.plan === undefined || validPlan(p.plan)) &&
    (p.alternatePlan === undefined ||
      (!!p.plan &&
        validPlan(p.alternatePlan) &&
        !!p.alternatePlan.target &&
        p.alternatePlan.target !== (p.plan.target ?? 'ASCP'))) &&
    Array.isArray(p.log) &&
    p.log.every(
      (a) =>
        a &&
        pool(a.id) !== undefined &&
        isChoice(a.pick) &&
        Number.isSafeInteger(a.at) &&
        a.at >= 0 &&
        modes.includes(a.mode) &&
        typeof a.unsure === 'boolean',
    ) &&
    (p.drills === undefined ||
      (Array.isArray(p.drills) &&
        p.drills.every(
          (a) =>
            a &&
            knownDrills.has(a.id) &&
            Number.isSafeInteger(a.at) &&
            a.at >= 0 &&
            typeof a.success === 'boolean' &&
            typeof a.unsure === 'boolean',
        ))) &&
    Array.isArray(p.read) &&
    p.read.every((id) => topicIndex.has(id)) &&
    (p.readingList === undefined ||
      (Array.isArray(p.readingList) &&
        new Set(p.readingList).size === p.readingList.length &&
        p.readingList.every((id) => topicIndex.has(id)))) &&
    (p.recallFirst === undefined || typeof p.recallFirst === 'boolean') &&
    (p.reading === undefined ||
      (p.reading &&
        typeof p.reading === 'object' &&
        !Array.isArray(p.reading) &&
        Object.entries(p.reading).every(
          ([id, n]) => topicIndex.has(id) && Number.isFinite(n) && n >= 0 && n <= 1,
        ))) &&
    (p.lastLesson === undefined || topicIndex.has(p.lastLesson)) &&
    p.notes &&
    typeof p.notes === 'object' &&
    !Array.isArray(p.notes) &&
    Object.entries(p.notes).every(
      ([id, n]) =>
        pool(id) !== undefined && typeof n?.rule === 'string' && typeof n?.reason === 'string',
    ) &&
    Array.isArray(p.saved) &&
    p.saved.every((id) => pool(id) !== undefined) &&
    Array.isArray(p.recent) &&
    p.recent.every((s) => validSession(s, pool) && s.phase === 'done') &&
    (p.session === undefined || validSession(p.session, pool))
  )
    return true
  return false
}
