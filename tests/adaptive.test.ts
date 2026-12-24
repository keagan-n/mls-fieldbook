import './syntheticCatalog'
import { describe, it, expect } from 'vitest'
import { forms, areas, getCase, studyBank, lessons } from '../app/core/library'
import { defaultPlan } from '../app/core/plan'
import { DAY } from '../app/core/schedule'
import { checked, createSession, transition } from '../app/core/study'
import { emptyProfile, type Profile } from '../app/core/profile'
import {
  changeSections,
  continuePractice,
  endLessonPractice,
  lessonStep,
  lessonsFor,
  nextLesson,
  startPractice,
  suggestedLesson,
  weakTopics,
} from '../app/core/adaptive'
import { parseProfile } from '../app/core/validateProfile'

const now = Date.UTC(2026, 11, 20)
const chosen = defaultPlan().subjects
const active = (p: Profile) => p.session!.items[p.session!.index]
const restored = (p: Profile) => parseProfile(JSON.stringify(p))
const check = (p: Profile, n = 0, unsure = false, at = now) => {
  let v = transition(p, { type: 'pick', choice: n }, at)
  if (unsure) v = transition(v, { type: 'unsure' }, at)
  return transition(v, { type: 'advance' }, at)
}

describe('Long study sessions', () => {
  it('works past the end of a small bank, saves exact answers, and never uses a timed form', () => {
    const subject = 'Urinalysis'
    const available = studyBank.filter((q) => q.area === subject).length
    let p = startPractice(emptyProfile(), [subject], now)
    const ids = new Set<string>()
    for (let i = 0; i < 225; i++) {
      const q = getCase(active(p).id)
      expect(q.area).toBe(subject)
      expect(q.pool).toBe('study')
      if (i < available) expect(ids.has(q.id)).toBe(false)
      ids.add(q.id)
      const finished = check(p, i % 4, i % 15 === 0, now + i * 1000)
      expect(checked(finished.session!)).toBe(i + 1)
      expect(transition(finished, { type: 'advance' })).toBe(finished)
      if (i === 95) expect(restored(finished).session?.phase).toBe('feedback')
      p = continuePractice(finished, now + i * 1000 + 50)
      if (i === 111) p = restored(p)
      expect(active(p).id).not.toBe(q.id)
    }
    expect(ids.size).toBe(available)
    p = transition(p, { type: 'pick', choice: 2 })
    p = restored(transition(p, { type: 'finish' }, now + 300000))
    expect(p.recent[0].items).toHaveLength(225)
    expect(p.log).toHaveLength(225)
    expect(p.session?.phase).toBe('done')
  })
  it('starts with the selected subjects, then responds to misses with new cases on the same topic after a gap', () => {
    let p = startPractice(emptyProfile(), chosen, now)
    const first = getCase(active(p).id)
    expect(first.level).toBe('Application')
    for (let i = 0; i < 4; i++) p = continuePractice(check(p, i === 0 ? 1 : 0), now)
    const session = p.session!
    expect(new Set(session.items.slice(0, 3).map((i) => getCase(i.id).area)).size).toBe(3)
    expect(session.items.slice(1, 4).some((i) => getCase(i.id).lessonId === first.lessonId)).toBe(false)
    expect(active(p).reason).toBe('Topic review')
    expect(getCase(active(p).id)).toMatchObject({ lessonId: first.lessonId, level: 'Foundation' })
    expect(active(p).id).not.toBe(first.id)
    expect(weakTopics(p)[0]).toMatchObject({ lesson: { id: first.lessonId }, missed: 1 })
    expect(suggestedLesson(p, chosen).id).toBe(first.lessonId)
  })
  it('reacts to a low-confidence correct answer without changing the grade', () => {
    let p = startPractice(emptyProfile(), ['Hematology'], now)
    p = check(p, 0, true)
    expect(weakTopics(p)[0].unsure).toBe(1)
    expect(p.log[0].pick).toBe(0)
    p = continuePractice(p, now)
    expect(getCase(active(p).id).level).toBe('Foundation')
  })
  it('nudges difficulty forward after a confident answer, then provides targeted lesson practice', () => {
    let p = startPractice(emptyProfile(), ['Blood banking'], now)
    p = continuePractice(check(p), now)
    expect(getCase(active(p).id).level).toBe('Challenge')
    p = continuePractice(check(p), now, 'blood-rh')
    for (let i = 1; i <= 3; i++) {
      const f = check(p)
      expect(getCase(active(f).id).lessonId).toBe('blood-rh')
      expect(lessonStep(f.session!)).toEqual({ id: 'blood-rh', used: i, complete: i === 3 })
      p = continuePractice(restored(f), now)
    }
    expect(lessonStep(p.session!)).toBeUndefined()
    expect(p.log).toHaveLength(5)
    expect(checked(p.session!)).toBe(5)
  })
  it('honors section changes without losing an answer or a completed case', () => {
    const start = startPractice(emptyProfile(), ['Hematology'], now)
    expect(changeSections(start, [], now)).toBe(start)
    const changed = restored(changeSections(start, ['Chemistry'], now))
    expect(getCase(active(changed).id).area).toBe('Chemistry')
    expect(changed.plan?.subjects).toEqual(['Chemistry'])
    const chosen = transition(changed, { type: 'pick', choice: 2 }, now)
    const edited = restored(changeSections(chosen, ['Blood banking'], now))
    expect(active(edited)).toEqual(active(chosen))
    const feedback = transition(edited, { type: 'advance' }, now)
    const p = restored(changeSections(feedback, ['Urinalysis'], now))
    expect(p.session?.phase).toBe('feedback')
    expect(p.log).toEqual(feedback.log)
    expect(active(p).pick).toBe(2)
    expect(getCase(active(continuePractice(p, now)).id).area).toBe('Urinalysis')
  })
  it('returns due questions to the same continuous session after a day away', () => {
    let p = startPractice(emptyProfile(), chosen, now)
    for (let i = 0; i < 6; i++) p = check(i === 0 ? p : continuePractice(p, now), 0, false, now)
    expect(active(continuePractice(p, now + DAY - 1)).reason).toBe('New case')
    const next = continuePractice(restored(p), now + DAY)
    expect(active(next).reason).toBe('Due review')
    expect(p.log.map((a) => a.id)).toContain(active(next).id)
  })
  it('adds delayed checks only after a day, keeping them separate from the ordinary item path', () => {
    let p = startPractice(emptyProfile(), chosen, now)
    for (let i = 0; i < 18; i++) p = continuePractice(check(p), now)
    expect(p.session?.items.every((i) => getCase(i.id).pool === 'study')).toBe(true)
    const old = p
    for (let i = 0; i < 10; i++) p = continuePractice(check(p, 0, false, now + DAY), now + DAY)
    const delayed = p.session!.items.filter((i) => getCase(i.id).pool === 'checkpoint')
    expect(delayed.length).toBeGreaterThanOrEqual(1)
    expect(
      delayed.every(
        (i) =>
          i.reason === 'Delayed check' &&
          old.log.some((a) => getCase(a.id).lessonId === getCase(i.id).lessonId),
      ),
    ).toBe(true)
  })
  it('uses all seven sections, gives repeated trouble more turns, and keeps bringing in unseen cases', () => {
    let p = startPractice(emptyProfile(), areas, now)
    for (let i = 0; i < 125; i++) {
      const item = getCase(active(p).id)
      p = continuePractice(check(p, item.area === 'Chemistry' ? 2 : 0), now)
    }
    const counts = areas.map((area) => p.log.filter((a) => getCase(a.id).area === area).length)
    expect(Math.min(...counts)).toBeGreaterThan(3)
    expect(counts[0]).toBeGreaterThan(counts[1])
    expect(new Set(p.log.map((a) => a.id)).size).toBe(125)
  })
  it('resumes an interrupted prediction without revealing an uncommitted answer', () => {
    let p = startPractice({ ...emptyProfile(), recallFirst: true }, chosen, now)
    expect(active(p).revealed).toBe(false)
    expect(continuePractice(p, now)).toBe(p)
    expect(transition(p, { type: 'finish' }).session).toBeUndefined()
    p = transition(p, { type: 'reveal' })
    p = restored(transition(p, { type: 'pick', choice: 1 }))
    expect(active(p).pick).toBe(1)
    expect(continuePractice(p, now, 'chem-acid')).toBe(p)
    expect(transition(p, { type: 'finish' }).log).toHaveLength(0)
    const answered = transition(p, { type: 'advance' })
    const ended = transition(answered, { type: 'finish' })
    expect(ended.recent[0].items).toHaveLength(1)
    expect(ended.log).toHaveLength(1)
  })
  it('uses matching lessons across sections and protects a saved stream from invalid input', () => {
    const chapters = lessonsFor(chosen)
    expect(chapters).toHaveLength(lessons.filter((l) => chosen.includes(l.area)).length)
    expect(chapters.length).toBeGreaterThanOrEqual(75)
    const lastChem = chapters.filter((l) => l.area === 'Chemistry').at(-1)!
    expect(nextLesson(lastChem.id, chosen)?.area).toBe('Hematology')
    expect(nextLesson(chapters.at(-1)!.id, chosen)).toBeUndefined()
    expect(lessonsFor(areas)).toHaveLength(lessons.length)
    const p = startPractice(emptyProfile(), chosen, now)
    for (const stream of [
      { subjects: [] },
      { subjects: ['bad'] },
      { subjects: chosen, lessonId: 'bad', lessonStart: 0 },
    ]) {
      expect(() => restored({ ...p, session: { ...p.session!, stream } })).toThrow()
    }
    expect(() => restored({ ...p, reading: { 'chem-acid': 1.5 } })).toThrow()
    expect(() => restored({ ...p, recallFirst: 'true' as unknown as boolean })).toThrow()
    expect(
      weakTopics({
        ...p,
        drills: [{ id: 'concept-chem-acid', at: now, success: false, unsure: false }],
      })[0].exercises,
    ).toBe(1)
  })
})

