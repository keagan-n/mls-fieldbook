import { type Case, getCase, type Credential, secondsPerCase } from './library'
import type { Plan } from './plan'

export type Mode = 'Study' | 'Timed' | 'Exam'
export const reasons = [
  'New case',
  'Due review',
  'Topic review',
  'Delayed check',
  'Lesson practice',
  'Refresher',
] as const
export type Reason = (typeof reasons)[number]
export type Item = {
  id: string
  order: number[]
  pick?: number
  flagged?: boolean
  unsure?: boolean
  revealed?: boolean
  firstPick?: number
  elapsed?: number
  reason?: Reason
}
export type Stream = { subjects: string[]; topics?: string[]; lessonId?: string; lessonStart?: number }
export type Attempt = { id: string; pick: number; at: number; mode: Mode; unsure: boolean }
export type Session = {
  title: string
  mode: Mode
  items: Item[]
  phase: 'answer' | 'feedback' | 'check' | 'done'
  index: number
  started: number
  deadline?: number
  finished?: number
  expired?: boolean
  adjustOrder?: boolean
  target?: Credential
  entered?: number
  reviewStarted?: number
  stream?: Stream
}
export type Note = { reason: string; rule: string }
export type Profile = {
  version: 1
  plan?: Plan
  log: Attempt[]
  session?: Session
  recent: Session[]
  saved: string[]
  read: string[]
  readingList?: string[]
  lastLesson?: string
  notes: Record<string, Note>
  drills?: DrillAttempt[]
  reading?: Record<string, number>
  recallFirst?: boolean
}
export type DrillAttempt = { id: string; at: number; success: boolean; unsure: boolean }
export const emptyProfile = (): Profile => ({
  version: 1,
  log: [],
  recent: [],
  saved: [],
  read: [],
  notes: {},
})
export const DAY = 86_400_000
export const DEFAULT_SIZE = 10
export function schedule(
  previous: { streak: number; due: number } | undefined,
  success: boolean,
  unsure: boolean,
  at: number,
) {
  if (!success || unsure) return { streak: 0, due: at + DAY }
  if (previous && at < previous.due) return { streak: previous.streak, due: previous.due }
  const streak = Math.min(4, (previous?.streak ?? 0) + 1)
  return { streak, due: at + [1, 3, 7, 14][streak - 1] * DAY }
}

export function shuffle<T>(values: readonly T[]) {
  const copy = values.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}
