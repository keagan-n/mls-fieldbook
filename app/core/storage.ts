import { validPlan, validTopics } from './plan'
import { drillById } from './drills'
import { areas, byId, lessonMap, secondsPerCase } from './library'
import { emptyProfile, reasons, type Profile, type Session, type Item } from './study'
const key = 'mls-fieldbook.profile.v1'
export const fileName = 'MLS-Fieldbook-progress.json'
const modes = ['Study', 'Timed', 'Exam']
const isChoice = (n: unknown) => [0, 1, 2, 3].includes(n as number)
function validItem(t: Item) {
  return (
    t &&
    byId.has(t.id) &&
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
function validSession(s: Session) {
  if (
    !s ||
    !modes.includes(s.mode) ||
    typeof s.title !== 'string' ||
    !Number.isFinite(s.started) ||
    !['answer', 'feedback', 'check', 'done'].includes(s.phase) ||
    !Array.isArray(s.items) ||
    !s.items.length ||
    !s.items.every(validItem) ||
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
      (!lessonMap.has(v.lessonId) ||
        !Number.isSafeInteger(v.lessonStart) ||
        v.lessonStart! < 0 ||
        v.lessonStart! > s.items.length)
    )
      return false
    if (s.items.some((t) => !['study', 'checkpoint'].includes(byId.get(t.id)!.pool))) return false
  }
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
export function parseProfile(raw: string): Profile {
  const p: Profile = JSON.parse(raw)
  if (
    p?.version === 1 &&
    (p.plan === undefined || validPlan(p.plan)) &&
    Array.isArray(p.log) &&
    p.log.every(
      (a) =>
        a &&
        byId.has(a.id) &&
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
            drillById.has(a.id) &&
            Number.isSafeInteger(a.at) &&
            a.at >= 0 &&
            typeof a.success === 'boolean' &&
            typeof a.unsure === 'boolean',
        ))) &&
    Array.isArray(p.read) &&
    p.read.every((id) => lessonMap.has(id)) &&
    (p.readingList === undefined ||
      (Array.isArray(p.readingList) &&
        new Set(p.readingList).size === p.readingList.length &&
        p.readingList.every((id) => lessonMap.has(id)))) &&
    (p.recallFirst === undefined || typeof p.recallFirst === 'boolean') &&
    (p.reading === undefined ||
      (p.reading &&
        typeof p.reading === 'object' &&
        !Array.isArray(p.reading) &&
        Object.entries(p.reading).every(
          ([id, n]) => lessonMap.has(id) && Number.isFinite(n) && n >= 0 && n <= 1,
        ))) &&
    (p.lastLesson === undefined || lessonMap.has(p.lastLesson)) &&
    p.notes &&
    typeof p.notes === 'object' &&
    !Array.isArray(p.notes) &&
    Object.entries(p.notes).every(
      ([id, n]) => byId.has(id) && typeof n?.rule === 'string' && typeof n?.reason === 'string',
    ) &&
    Array.isArray(p.saved) &&
    p.saved.every((id) => byId.has(id)) &&
    Array.isArray(p.recent) &&
    p.recent.every((s) => validSession(s) && s.phase === 'done') &&
    (p.session === undefined || validSession(p.session))
  )
    return p
  throw Error("This backup doesn't match the installed question bank.")
}
export function loadProfile() {
  try {
    const raw = localStorage.getItem(key)
    return { profile: raw === null ? emptyProfile() : parseProfile(raw), warning: '' }
  } catch {
    return {
      profile: emptyProfile(),
      warning:
        'Previous progress could not be read. Automatic saving is off to protect the original. Back up this session from Progress.',
    }
  }
}
export function persist(profile: Profile) {
  localStorage.setItem(key, JSON.stringify(profile))
}
// Confirm the exact bytes read by the isolated preload match the last
// rendered state and can be imported through Progress after a restart.
export function readyForUpdate(profile: Profile) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw || raw !== JSON.stringify(profile) || new Blob([raw]).size > 6_000_000) return false
    parseProfile(raw)
    return true
  } catch {
    return false
  }
}
export function download(profile: Profile) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(profile)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
