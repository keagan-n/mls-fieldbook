import { curriculumOrder } from './topicGroups'
import {
  areas,
  byId,
  openable,
  topicIndex,
  getCase,
  lessonMap,
  practiceLesson,
  primaryTopic,
  isStudyTopic,
  knownReading,
  type Topic,
  lessons,
  studyBank,
  type Case,
} from './library'
import { defaultPlan, freshCases, inPlan, validTopics, priorityWeight } from './plan'
import { drillById } from './drills'
import { DAY, shuffle, summarize } from './schedule'
import { checked, transition } from './study'
import { type Attempt, type Item, type Profile, type Reason, type Session, type Stream } from './profile'

// A lesson visit alone is never evidence of competence. Use the latest attempt on
// each distinct case. A repeated case cannot swamp evidence from new problems.
type Signal<T extends Topic> = {
  lesson: T
  missed: number
  unsure: number
  exercises: number
  last: number
  pressure: number
}
export function weakTopics(p: Profile) {
  return collectSignals(p, lessonMap, (q) => q.lessonId)
}
export function weakPracticeTopics(p: Profile) {
  return collectSignals(p, topicIndex, (q) => primaryTopic(q, p.plan?.target))
}
function collectSignals<T extends Topic>(
  p: Profile,
  available: ReadonlyMap<string, T>,
  group: (q: Case) => string,
) {
  const signals = new Map<string, Signal<T>>()
  function entry(id: string) {
    let s = signals.get(id)
    if (!s) {
      s = { lesson: available.get(id)!, missed: 0, unsure: 0, exercises: 0, last: 0, pressure: 0 }
      signals.set(id, s)
    }
    return s
  }
  const seen = new Set<string>(),
    counts = new Map<string, number>()
  for (let i = p.log.length - 1; i >= 0; i--) {
    const a = p.log[i]
    if (a.mode === 'Exam' || seen.has(a.id) || !byId.has(a.id)) continue
    seen.add(a.id)
    const lessonId = group(getCase(a.id))
    if (!available.has(lessonId)) continue
    const n = counts.get(lessonId) ?? 0
    if (n >= 5) continue
    counts.set(lessonId, n + 1)
    if (!a.unsure && a.pick === 0) continue
    const s = entry(lessonId)
    if (a.pick !== 0) s.missed++
    else s.unsure++
    s.last = Math.max(s.last, a.at)
    s.pressure += (a.pick !== 0 ? 1 : 0.65) / (1 + n / 2)
  }
  // Self-rated recall and numeric practice are useful hints, separate from case scores.
  const exercises = p.drills ?? []
  for (let i = exercises.length - 1; i >= 0; i--) {
    const a = exercises[i]
    if (seen.has(a.id)) continue
    seen.add(a.id)
    if (!drillById.has(a.id) || (a.success && !a.unsure)) continue
    const s = entry(drillById.get(a.id)!.lessonId)
    s.last = Math.max(s.last, a.at)
    s.exercises++
    if (s.exercises <= 2) s.pressure += 0.4
  }
  return [...signals.values()].sort((a, b) => b.pressure - a.pressure || b.last - a.last)
}

