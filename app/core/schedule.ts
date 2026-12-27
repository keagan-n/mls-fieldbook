import type { Case } from './library'
import type { Attempt } from './profile'

// Spacing and sampling operate on the answer log. Session transitions live
// separately so drills can use the scheduler without constructing a session.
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
    if (a.mode === 'Exam') continue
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
  group: 'area' | 'lessonId' | 'topic' = 'lessonId',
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
function draw(
  bank: Case[],
  size: number,
  history: HistoryMap,
  now: number,
  group: 'area' | 'lessonId' | 'topic',
) {
  const buckets = new Map<string, Case[]>()
  const bucket = (q: Case) => (group === 'topic' ? (q.practiceTopicId ?? q.lessonId) : q[group])
  for (const c of prioritize(bank, history, now)) {
    const key = bucket(c)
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
      buckets.get(bucket(q))!.shift()
      result.push(q)
    }
  }
  return result
}