export type Summary = { first: Attempt; last: Attempt; due: number; streak: number; count: number }
export function summarize(log: Attempt[]) {
  const map = new Map<string, Summary>()
  for (const a of log) {
    const prev = map.get(a.id)
    const entry = prev ?? { first: a, last: a, streak: 0, due: 0, count: 0 }
    entry.count++
    entry.last = a
    Object.assign(entry, schedule(prev, a.pick === 0, a.unsure, a.at))
    map.set(a.id, entry)
  }
  return map
}
export type HistoryMap = ReturnType<typeof summarize>
export const filters = ['All cases', 'Unseen', 'Missed', 'Unsure', 'Saved', 'Due'] as const
export type Filter = (typeof filters)[number]
export function eligible(id: string, filter: Filter, history: HistoryMap, saved: string[], now: number) {
  const s = history.get(id)
  switch (filter) {
    case 'Unseen':
      return !s
    case 'Missed':
      return !!s && s.last.pick !== 0
    case 'Unsure':
      return !!s?.last.unsure
    case 'Due':
      return !!s && s.due <= now
    case 'Saved':
      return saved.includes(id)
    default:
      return true
  }
}
export function prioritize(set: Case[], history: HistoryMap, now: number) {
  const rank = (q: Case) => {
    const s = history.get(q.id)
    if (!s) return now + 0.5
    return s.due
  }
  return shuffle(set).sort((a, b) => rank(a) - rank(b))
}
// Draw across the selected subjects or topics without exhausting one
// category before the others. No case can appear twice in a session.
export function sample(
  bank: Case[],
  size: number,
  history: HistoryMap,
  now = Date.now(),
  group: 'area' | 'lessonId' = 'lessonId',
) {
  const ready: Case[] = [],
    early: Case[] = []
  for (const c of bank) {
    const status = history.get(c.id)
    if (!status || status.due <= now) ready.push(c)
    else early.push(c)
  }
  const set = draw(ready, size, history, now, group)
  return set.concat(draw(early, size - set.length, history, now, group))
}
function draw(bank: Case[], size: number, history: HistoryMap, now: number, group: 'area' | 'lessonId') {
  const buckets = new Map<string, Case[]>()
  for (const c of prioritize(bank, history, now)) {
    const key = c[group]
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key)!.push(c)
  }
  const result: Case[] = []
  while (result.length < Math.min(size, bank.length)) {
    const choices = prioritize(
      [...buckets.values()].flatMap((b) => b.slice(0, 1)),
      history,
      now,
    )
    for (const q of choices) {
      if (result.length >= size) break
      buckets.get(q[group])!.shift()
      result.push(q)
    }
  }
  return result
}
const levels = ['Foundation', 'Application', 'Challenge']
// Rearrange only unseen cases in the next scheduled subject. The whole form,
// subject sequence and final review stay fixed. This is not calibrated CAT.
function reorder(items: Item[], index: number, target: number) {
  const { area } = getCase(items[index].id)
  let best = index,
    distance = Infinity
  for (let j = index; j < items.length; j++) {
    const q = getCase(items[j].id)
    if (q.area !== area) continue
    const diff = Math.abs(levels.indexOf(q.level) - target)
    if (diff < distance) {
      best = j
      distance = diff
    }
    if (diff === 0) break
  }
  if (best === index) return items
  const copy = items.slice()
  copy[index] = items[best]
  copy[best] = items[index]
  return copy
}
export function createSession(
  set: Case[],
  title: string,
  mode: Mode,
  now = Date.now(),
  adjustOrder = false,
  credential: Credential = 'ASCP',
): Session {
  if (!set.length || new Set(set.map((q) => q.id)).size !== set.length)
    throw Error('Choose distinct cases')
  const items = set.map((q) => ({ id: q.id, order: shuffle([0, 1, 2, 3]) }))
  const target = mode === 'Exam' ? (set[0].pool === 'amt' ? 'AMT' : 'ASCP') : credential
  const adjust = mode === 'Exam' && target === 'ASCP' && adjustOrder
  return {
    items: adjust ? reorder(items, 0, 1) : items,
    ...(adjust ? { adjustOrder: true } : {}),
    ...(mode === 'Study'
      ? {}
      : { target, entered: now, deadline: now + secondsPerCase(target) * 1000 * set.length }),
    phase: 'answer',
    index: 0,
    title,
    mode,
    started: now,
  }
}
export const correct = (s: Session) => s.items.filter((i) => i.pick === 0).length
export const checked = (s: Session) =>
  s.phase === 'done' ? s.items.length : s.index + Number(s.phase === 'feedback')
export const ended = (s: Session, now: number) =>
  s.phase !== 'done' && s.deadline !== undefined && now >= s.deadline
export const accuracy = (log: { pick?: number }[]) =>
  log.length ? Math.round((100 * log.filter((a) => a.pick === 0).length) / log.length) + '%' : '—'
export function formatClock(seconds: number) {
  const t = Math.max(0, Math.ceil(seconds))
  return [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60]
    .map((v) => String(v).padStart(2, '0'))
    .slice(t >= 3600 ? 0 : 1)
    .join(':')
}
export type Action =
  | { type: 'pick'; choice: number }
  | { type: 'flag' | 'unsure' | 'reveal' | 'advance' | 'submit' | 'expire' | 'finish' }
  | { type: 'revisit'; index: number }
