import { describe, expect, it } from 'vitest'
import {
  areas,
  byId,
  forms,
  amtForm,
  amtAreas,
  studyBank,
  lessons,
  getCase,
  checkpoints,
  normalize,
  matches,
} from '../app/core/library'
import {
  accuracy,
  breakdown,
  correct,
  createSession,
  ended,
  formatClock,
  pacing,
  transition,
} from '../app/core/study'
import { emptyProfile, type Profile, type Session, type Attempt } from '../app/core/profile'
import { sample, schedule, summarize, DAY, eligible } from '../app/core/schedule'
import {
  defaultPlan,
  daysLeft,
  calendarText,
  focusSession,
  focusSet,
  inPlan,
  validPlan,
  freshCases,
  checkpointSet,
} from '../app/core/plan'
import { parseProfile } from '../app/core/validateProfile'
import {
  drillHistory,
  drills,
  exercise,
  startDrills,
  matchesAnswer,
  drillSet,
  decks,
} from '../app/core/drills'
import { skills } from '../app/core/calculations'
import { intervals } from '../app/core/intervals'
import { calculate, clear } from '../app/core/calculator'

const now = Date.UTC(2026, 11, 10, 12)
const attempt = (id: string, at = now, pick = 0, unsure = false): Attempt => ({
  id,
  at,
  mode: 'Study',
  pick,
  unsure,
})
const withSession = (session: Session): Profile => ({ ...emptyProfile(), session })
const move = (p: Profile, action: Parameters<typeof transition>[1], t = 1000) =>
  transition(p, action, now + t)
const submitAt = (p: Profile, choice: number, t: number) =>
  move(move(p, { type: 'pick', choice }, t), { type: 'advance' }, t)
const bank = studyBank.slice(0, 4)

describe('Study state', () => {
  it('requires a prediction step, accepts uncertainty, and logs once per checked answer', () => {
    let p = withSession(createSession(bank, 'Test', 'Study', now))
    expect(move(p, { type: 'pick', choice: 0 })).toBe(p)
    p = move(p, { type: 'reveal' })
    expect(move(p, { type: 'pick', choice: 7 })).toBe(p)
    expect(move(p, { type: 'advance' })).toBe(p)
    p = move(p, { type: 'unsure' })
    p = submitAt(p, 0, 2000)
    expect(p.session?.phase).toBe('feedback')
    expect(p.log).toEqual([attempt(bank[0].id, now + 2000, 0, true)])
    expect(move(p, { type: 'pick', choice: 1 })).toBe(p)
    p = move(parseProfile(JSON.stringify(p)), { type: 'advance' }, 2500)
    expect(p.log).toHaveLength(1)
    expect(p.session?.index).toBe(1)
    expect(p.session?.items[1].revealed).toBeUndefined()
    expect(ended(p.session!, now + DAY)).toBe(false)
  })
  it('does not count a result twice or allow empty or duplicate sessions', () => {
    let p = withSession(createSession([bank[0]], 'Test', 'Study', now))
    p = move(p, { type: 'reveal' })
    p = submitAt(p, 2, 2000)
    p = move(p, { type: 'advance' }, 3000)
    expect(p.log).toHaveLength(1)
    expect(p.recent).toHaveLength(1)
    expect(p.session?.phase).toBe('done')
    expect(move(p, { type: 'submit' })).toBe(p)
    expect(() => createSession([], '', 'Study')).toThrow()
    expect(() => createSession([bank[0], bank[0]], '', 'Study')).toThrow()
  })
  it('separates latest filters, first attempts and repeated answers', () => {
    const x = bank[0].id,
      y = bank[1].id
    const h = summarize([attempt(x, now, 2), attempt(x, now + DAY), attempt(y, now, 0, true)])
    expect(h.get(x)?.first.pick).toBe(2)
    expect(eligible(x, 'Missed', h, [], now)).toBe(false)
    expect(eligible(y, 'Unsure', h, [], now)).toBe(true)
    expect(eligible(y, 'Saved', h, [y], now)).toBe(true)
    expect(eligible(y, 'Due', h, [], now + DAY)).toBe(true)
    expect(eligible(bank[2].id, 'Unseen', h, [], now)).toBe(true)
    expect(accuracy([])).toBe('—')
    expect(accuracy([...h.values()].map((s) => s.first))).toBe('50%')
  })
})