export function lessonsFor(subjects: string[], topics: string[] = []) {
  if (topics.length)
    return topics.flatMap((id) => lessonMap.get(id) ?? []).filter((l) => subjects.includes(l.area))
  return subjects.flatMap((a) => curriculumOrder(lessons.filter((l) => l.area === a)))
}
export function nextLesson(id: string, subjects: string[], topics: string[] = []) {
  const area = lessonMap.get(id)!.area
  const group = lessonsFor(
    subjects.includes(area) ? subjects : [area],
    topics.includes(id) ? topics : [],
  )
  return group[group.findIndex((l) => l.id === id) + 1]
}
export function suggestedLesson(p: Profile, subjects: string[], topics: string[] = []) {
  const choices = lessonsFor(subjects, topics)
  const last = choices.find((l) => l.id === p.lastLesson && !p.read.includes(l.id))
  const weak = weakTopics(p).find((s) => choices.includes(s.lesson))?.lesson
  return last ?? weak ?? choices.find((l) => !p.read.includes(l.id)) ?? choices[0]
}
const levels = ['Foundation', 'Application', 'Challenge']
export const LESSON_RUN = 3
export function lessonStep(s: Session) {
  if (!s.stream?.lessonId) return
  const used = s.index - s.stream.lessonStart! + 1
  return { used, id: s.stream.lessonId, complete: used >= LESSON_RUN && s.phase === 'feedback' }
}
function latestFor(log: Attempt[], group: (q: Case) => string, value: string) {
  for (let i = log.length - 1; i >= 0; i--) {
    const a = log[i]
    if (group(getCase(a.id)) === value) return a
  }
  return undefined
}
function difficulty(log: Attempt[], q: Case, group: (q: Case) => string) {
  const last = latestFor(log, group, group(q)) ?? latestFor(log, (q) => q.area, q.area)
  if (!last) return 1
  const level = levels.indexOf(getCase(last.id).level)
  return Math.max(0, Math.min(2, level + (last.pick === 0 && !last.unsure ? 1 : -1)))
}
// Section coverage comes first, then a bounded preference for areas with
// recent errors. A difficult topic cannot take over the whole session.
function section(pool: Case[], log: Attempt[], pressure: Map<string, number>, target: Profile['plan']) {
  const available = new Set(pool.map((q) => q.area))
  const weights = new Map<string, number>()
  const visits = new Map<string, number>()
  for (const [id, value] of pressure) {
    const area = topicIndex.get(id)!.area
    weights.set(area, (weights.get(area) ?? 0) + value)
  }
  for (const a of log.slice(-32)) {
    const { area } = getCase(a.id)
    visits.set(area, (visits.get(area) ?? 0) + 1)
  }
  const score = (a: string) =>
    (visits.get(a) ?? 0) /
    priorityWeight(target?.target, a) /
    (1 + Math.min(1, (weights.get(a) ?? 0) * 0.45))
  const area = shuffle([...available]).sort((a, b) => score(a) - score(b))[0]
  return pool.filter((q) => q.area === area)
}
function prefer<T>(pool: T[], condition: (q: T) => boolean) {
  const subset = pool.filter(condition)
  return subset.length ? subset : pool
}