function record(items: Item[], mode: Mode, at: number): Attempt[] {
  return items.flatMap(({ id, pick, unsure }) =>
    pick === undefined ? [] : [{ id, pick, mode, at, unsure: !!unsure }],
  )
}
function capture(s: Session, at: number) {
  if (!s.deadline || s.phase !== 'answer') return s.items
  return s.items.map((item, i) =>
    i === s.index
      ? {
          ...item,
          firstPick: item.pick,
          elapsed: Math.max(0, at - (s.entered ?? s.started)),
        }
      : item,
  )
}
export function pacing(s: Session) {
  const attempts = s.items.filter((i) => i.elapsed !== undefined && i.firstPick !== undefined)
  const elapsed = attempts.reduce((sum, i) => sum + i.elapsed!, 0)
  const revised = attempts.filter((i) => i.pick !== i.firstPick)
  return {
    average: attempts.length ? Math.round(elapsed / attempts.length / 1000) : undefined,
    target: secondsPerCase(s.target),
    review:
      s.reviewStarted !== undefined && s.finished !== undefined
        ? Math.max(0, s.finished - s.reviewStarted)
        : undefined,
    total: Math.max(0, (s.finished ?? s.started) - s.started),
    revised: revised.length,
    gained: revised.filter((i) => i.pick === 0).length,
    lost: revised.filter((i) => i.firstPick === 0).length,
  }
}
function complete(p: Profile, s: Session, at: number, expired = false) {
  const session: Session = {
    ...s,
    items: capture(s, at),
    phase: 'done',
    index: 0,
    finished: at,
    expired,
  }
  const log = s.mode === 'Study' ? p.log : p.log.concat(record(s.items, s.mode, at))
  return { ...p, session, log, recent: [session, ...p.recent].slice(0, 25) }
}
export function transition(p: Profile, a: Action, at = Date.now()): Profile {
  const s = p.session
  if (!s || s.phase === 'done') return p
  if (ended(s, at)) return complete(p, s, s.deadline!, true)
  if (a.type === 'expire') return p
  if (a.type === 'finish' && s.stream) {
    // Keep only committed answers, including an explanation currently on screen.
    const items = s.items.slice(0, checked(s))
    return items.length ? complete(p, { ...s, items }, at) : { ...p, session: undefined }
  }
  const change = (patch: Partial<Session>) => ({ ...p, session: { ...s, ...patch } })
  if (s.phase === 'check' && s.index === -1) {
    if (a.type === 'submit') return complete(p, s, at)
    return a.type === 'revisit' && s.items[a.index] ? change({ index: a.index }) : p
  }
  if (s.phase === 'feedback') {
    if (a.type !== 'advance' || s.stream) return p
    return s.index + 1 === s.items.length
      ? complete(p, s, at)
      : change({ index: s.index + 1, phase: 'answer' })
  }
  const item = s.items[s.index]
  const edit = (patch: Partial<Item>) =>
    change({ items: s.items.map((v, i) => (i === s.index ? { ...item, ...patch } : v)) })
  switch (a.type) {
    case 'reveal':
      return edit({ revealed: true })
    case 'flag':
      return edit({ flagged: !item.flagged })
    case 'unsure':
      return s.mode === 'Study' ? edit({ unsure: !item.unsure }) : p
    case 'pick':
      return item.order.includes(a.choice) && (item.revealed || s.mode !== 'Study')
        ? edit({ pick: a.choice })
        : p
    case 'advance': {
      if (item.pick === undefined) return p
      if (s.mode === 'Study')
        return { ...change({ phase: 'feedback' }), log: p.log.concat(record([item], s.mode, at)) }
      if (s.phase === 'check') return change({ index: -1 })
      const items = capture(s, at)
      if (s.index === s.items.length - 1)
        return change({ phase: 'check', items, index: -1, reviewStarted: at })
      if (s.adjustOrder) {
        const target = levels.indexOf(getCase(item.id).level) + (item.pick === 0 ? 1 : -1)
        return change({
          index: s.index + 1,
          entered: at,
          items: reorder(items, s.index + 1, Math.min(2, Math.max(0, target))),
        })
      }
      return change({ index: s.index + 1, entered: at, items })
    }
    default:
      return p
  }
}
export function breakdown(s: Session) {
  const groups = new Map<string, Item[]>()
  for (const item of s.items) {
    const q = getCase(item.id)
    const area = s.target === 'AMT' && s.mode === 'Exam' ? (q.amtArea ?? q.area) : q.area
    if (!groups.has(area)) groups.set(area, [])
    groups.get(area)!.push(item)
  }
  return [...groups]
}