describe('Timers, review and score accounting', () => {
  it('withholds feedback and never permits skipping on first pass', () => {
    let p = withSession(createSession(bank, 'Timed', 'Timed', now))
    expect(p.session?.deadline).toBe(now + 4 * 90000)
    for (const action of [
      { type: 'advance' },
      { type: 'submit' },
      { type: 'revisit', index: 1 },
      { type: 'unsure' },
      { type: 'expire' },
    ] as const)
      expect(move(p, action)).toBe(p)
    p = move(p, { type: 'flag' })
    p = submitAt(p, 1, 10000)
    expect(p.session?.index).toBe(1)
    expect(p.session?.items[0].flagged).toBe(true)
    expect(p.log).toHaveLength(0)
    expect(move(p, { type: 'revisit', index: 0 })).toBe(p)
    p = submitAt(p, 0, 25000)
    p = submitAt(p, 2, 40000)
    p = submitAt(p, 0, 60000)
    expect(p.session?.phase).toBe('check')
    expect(p.session?.index).toBe(-1)
    p = parseProfile(JSON.stringify(p))
    expect(move(p, { type: 'revisit', index: 50 })).toBe(p)
    p = move(p, { type: 'revisit', index: 0 }, 61000)
    p = submitAt(p, 0, 62000)
    expect(p.session?.index).toBe(-1)
    p = move(p, { type: 'submit' }, 65000)
    expect(correct(p.session!)).toBe(3)
    expect(p.log.map((a) => a.pick)).toEqual([0, 0, 2, 0])
    expect(pacing(p.session!)).toMatchObject({
      average: 15,
      total: 65000,
      review: 5000,
      revised: 1,
      gained: 1,
      lost: 0,
    })
    expect(move(p, { type: 'expire' }, DAY)).toBe(p)
  })
  it('expires at the exact deadline, ignores a late edit and records only selected answers', () => {
    let p = withSession(createSession(bank, 'Timed', 'Timed', now))
    p = submitAt(p, 2, 10000)
    p = move(p, { type: 'pick', choice: 0 }, 30000)
    expect(ended(p.session!, now + 359999)).toBe(false)
    p = move(parseProfile(JSON.stringify(p)), { type: 'pick', choice: 1 }, 360000)
    expect(p.session).toMatchObject({ phase: 'done', expired: true, finished: now + 360000 })
    expect(correct(p.session!)).toBe(1)
    expect(p.log.map((a) => a.pick)).toEqual([2, 0])
    expect(p.recent).toHaveLength(1)
    expect(move(p, { type: 'expire' }, 400000)).toBe(p)
    expect(accuracy(p.session!.items)).toBe('25%')
  })
  it('handles expiration after a workstation has been closed, including during review', () => {
    let p = withSession(createSession(bank.slice(0, 1), 'Exam', 'Timed', now))
    p = submitAt(p, 1, 2000)
    const restored = parseProfile(JSON.stringify(p))
    p = move(restored, { type: 'expire' }, DAY)
    expect(p.session?.finished).toBe(now + 90000)
    expect(p.session?.items[0].elapsed).toBe(2000)
    expect(pacing(p.session!).review).toBe(88000)
  })
  it('uses one clock format across long mocks and short sessions', () => {
    expect(formatClock(9000)).toBe('02:30:00')
    expect(formatClock(12600)).toBe('03:30:00')
    expect(formatClock(59.01)).toBe('01:00')
    expect(formatClock(-1)).toBe('00:00')
    expect(formatClock(0.2)).toBe('00:01')
  })
})

