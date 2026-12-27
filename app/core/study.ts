import {
  mockExams,
  byId,
  openable,
  getCase,
  secondsPerCase,
  type Case,
  type Credential,
} from './library'
import type { Attempt, Item, Mode, Profile, Session } from './profile'
import { shuffle } from './schedule'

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
  const target =
    mode === 'Exam'
      ? mockExams.some((f) => f.target === 'AMT' && f.ids.includes(set[0].id))
        ? 'AMT'
        : 'ASCP'
      : credential
  if (set.some((q) => byId.get(q.id) !== q) || !openable({ mode, items, target }))
    throw Error('Unavailable case or incomplete form')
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
  if (!s || s.phase === 'done' || !openable(s)) return p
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