describe('Optional topic selection', () => {
  const ids = ['blood-panels', 'chem-acid', 'heme-indices']
  const focused = (topics = ids) => changeSections(emptyProfile(), chosen, now, topics)
  it('remembers reading order across sections and stays within the list when resuming', () => {
    const p = restored(focused())
    expect(p.plan?.topics).toEqual(ids)
    expect(lessonsFor(chosen, ids).map((l) => l.id)).toEqual(ids)
    expect(suggestedLesson({ ...p, lastLesson: 'blood-rh' }, chosen, ids).id).toBe(ids[0])
    expect(suggestedLesson({ ...p, lastLesson: ids[2] }, chosen, ids).id).toBe(ids[2])
    expect(nextLesson(ids[0], chosen, ids)?.id).toBe(ids[1])
    expect(nextLesson(ids[2], chosen, ids)).toBeUndefined()
  })
  it('keeps a multi-day session inside the list as cases repeat and reviews become due', () => {
    for (const topics of [ids, [ids[1]]]) {
      let p = startPractice(focused(topics), chosen, now)
      const seen = new Set<string>()
      for (let i = 0; i < 100; i++) {
        const q = getCase(active(p).id)
        expect(['study', 'checkpoint']).toContain(q.pool)
        expect(topics).toContain(q.lessonId)
        seen.add(q.lessonId)
        const at = now + Math.floor(i / 25) * 2 * DAY + i * 3000
        p = continuePractice(check(p, i % 3, i % 9 === 0, at), at + 100)
        if (i % 13 === 0) p = restored(p)
        expect(active(p).id).not.toBe(q.id)
      }
      expect(seen).toEqual(new Set(topics))
      expect(p.log).toHaveLength(100)
    }
  })
  it('offers a fresh delayed check when returning to one topic after a full day', () => {
    const p = check(startPractice(focused(['chem-acid']), chosen, now))
    expect(getCase(active(continuePractice(p, now + DAY - 1)).id).pool).toBe('study')
    const next = continuePractice(restored(p), now + DAY)
    expect(getCase(active(next).id)).toMatchObject({ pool: 'checkpoint', lessonId: 'chem-acid' })
    expect(active(next).reason).toBe('Delayed check')
    const finished = check(next, 0, false, now + DAY)
    expect(getCase(active(continuePractice(finished, now + DAY + 10)).id).pool).toBe('study')
    expect(
      getCase(
        active(startPractice(transition(p, { type: 'finish' }, now), chosen, now + DAY, 'chem-acid')).id,
      ).pool,
    ).toBe('study')
  })
  it('allows an explicit three-case detour and then resumes the saved selection', () => {
    let p = startPractice(focused(), chosen, now, 'blood-rh')
    for (let i = 0; i < 3; i++) {
      expect(getCase(active(p).id).lessonId).toBe('blood-rh')
      p = continuePractice(restored(check(p, 2)), now)
    }
    expect(p.session!.stream?.lessonId).toBeUndefined()
    expect(p.session!.stream?.topics).toEqual(ids)
    expect(ids).toContain(getCase(active(p).id).lessonId)
  })
  it('ends a new lesson before its first check without recording an attempt or result', () => {
    const start = startPractice(focused(), chosen, now, 'blood-rh')
    const picked = transition(start, { type: 'pick', choice: 0 }, now)
    for (const p of [start, picked]) {
      const ended = restored(endLessonPractice(p, now + 50))
      expect(ended.session).toBeUndefined()
      expect(ended.plan).toEqual(p.plan)
      expect(ended.log).toEqual([])
      expect(ended.recent).toEqual([])
    }
  })
  it('keeps checked lesson work once, even after switching lessons or making another choice', () => {
    const start = startPractice(focused(), chosen, now, 'blood-rh')
    const feedback = check(start, 1, true)
    const next = continuePractice(feedback, now + 5, 'chem-acid')
    const picked = transition(next, { type: 'pick', choice: 0 }, now + 10)
    for (const p of [feedback, picked]) {
      const ended = restored(endLessonPractice(p, now + 50))
      expect(ended.log).toEqual(feedback.log)
      expect(ended.session).toMatchObject({
        phase: 'done',
        finished: now + 50,
        items: feedback.session!.items,
      })
      expect(ended.recent).toEqual([ended.session])
      expect(endLessonPractice(ended, now + 100)).toBe(ended)
    }
  })
  it('pauses an earlier practice stream in its original scope with a fresh unanswered case', () => {
    const scope = focused(['chem-acid'])
    const prior = check(startPractice(scope, chosen, now))
    const lesson = continuePractice(prior, now + 5, 'blood-rh')
    const feedback = check(lesson, 2, true, now + 10)
    const next = continuePractice(feedback, now + 15)
    const picked = transition(next, { type: 'pick', choice: 0 }, now + 20)
    for (const p of [lesson, feedback, picked]) {
      const ended = restored(endLessonPractice(restored(p), now + 50))
      expect(ended.plan).toEqual(scope.plan)
      expect(ended.log).toEqual(p.log)
      expect(ended.recent).toEqual([])
      expect(ended.session!.stream).toEqual(prior.session!.stream)
      expect(ended.session!.phase).toBe('answer')
      expect(ended.session!.items.slice(0, -1)).toEqual(p.session!.items.slice(0, checked(p.session!)))
      expect(active(ended).pick).toBeUndefined()
      expect(getCase(active(ended).id).lessonId).toBe('chem-acid')
      expect(endLessonPractice(ended, now + 100)).toBe(ended)
    }
  })
  it('leaves ordinary practice, custom sets and timed sessions alone', () => {
    const p = startPractice(focused(), chosen, now)
    expect(endLessonPractice(p, now)).toBe(p)
    for (const mode of ['Study', 'Timed', 'Exam'] as const) {
      const set = {
        ...emptyProfile(),
        session: createSession(
          mode === 'Exam' ? forms[0].map(getCase) : studyBank.slice(0, 2),
          'Set',
          mode,
          now,
        ),
      }
      expect(endLessonPractice(set, now + DAY)).toBe(set)
    }
  })
  it('replaces only untouched questions when narrowing focus and keeps feedback on reset', () => {
    const p = startPractice(focused([ids[0]]), chosen, now)
    const v = restored(changeSections(p, chosen, now, [ids[1]]))
    expect(getCase(active(v).id).lessonId).toBe(ids[1])
    const picked = transition(v, { type: 'pick', choice: 1 }, now)
    const changed = restored(changeSections(picked, chosen, now, [ids[2]]))
    expect(active(changed)).toEqual(active(picked))
    const next = continuePractice(transition(changed, { type: 'advance' }, now), now)
    expect(getCase(active(next).id).lessonId).toBe(ids[2])
    const graded = check(next)
    const normal = restored(changeSections(graded, chosen, now))
    expect(normal.plan?.topics).toEqual([])
    expect(normal.plan?.subjects).toEqual(chosen)
    expect(normal.session!.stream?.topics).toBeUndefined()
    expect(normal.session!.phase).toBe('feedback')
    expect(normal.log).toEqual(graded.log)
  })
  it('rejects duplicate, invalid and out-of-section topics in a backup or live edit', () => {
    const subjects = ['Chemistry']
    const p = startPractice(emptyProfile(), subjects, now)
    for (const topics of [['chem-acid', 'chem-acid'], ['invalid-id'], ['blood-rh']]) {
      expect(changeSections(p, subjects, now, topics)).toBe(p)
      expect(() =>
        restored({ ...p, session: { ...p.session!, stream: { subjects, topics } } }),
      ).toThrow()
    }
    expect(restored(p).session?.stream).toEqual({ subjects })
  })
})