describe('Blueprint order and isolation', () => {
  it('only reorders unseen cases within the next subject', () => {
    const order = ['Foundation', 'Application', 'Challenge'].map((level) =>
      forms[0].map(getCase).find((q) => q.area === 'Chemistry' && q.level === level)!,
    )
    const session = createSession(order, 'Mock', 'Exam', now, true)
    const p = withSession(session)
    expect(getCase(session.items[0].id).level).toBe('Application')
    const right = submitAt(p, 0, 2000),
      wrong = submitAt(p, 1, 2000)
    expect(getCase(right.session!.items[1].id).level).toBe('Challenge')
    expect(getCase(wrong.session!.items[1].id).level).toBe('Foundation')
    expect(right.session!.items[0].id).toBe(wrong.session!.items[0].id)
    expect(new Set(right.session!.items.map((t) => t.id))).toEqual(new Set(order.map((q) => q.id)))
  })
  it.each([0, 1, 2, 3])('takes full exam %d through first pass, revision and submission', (i) => {
    const ids = i === 3 ? amtForm : forms[i]
    expect(ids.length).toBe(i === 3 ? 210 : 100)
    const base = createSession(ids.map(getCase), 'Exam', 'Exam', now, true)
    expect(base.deadline).toBe(now + (i === 3 ? 12600 : 9000) * 1000)
    expect(!!base.adjustOrder).toBe(i !== 3)
    let p = withSession(base)
    for (let j = 0; j < ids.length; j++) {
      const item = p.session!.items[j]
      expect(getCase(item.id).area).toBe(getCase(ids[j]).area)
      expect([...item.order].sort()).toEqual([0, 1, 2, 3])
      expect(p.session?.index).toBe(j)
      expect(p.session?.phase).toBe('answer')
      expect(p.log).toHaveLength(0)
      p = submitAt(p, j % 4, 1000 * (j + 1))
      if (j === 52) p = parseProfile(JSON.stringify(p))
    }
    expect(new Set(p.session!.items.map((t) => t.id))).toEqual(new Set(ids))
    const fixed = p.session!.items.map((t) => t.id)
    const groups = breakdown(p.session!)
    expect(groups.length).toBe(i === 3 ? 9 : 7)
    if (i === 3)
      for (const a of amtAreas)
        expect(groups.find(([name]) => name === a.name)?.[1]).toHaveLength(a.count)
    p = move(p, { type: 'revisit', index: 1 }, 300000)
    p = submitAt(p, 0, 301000)
    expect(p.session!.items.map((t) => t.id)).toEqual(fixed)
    p = move(p, { type: 'submit' }, 302000)
    expect(p.session?.phase).toBe('done')
    expect(p.log.length).toBe(ids.length)
    expect(correct(p.session!)).toBe(Math.ceil(ids.length / 4) + 1)
    expect(parseProfile(JSON.stringify(p)).recent[0].items.length).toBe(ids.length)
  })
  it('keeps a custom set inside the chosen lessons and excludes unreleased cases', () => {
    const subset = studyBank.filter((q) => q.lessonId === 'chem-acid' || q.lessonId === 'chem-kidney')
    const chosen = sample(subset, 10, new Map(), now)
    expect(chosen).toHaveLength(10)
    expect(new Set(chosen.map((c) => c.id)).size).toBe(10)
    expect(chosen.filter((c) => c.lessonId === 'chem-acid')).toHaveLength(5)
    expect(chosen.every((c) => c.pool === 'study')).toBe(true)
    expect([...forms.flat(), ...amtForm].every((id) => !studyBank.some((q) => q.id === id))).toBe(true)
  })
})