export function choosePractice(p: Profile, stream: Stream, items: Item[], now: number): Item {
  const log = p.log.filter((a) => a.mode !== 'Exam' && byId.has(a.id))
  const history = summarize(log)
  const used = new Map<string, number>()
  for (let i = 0; i < items.length; i++) used.set(items[i].id, i)
  const subjects = stream.subjects
  const topic = stream.lessonId
  const group = (q: Case) => primaryTopic(q, p.plan?.target)
  const pressure = new Map(weakPracticeTopics(p).map((s) => [s.lesson.id, s.pressure]))
  const bank = studyBank.filter((q) => (topic ? q.lessonId === topic : inPlan(q, stream)))
  if (!bank.length) throw Error('Choose at least one available section')
  // Prefer a fresh example within a sitting. A resumed stream can span days,
  // so release previously answered cases again when their review is due.
  let pool = bank.filter((q) => !used.has(q.id) || (history.get(q.id)?.due ?? Infinity) <= now)
  if (!pool.length) {
    const order = bank.slice().sort((a, b) => used.get(a.id)! - used.get(b.id)!)
    pool = order.slice(0, Math.max(1, Math.floor(bank.length / 4)))
  }
  const recent = log.slice(-3)
  const recentTopics = new Set(recent.map((a) => group(getCase(a.id))))
  const unseen = pool.filter((q) => !history.has(q.id))
  const due = pool.filter((q) => (history.get(q.id)?.due ?? Infinity) <= now)
  const ready = unseen.concat(due)
  const label = (q: Case): Reason =>
    !history.has(q.id) ? 'New case' : history.get(q.id)!.due <= now ? 'Due review' : 'Refresher'
  let reason: Reason | undefined
  // Distinct delayed cases are reserved for cross-day work. Don't present one
  // immediately after an explanation on that topic in this sitting.
  // A single-topic session cannot interleave other topics. A day away
  // creates a real gap even if the last question covered the same lesson.
  const afterBreak = !!log.length && log[log.length - 1].at + DAY <= now
  const singleTopicReturn = stream.topics?.length === 1 && afterBreak
  const checks =
    !topic && (items.length % 6 === 2 || singleTopicReturn)
      ? freshCases({ ...defaultPlan(), subjects, topics: stream.topics ?? [] }, history, now).filter(
          (q) => (afterBreak || !recentTopics.has(group(q))) && !used.has(q.id),
        )
      : []
  // If the learner missed or guessed an answer, try a different case after at
  // least three intervening questions. Space these short-term retries too.
  const last = new Map<string, number>()
  const pending: string[] = []
  for (let i = items.length - 1; i >= Math.max(0, items.length - 20); i--) {
    const a = items[i],
      id = group(getCase(a.id))
    if (last.has(id)) continue
    last.set(id, i)
    if ((a.pick !== 0 || a.unsure) && items.length - i > 3 && subjects.includes(getCase(a.id).area))
      pending.unshift(id)
  }
  const canRetry = !items.slice(-2).some((a) => a.reason === 'Topic review')
  const retry = canRetry && pending.find((id) => ready.some((q) => group(q) === id))
  if (topic) {
    pool = due.length ? due : unseen.length ? unseen : pool
    reason = 'Lesson practice'
  } else if (checks.length) {
    pool = checks
    reason = 'Delayed check'
  } else if (retry) {
    pool = prefer(
      ready.filter((q) => group(q) === retry),
      (q) => !history.has(q.id),
    )
    reason = 'Topic review'
  } else if (due.length && (!unseen.length || items.length % 3 === 0)) {
    pool = prefer(due, (q) => !recentTopics.has(group(q)))
    pool = pool.sort((a, b) => history.get(a.id)!.due - history.get(b.id)!.due).slice(0, 5)
  } else if (unseen.length) {
    pool = prefer(unseen, (q) => !recentTopics.has(group(q)))
  } else if (history.size) {
    pool = prefer(pool, (q) => !recentTopics.has(group(q)))
    pool = pool.sort((a, b) => history.get(a.id)!.last.at - history.get(b.id)!.last.at).slice(0, 12)
  }
  pool = section(pool, log, pressure, p.plan)
  // Rotate topics within a subject. Give weak topics extra opportunities while
  // keeping regular opportunities to explore untouched lessons.
  const seenTopics = new Map<string, number>()
  for (const [id] of history) {
    const q = getCase(id)
    if (q.pool === 'study') seenTopics.set(group(q), (seenTopics.get(group(q)) ?? 0) + 1)
  }
  const rank = (id: string) =>
    (seenTopics.get(id) ?? 0) - (items.length % 2 ? Math.min(3, (pressure.get(id) ?? 0) * 2) : 0)
  const ordered = shuffle([...new Set(pool.map((q) => group(q)))]).sort((a, b) => rank(a) - rank(b))
  pool = pool.filter((q) => group(q) === ordered[0])
  if (reason !== 'Delayed check') pool = prefer(pool, (q) => !!q.local)
  const target = difficulty(log, pool[0], group)
  const delta = (q: Case) => Math.abs(levels.indexOf(q.level) - target)
  const q = shuffle(pool).sort((a, b) => delta(a) - delta(b))[0]
  return { id: q.id, reason: reason ?? label(q), order: shuffle([0, 1, 2, 3]), revealed: !p.recallFirst }
}

