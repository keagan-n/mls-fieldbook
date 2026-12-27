import { describe, expect, it } from 'vitest'
import {
  caseIndex,
  byId,
  getCase,
  mockExams,
  openable,
  practiceTopics,
  studyBank,
  cases,
  previous,
  progressCoverage,
  secondsPerCase,
} from '../app/core/library'
import { createSession, transition, correct } from '../app/core/study'
import { emptyProfile, type Profile } from '../app/core/profile'
import { parseProfile } from '../app/core/validateProfile'
import { focusSet, defaultPlan } from '../app/core/plan'
import { summarize } from '../app/core/schedule'
import { weakTopics } from '../app/core/adaptive'

describe('Textbook mock exams', () => {
  it('migrates former public forms to study without reactivating retired slots', () => {
    expect(mockExams.map((f) => f.target)).toEqual(['ASCP', 'AMT'])
    const ids = mockExams.flatMap((f) => f.ids)
    expect(new Set(ids).size).toBe(24)
    expect(studyBank.length).toBe(51)
    expect(practiceTopics().size).toBe(9)
    const focus = focusSet(defaultPlan(), new Map(), 0)
    for (const id of ids) {
      expect(byId.has(id)).toBe(true)
      expect(caseIndex.has(id)).toBe(true)
      expect(cases.some((c) => c.id === id)).toBe(true)
      expect(focus.selected.some((c) => c.id === id)).toBe(
        defaultPlan().subjects.includes(getCase(id).area),
      )
      expect(() => createSession([getCase(id)], 'Migrated', 'Study', 1)).not.toThrow()
      expect(() => createSession([getCase(id)], 'Migrated', 'Timed', 1)).not.toThrow()
    }
    expect(openable({ mode: 'Exam', items: previous.forms[0].map((id) => ({ id })) })).toBe(false)
  })
  for (const target of ['ASCP', 'AMT'] as const) {
    it('restores, revises and submits only a complete ' + target + ' form', () => {
      const f = mockExams.find((item) => item.target === target)!
      const group = f.ids.map(getCase)
      const session = createSession(group, f.title, 'Exam', 100)
      expect(session.items).toHaveLength(12)
      expect(session.deadline).toBe(100 + 12000 * secondsPerCase(target))
      expect(session.target).toBe(target)
      expect(openable({ ...session, target: target === 'ASCP' ? 'AMT' : 'ASCP' })).toBe(false)
      expect(openable({ ...session, items: session.items.map(() => session.items[0]) })).toBe(false)
      expect(() => createSession(group.slice(1), f.title, 'Exam', 100)).toThrow()
      expect(() => createSession([...group.slice(1), studyBank[0]], f.title, 'Exam', 100)).toThrow()
      let p: Profile = { ...emptyProfile(), session }
      for (let i = 0; i < group.length; i++) {
        p = transition(p, { type: 'pick', choice: i % 2 }, 200 + i * 2)
        p = transition(p, { type: 'advance' }, 201 + i * 2)
        expect(p.log).toEqual([])
        expect(p.session?.phase).not.toBe('feedback')
        expect(parseProfile(JSON.stringify(p))).toEqual(p)
      }
      expect(p.session?.phase).toBe('check')
      p = transition(p, { type: 'revisit', index: 1 }, 400)
      p = transition(p, { type: 'pick', choice: 0 }, 401)
      p = transition(p, { type: 'advance' }, 402)
      p = transition(p, { type: 'submit' }, 403)
      expect(correct(p.session!)).toBe(7)
      expect(p.log.length).toBe(group.length)
      expect(weakTopics(p)).toHaveLength(0)
      expect(progressCoverage(summarize(p.log)).overall).toEqual({ total: 51, attempted: 0, earlier: 0 })
      expect(transition(p, { type: 'submit' }, 404)).toBe(p)
      expect(openable(p.recent[0])).toBe(true)
      expect(parseProfile(JSON.stringify(p))).toEqual(p)
      const late = transition(
        { ...emptyProfile(), session },
        { type: 'pick', choice: 0 },
        session.deadline! + 1,
      )
      expect(late.session?.finished).toBe(session.deadline)
      expect(late.session?.expired).toBe(true)
      expect(late.log).toHaveLength(0)
    })
  }
})