describe('Practice plan and spacing', () => {
  it('separates rehearsal from delayed recall and avoids early inflation', () => {
    let s = schedule(undefined, true, false, now)
    for (const [index, interval] of [1, 3, 7, 14, 14].entries()) {
      const t = s.due
      expect(s.streak).toBe(Math.min(4, index + 1))
      expect(schedule(s, true, false, t - 1)).toEqual(s)
      expect(schedule(s, false, false, t)).toEqual({ streak: 0, due: t + DAY })
      expect(schedule(s, true, true, t)).toEqual({ streak: 0, due: t + DAY })
      if (index === 0) expect(s.due).toBe(now + interval * DAY)
      s = schedule(s, true, false, t)
      expect(s.due - t).toBe([3, 7, 14, 14, 14][index] * DAY)
    }
  })
  it('limits short timed sets to chosen lessons and restores section coverage without filters', () => {
    const plan = { ...defaultPlan(), topics: ['chem-acid', 'heme-indices'] }
    const selected = focusSet(plan, new Map(), now)
    expect(selected.selected.every((q) => plan.topics.includes(q.lessonId))).toBe(true)
    const set = focusSession(plan, new Map(), now)
    expect(set).toHaveLength(12)
    expect(set.every((q) => inPlan(q, plan))).toBe(true)
    expect(new Set(set.map((q) => q.id)).size).toBe(12)
    expect(new Set(set.map((q) => q.lessonId))).toEqual(new Set(plan.topics))
    const simple = focusSession(defaultPlan(), new Map(), now)
    for (const area of plan.subjects) expect(simple.filter((q) => q.area === area)).toHaveLength(4)
    const wide = focusSession({ ...defaultPlan(), size: 12 }, new Map(), now)
    expect(new Set(wide.map((q) => q.lessonId)).size).toBe(12)
    expect(areas.length).toBe(7)
  })
  it('prioritizes overdue above unseen within a topic, and early repeats last', () => {
    const h = summarize([attempt(bank[1].id, now - DAY * 2), attempt(bank[2].id, now)])
    const set = sample(bank, 4, h, now)
    expect(set[0].id).toBe(bank[1].id)
    expect(set[3].id).toBe(bank[2].id)
  })
  it('releases fresh cases only after a day and spaces same-topic variants', () => {
    const p = defaultPlan(),
      q = studyBank.find((q) => q.lessonId === 'chem-acid')!
    const log = [attempt(q.id)]
    const h = summarize(log)
    expect(freshCases(p, h, now + DAY - 1)).toHaveLength(0)
    const fresh = freshCases(p, h, now + DAY)
    expect(fresh).toHaveLength(3)
    expect(fresh.every((c) => c.pool === 'checkpoint' && c.lessonId === q.lessonId)).toBe(true)
    const chosen = checkpointSet(fresh, 20)
    expect(chosen).toHaveLength(1)
    const next = summarize([...log, attempt(chosen[0].id, now + DAY)])
    expect(freshCases(p, next, now + DAY * 1.5)).toHaveLength(0)
    expect(freshCases(p, next, now + DAY * 2)).toHaveLength(2)
    expect(freshCases({ ...p, subjects: ['Hematology'] }, h, now + DAY)).toHaveLength(0)
    expect(lessons.every((l) => checkpoints.some((c) => c.lessonId === l.id))).toBe(true)
  })
  it('handles local dates and leap days', () => {
    const t = new Date(2028, 1, 28, 23, 59).getTime()
    expect(daysLeft('2028-03-01', t)).toBe(2)
    expect(calendarText('2028-02-29', t)).toBe('1 day to go')
    expect(calendarText('2028-02-28', t)).toBe('Exam day')
    expect(calendarText('', t)).toBe('Set exam date')
    expect(validPlan({ ...defaultPlan(), examDate: '2027-02-29' })).toBe(false)
    expect(validPlan({ ...defaultPlan(), subjects: ['Hematology'], topics: ['chem-acid'] })).toBe(false)
    expect(validPlan({ ...defaultPlan(), topics: ['chem-acid', 'chem-acid'] })).toBe(false)
  })
})

