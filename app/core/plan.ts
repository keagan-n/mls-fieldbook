import { areas, lessonMap, studyBank, checkpoints, type Case, type Credential } from './library'
import { DAY, sample, shuffle, type HistoryMap } from './study'

export const priorities = ['Chemistry', 'Hematology', 'Blood banking']
export type Plan = {
  examDate: string
  size: number
  subjects: string[]
  topics: string[]
  target?: Credential
}
export function defaultPlan(): Plan {
  return { examDate: '', size: 12, subjects: priorities.slice(), topics: [], target: 'ASCP' }
}
function utc(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
export function daysLeft(date: string, now: number) {
  if (!date) return undefined
  const d = new Date(now)
  return (utc(date) - Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / DAY
}
export function calendarText(date: string, now: number) {
  const n = daysLeft(date, now)
  if (n === undefined) return 'Set exam date'
  if (n < 0) return 'Update exam date'
  if (n === 0) return 'Exam day'
  return n === 1 ? '1 day to go' : n + ' days to go'
}
export function validPlan(p: Plan) {
  return (
    p &&
    typeof p.examDate === 'string' &&
    (p.examDate === '' ||
      (/^\d{4}-\d\d-\d\d$/.test(p.examDate) &&
        Number.isFinite(utc(p.examDate)) &&
        new Date(utc(p.examDate)).toISOString().slice(0, 10) === p.examDate)) &&
    (p.target === undefined || p.target === 'ASCP' || p.target === 'AMT') &&
    Number.isSafeInteger(p.size) &&
    p.size >= 1 &&
    p.size <= 100 &&
    Array.isArray(p.subjects) &&
    p.subjects.length > 0 &&
    new Set(p.subjects).size === p.subjects.length &&
    p.subjects.every((a) => areas.includes(a)) &&
    Array.isArray(p.topics) &&
    new Set(p.topics).size === p.topics.length &&
    p.topics.every((t) => p.subjects.includes(lessonMap.get(t)?.area || ''))
  )
}
export function inPlan(q: Pick<Case, 'area' | 'lessonId'>, plan: Plan) {
  if (!plan.subjects.includes(q.area)) return false
  const specific = plan.topics.filter((id) => lessonMap.get(id)?.area === q.area)
  return !specific.length || specific.includes(q.lessonId)
}
export function focusSet(plan: Plan, history: HistoryMap, now: number) {
  const selected = studyBank.filter((q) => inPlan(q, plan))
  const ready = selected.filter((q) => !history.has(q.id) || history.get(q.id)!.due <= now)
  const unseen = selected.filter((q) => !history.has(q.id))
  const due = ready.filter((q) => history.has(q.id))
  const size = Math.min(selected.length, plan.size)
  return { selected, ready, due, unseen, size }
}
export function focusSession(plan: Plan, history: HistoryMap, now: number) {
  const { selected, size } = focusSet(plan, history, now)
  // Give each chosen subject a turn. Spread that subject's choices across
  // different lessons, with due cases before unseen cases and early repeats.
  const buckets = plan.subjects.map((a) =>
    sample(
      selected.filter((c) => c.area === a),
      size,
      history,
      now,
    ),
  )
  const result: Case[] = []
  while (result.length < size) {
    const choices = shuffle(buckets.filter((b) => b.length))
    if (!choices.length) break
    const priority = (b: Case[]) => history.get(b[0].id)?.due ?? now + 0.5
    const available = choices.filter((b) => priority(b) < now + 1)
    for (const bucket of (available.length ? available : choices).sort(
      (a, b) => priority(a) - priority(b),
    )) {
      result.push(bucket.shift()!)
      if (result.length === size) break
    }
  }
  return result
}
// A delayed check uses only cases never answered or shown in regular practice.
// It becomes available a day after an initial study answer within its topic.
export function freshCases(plan: Plan, history: HistoryMap, now: number) {
  const eligible = new Set(
    studyBank.filter((c) => (history.get(c.id)?.first.at ?? now) + DAY <= now).map((c) => c.lessonId),
  )
  // Space checks on a topic so one session cannot exhaust all its variants.
  for (const c of checkpoints) {
    const s = history.get(c.id)
    if (s && s.last.at + DAY > now) eligible.delete(c.lessonId)
  }
  return checkpoints.filter((c) => inPlan(c, plan) && eligible.has(c.lessonId) && !history.has(c.id))
}
export function checkpointSet(fresh: Case[], size: number) {
  const byTopic = new Map(shuffle(fresh).map((q) => [q.lessonId, q]))
  return shuffle([...byTopic.values()]).slice(0, size)
}
