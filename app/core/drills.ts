import { lessons, lessonMap } from './library'
import { skills } from './calculations'
import { intervals, formatInterval } from './intervals'
import { inPlan } from './plan'
import { type Plan } from './profile'
import { schedule, shuffle } from './schedule'
import { type DrillAttempt } from './profile'

export const decks = ['Concept recall', 'Calculations', 'Reference ranges'] as const
export type Deck = (typeof decks)[number]
export type Drill = { id: string; lessonId: string; area: string; title: string; deck: Deck }
export type Exercise = Drill & {
  prompt: string
  solution: string
  unit?: string
  values?: number[]
  places?: number
  sign?: string
}
export const drills: Drill[] = [
  ...lessons.map(({ id, title, area }) => ({
    id: 'concept-' + id,
    area,
    title,
    lessonId: id,
    deck: decks[0],
  })),
  ...skills.map(({ id, title, area, lessonId }) => ({ id, title, area, lessonId, deck: decks[1] })),
  ...intervals.map(({ id, title, area, lessonId }) => ({ id, title, area, lessonId, deck: decks[2] })),
]
export const drillById = new Map(drills.map((d) => [d.id, d]))
export function exercise(d: Drill, seed: number): Exercise {
  if (d.deck === decks[0]) {
    const lesson = lessonMap.get(d.lessonId)!
    return { ...d, ...lesson.recall }
  }
  if (d.deck === decks[1]) {
    const { prompt, solution, unit, places, answer } = skills
      .find((s) => s.id === d.id)!
      .build(seed % 20)
    return { ...d, prompt, solution, unit, places, values: [answer] }
  }
  const { units } = intervals.find((s) => s.id === d.id)!
  const [unit, low, end] = units[seed % units.length]
  const sign = typeof end === 'string' ? end : undefined
  const values = typeof end === 'number' ? [low, end] : [low]
  const prompt =
    'Recall the ASCP MLS exam ' +
    (sign === '=' ? 'value' : sign ? 'cutoff' : 'interval') +
    ' for this measurement.'
  const solution =
    units.map(formatInterval).join('   ·   ') +
    '. Use this exam target only for study. Clinical limits may differ.'
  return { ...d, unit, sign, values, prompt, solution }
}
export function matchesAnswer(values: number[], inputs: string[]) {
  return (
    values.length === inputs.length &&
    inputs.every((x, i) => x.trim() !== '' && Number.isFinite(Number(x)) && Number(x) === values[i])
  )
}
export function drillHistory(log: DrillAttempt[] = []) {
  const history = new Map<string, { due: number; streak: number; count: number; last: DrillAttempt }>()
  for (const a of log) {
    const prev = history.get(a.id)
    history.set(a.id, {
      ...schedule(prev, a.success, a.unsure, a.at),
      count: (prev?.count ?? 0) + 1,
      last: a,
    })
  }
  return history
}
export function drillSet(
  deck: Deck,
  area: string,
  plan: Plan,
  log: DrillAttempt[] | undefined,
  now: number,
) {
  const history = drillHistory(log)
  const group = drills.filter((d) => d.deck === deck)
  const selected = group.filter((d) =>
    area === 'Focus'
      ? inPlan(d, plan)
      : area === 'Due'
        ? (history.get(d.id)?.due ?? Infinity) <= now
        : area === '' || d.area === area,
  )
  const due = selected.filter((d) => (history.get(d.id)?.due ?? Infinity) <= now)
  const unseen = selected.filter((d) => !history.has(d.id))
  return { group, selected, due, unseen }
}
export function startDrills(pool: Drill[], size: number, log: DrillAttempt[] | undefined, now: number) {
  const history = drillHistory(log)
  // Return overdue items first, interleaving new topics before early repeats.
  const rank = (d: Drill) => history.get(d.id)?.due ?? now + 0.5
  const sorted = shuffle(pool).sort((a, b) => rank(a) - rank(b))
  const chosen: Drill[] = []
  const areaCounts = new Map<string, number>()
  while (chosen.length < size && sorted.length) {
    const earliest = rank(sorted[0])
    const tied = sorted.filter((d) => rank(d) === earliest)
    const current = (d: Drill) => areaCounts.get(d.area) ?? 0
    const next = tied.reduce((best, d) => (current(d) < current(best) ? d : best))
    chosen.push(next)
    areaCounts.set(next.area, current(next) + 1)
    sorted.splice(sorted.indexOf(next), 1)
  }
  return chosen.map((d) => exercise(d, Math.floor(Math.random() * 20)))
}