describe('Retrieval practice and arithmetic', () => {
  it('checks every generated question and range for answerability', () => {
    expect(skills.length).toBeGreaterThanOrEqual(23)
    expect(intervals.length).toBeGreaterThanOrEqual(55)
    expect(new Set(drills.map((d) => d.id)).size).toBe(drills.length)
    for (const d of drills) {
      for (let i = 0; i < 20; i++) {
        const card = exercise(d, i)
        expect(card.prompt.trim().length).toBeGreaterThan(10)
        expect(card.solution).not.toMatch(/undefined|NaN|Infinity/)
        if (!card.values) continue
        expect(matchesAnswer(card.values, card.values.map(String))).toBe(true)
        expect(matchesAnswer(card.values, [''])).toBe(false)
        expect(
          matchesAnswer(
            card.values,
            card.values.map((x) => String(x + 1)),
          ),
        ).toBe(false)
      }
    }
  })
  it('checks representative units, fractions, rounding and time conversions', () => {
    const calc = (id: string, seed = 0) => skills.find((s) => s.id === 'math-' + id)!.build(seed).answer
    expect(calc('iron')).toBe(12)
    expect(calc('clearance')).toBe(71.1)
    expect(calc('chamber')).toBe(340)
    expect(calc('mcv')).toBe(82.5)
    expect(calc('mch')).toBe(26.3)
    expect(calc('mchc')).toBe(31.8)
    expect(calc('corrected')).toBe(12.2)
    expect(calc('cci')).toBe(4500)
    expect(calc('inventory')).toBe(8)
    expect(calc('retic')).toBe(24)
    expect(calc('pool')).toBe(2.19)
    expect(calc('inheritance', 1)).toBe(75)
  })
  it('filters each study tool by topic while keeping the broader decks accessible', () => {
    const plan = { ...defaultPlan(), topics: ['chem-acid', 'heme-indices', 'blood-panels'] }
    const cards = drillSet('Concept recall', 'Focus', plan, [], now).selected
    expect(new Set(cards.map((d) => d.lessonId))).toEqual(new Set(plan.topics))
    for (const deck of decks) {
      const { group, selected } = drillSet(deck, 'Focus', plan, [], now)
      expect(selected).toEqual(group.filter((d) => plan.topics.includes(d.lessonId)))
      expect(drillSet(deck, '', plan, [], now).selected).toEqual(group)
    }
  })
  it('keeps self-assessment distinct from graded case results', () => {
    const p = defaultPlan()
    const drill = drills.find((d) => d.id === 'concept-chem-acid')!
    const log = [{ id: drill.id, at: now, success: true, unsure: true }]
    const { selected } = drillSet(decks[0], 'Due', p, log, now + DAY)
    expect(selected).toEqual([drill])
    expect(drillHistory(log).get(drill.id)?.streak).toBe(0)
    const group = drillSet(decks[0], 'Focus', p, log, now + DAY).selected
    expect(startDrills(group, 5, log, now + DAY)[0].id).toBe(drill.id)
    expect(parseProfile(JSON.stringify({ ...emptyProfile(), drills: log })).log).toHaveLength(0)
  })
  it('supports chained calculations, square root and error recovery', () => {
    const keys = (s: string) => [...s].reduce(calculate, clear).display
    expect(keys('2+3×4=')).toBe('20')
    expect(keys('2+3=×4=')).toBe('20')
    expect(keys('0.1+0.2=')).toBe('0.3')
    expect(keys('1÷0=')).toBe('Undefined')
    expect(keys('1÷0=7')).toBe('7')
    expect(keys('25√')).toBe('5')
    expect(keys('2+25√×4=')).toBe('28')
    expect(keys('5+×2=')).toBe('10')
    expect(keys('7+2±√3=')).toBe('3')
    expect(keys('38⌫')).toBe('3')
    expect(keys('3±×2=')).toBe('-6')
  })
})

describe('Defensive backup validation', () => {
  it('rejects malformed and incompatible profiles without mutating the original', () => {
    const p = withSession(createSession(bank, 'Test', 'Timed', now))
    const s = p.session!
    for (const bad of [
      null,
      { ...p, version: 2 },
      { ...p, session: { ...s, expired: 'false' } },
      { ...p, session: { ...createSession(bank, 'Test', 'Study', now), phase: 'done', finished: now } },
      { ...p, log: [attempt('unknown')] },
      { ...p, saved: ['unknown'] },
      { ...p, session: { ...s, index: 5 } },
      { ...p, session: { ...s, index: 1 } },
      { ...p, notes: { garbage: { rule: 3 } } },
      { ...p, drills: [{ id: 'bad', success: true, unsure: true, at: 20 }] },
      { ...p, plan: { ...defaultPlan(), target: 'unknown' } },
      { ...p, session: { ...s, items: [{ ...s.items[0], order: [0, 0, 1, 1] }] } },
      { ...p, session: { ...s, index: -1, phase: 'check' } },
    ]) {
      expect(() => parseProfile(JSON.stringify(bad))).toThrow()
    }
    expect(() => parseProfile('{')).toThrow()
    expect(parseProfile(JSON.stringify(p))).toEqual(p)
  })
  it('can normalize topic queries with punctuation and accents', () => {
    expect(matches('Acid–base disorders', 'acid base')).toBe(true)
    expect(normalize('Sjögren')).toBe('sjogren')
    expect(matches('β-thalassemia', 'beta thalassemia')).toBe(true)
    expect(matches('κ / λ light chains', 'kappa lambda')).toBe(true)
    expect(matches('α-globin', 'beta')).toBe(false)
    expect(byId.size).toBeGreaterThan(1500)
  })
})