export function startPractice(p: Profile, subjects: string[], now: number, lessonId?: string): Profile {
  if (p.session && p.session.phase !== 'done') return p
  const chosen = areas.filter((a) => subjects.includes(a))
  if (!chosen.length || (lessonId !== undefined && !practiceLesson(lessonId))) return p
  if (!lessonId && p.plan?.topics.some((id) => !knownReading(id) && !isStudyTopic(id))) return p
  const topics =
    p.plan?.topics.filter((id) => isStudyTopic(id) && chosen.includes(topicIndex.get(id)!.area)) ?? []
  const stream: Stream = {
    subjects: chosen,
    ...(topics.length ? { topics } : {}),
    ...(lessonId ? { lessonId, lessonStart: 0 } : {}),
  }
  if (!studyBank.some((q) => (lessonId ? q.lessonId === lessonId : inPlan(q, stream)))) return p
  const first = choosePractice(p, stream, [], now)
  return {
    ...p,
    session: {
      mode: 'Study',
      stream,
      title: topics.length ? 'Focused practice' : 'Continuous practice',
      items: [first],
      index: 0,
      phase: 'answer',
      started: now,
    },
  }
}

// Only checked work stays in the transcript. Explicitly switching into a
// lesson can replace an unattempted question, never a selected answer.
export function continuePractice(p: Profile, now: number, lessonId?: string): Profile {
  const s = p.session
  if (!s?.stream || !openable(s) || s.phase === 'done' || s.phase === 'check') return p
  if (s.phase === 'answer' && (!lessonId || s.items[s.index].pick !== undefined)) return p
  if (lessonId !== undefined && !practiceLesson(lessonId)) return p
  const items = s.items.slice(0, checked(s))
  const scope = { subjects: s.stream.subjects, topics: s.stream.topics }
  const stream: Stream = lessonId
    ? { ...scope, lessonId, lessonStart: items.length }
    : lessonStep(s)?.complete
      ? scope
      : s.stream
  return appendQuestion(p, s, stream, items, now)
}

function appendQuestion(p: Profile, s: Session, stream: Stream, items: Item[], now: number): Profile {
  if (!studyBank.some((q) => (stream.lessonId ? q.lessonId === stream.lessonId : inPlan(q, stream))))
    return p
  const next = choosePractice(p, stream, items, now)
  return {
    ...p,
    session: { ...s, items: [...items, next], phase: 'answer', index: items.length, stream },
  }
}

export function lessonPracticeExit(s: Session) {
  if (!s.stream?.lessonId || s.mode !== 'Study' || (s.phase !== 'answer' && s.phase !== 'feedback'))
    return
  // Moving between lessons also advances lessonStart. Only regular practice
  // before the detour needs a replacement question when the learner returns.
  const start = s.stream.lessonStart ?? 0
  return s.items.some((item, i) => i < start && item.reason !== 'Lesson practice') ? 'pause' : 'finish'
}

export function endLessonPractice(p: Profile, now: number): Profile {
  const s = p.session
  if (!s?.stream) return p
  const exit = lessonPracticeExit(s)
  if (!exit) return p
  const { subjects, topics } = s.stream
  const stream = { subjects, topics }
  if (exit === 'finish') return transition({ ...p, session: { ...s, stream } }, { type: 'finish' }, now)
  return appendQuestion(p, s, stream, s.items.slice(0, checked(s)), now)
}

export function changeSections(
  p: Profile,
  subjects: string[],
  now: number,
  topics: string[] = [],
): Profile {
  const selected = areas.filter((a) => subjects.includes(a))
  if (
    !selected.length ||
    !validTopics(selected, topics) ||
    topics.some((id) => !isStudyTopic(id) || (p.plan?.target === 'AMT' && !knownReading(id)))
  )
    return p
  const plan = { ...(p.plan ?? defaultPlan()), subjects: selected, topics }
  const s = p.session
  if (!s?.stream || s.phase === 'done') return { ...p, plan }
  const stream: Stream = { subjects: selected, ...(topics.length ? { topics } : {}) }
  if (!openable(s) || !studyBank.some((q) => inPlan(q, stream))) return p
  const title = topics.length ? 'Focused practice' : 'Continuous practice'
  const current = s.items[s.index]
  if (s.phase === 'answer' && current.pick === undefined && !inPlan(getCase(current.id), stream)) {
    const items = s.items.slice(0, s.index)
    const replacement = choosePractice(p, stream, items, now)
    return { ...p, plan, session: { ...s, title, stream, items: [...items, replacement] } }
  }
  return { ...p, plan, session: { ...s, title, stream } }
}
