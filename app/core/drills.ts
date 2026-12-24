import { lessons, lessonMap, previous, topicIndex, type Topic } from './library'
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
export const drills: Drill[] = []
export const drillById = new Map<string, Drill>()
export const knownDrills = new Set([
  ...previous.drills.map((d) => d.id),
  ...Array.from(topicIndex.keys(), (id) => 'concept-' + id),
])
function registerRecall({ id: lessonId, area, title }: Topic) {
  const id = 'concept-' + lessonId
  if (drillById.has(id)) return
  const drill: Drill = { id, area, title, lessonId, deck: decks[0] }
  drills.push(drill)
  drillById.set(id, drill)
}
export function refreshRecall() {
  drills.length = 0
  drillById.clear()
  for (const lesson of lessons) if (lesson.recall) registerRecall(lesson)
}
refreshRecall()
export function exercise(d: Drill): Exercise {
  const recall = lessonMap.get(d.lessonId)?.recall
  if (d.deck !== decks[0] || !drillById.has(d.id) || !recall) throw Error('Unavailable exercise')
  return { ...d, ...recall }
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
  return chosen.map((d) => exercise(d))
}
