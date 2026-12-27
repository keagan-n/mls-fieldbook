import type { Plan, Profile } from './profile'
import {
  areas,
  isStudyTopic,
  knownReading,
  topicMatches,
  topicIndex,
  studyBank,
  checkpoints,
  type Case,
  type Credential,
} from './library'
import { DAY, sample, shuffle, type HistoryMap } from './schedule'

export const priorities = ['Chemistry', 'Hematology', 'Blood banking']
export function defaultPlan(): Plan {
  const subjects = priorities.slice()
  if (studyBank.some((q) => q.local && q.area === 'Microbiology')) subjects.push('Microbiology')
  return { examDate: '', size: 12, subjects, topics: [], target: 'ASCP' }
}
// Relative practice priorities from page 1 of each supplied outline. ASCP
// uses range midpoints. AMT groups related work areas under the existing
// subject IDs. Weights never add a subject the learner has deselected.
export const blueprints: Record<
  Credential,
  { area: string; title: string; share: string; weight: number }[]
> = {
  ASCP: [
    'Blood banking',
    'Chemistry',
    'Hematology',
    'Microbiology',
    'Urinalysis',
    'Immunology',
    'Lab operations',
  ].map((area, index) => ({
    area,
    title: area,
    share: index < 4 ? '17–22%' : '5–10%',
    weight: index < 4 ? 19.5 : 7.5,
  })),
  AMT: [
    { area: 'Lab operations', title: 'General laboratory', share: '14.3%', weight: 30 },
    { area: 'Chemistry', title: 'Chemistry', share: '21.4%', weight: 45 },
    { area: 'Hematology', title: 'Hematology', share: '15.2%', weight: 32 },
    { area: 'Hematology', title: 'Coagulation and hemostasis', share: '7.1%', weight: 15 },
    { area: 'Immunology', title: 'Immunology and serology', share: '3.8%', weight: 8 },
    { area: 'Blood banking', title: 'Immunohematology', share: '10.5%', weight: 22 },
    {
      area: 'Blood banking',
      title: 'Blood banking and transfusion services',
      share: '8.1%',
      weight: 17,
    },
    { area: 'Microbiology', title: 'Microbiology', share: '14.8%', weight: 31 },
    { area: 'Urinalysis', title: 'Urinalysis and body fluids', share: '4.8%', weight: 10 },
  ],
}
export function priorityWeight(target: Credential = 'ASCP', area: string) {
  return blueprints[target].reduce((sum, row) => sum + (row.area === area ? row.weight : 0), 0) || 1
}
export function planFor(p: Profile, target: Credential): Plan {
  const current = p.plan ?? defaultPlan()
  if ((current.target ?? 'ASCP') === target) return { ...current, target }
  if (p.alternatePlan?.target === target) return p.alternatePlan
  const offered = areas.filter((area) => studyBank.some((q) => q.area === area))
  const defaults =
    target === 'AMT'
      ? ['Chemistry', 'Hematology', 'Blood banking', 'Lab operations', 'Microbiology']
      : [...priorities, 'Microbiology']
  const selected = defaults.filter((a) => offered.includes(a))
  return { ...defaultPlan(), target, subjects: selected.length ? selected : priorities.slice() }
}
export function savePlan(p: Profile, plan: Plan): Profile {
  const prior = p.plan ?? defaultPlan()
  if ((prior.target ?? 'ASCP') === (plan.target ?? 'ASCP')) return { ...p, plan }
  return { ...p, plan, alternatePlan: { ...prior, target: prior.target ?? 'ASCP' } }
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
export function validTopics(subjects: string[], topics: string[]) {
  return (
    Array.isArray(topics) &&
    new Set(topics).size === topics.length &&
    topics.every((t) => subjects.includes(topicIndex.get(t)?.area ?? ''))
  )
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
    validTopics(p.subjects, p.topics) &&
    (p.target !== 'AMT' || p.topics.every(knownReading))
  )
}
// A topic list is an explicit selection within the remembered sections.
// Clearing it restores the broader mix without asking for sections again.
export function inPlan(
  q: Pick<Case, 'area' | 'lessonId' | 'practiceTopicId'>,
  plan: { subjects: string[]; topics?: string[] },
) {
  return plan.subjects.includes(q.area) && topicMatches(q, plan.topics ?? [])
}
// Preserve the saved selection. Only effective study filters can narrow new work.
export function availablePlan(plan: Plan): Plan {
  return {
    ...plan,
    topics: plan.topics.filter((id) => !knownReading(id) || isStudyTopic(id)),
  }
}
export function focusLabel(plan: Plan) {
  if (!plan.topics.length)
    return plan.subjects.length === areas.length ? 'All seven sections' : plan.subjects.join(' · ')
  const names = plan.topics.map((id) => topicIndex.get(id)!.title)
  return names.length > 2
    ? names.slice(0, 2).join(' · ') + ' and ' + (names.length - 2) + ' more'
    : names.join(' · ')
}
export function focusSet(plan: Plan, history: HistoryMap, now: number) {
  const selected = plan.topics.some((id) => !isStudyTopic(id))
    ? []
    : studyBank.filter((q) => inPlan(q, plan))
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
      plan.target === 'AMT' ? 'lessonId' : 'topic',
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
