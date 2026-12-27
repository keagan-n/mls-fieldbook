import { describe, expect, it } from 'vitest'
import { caseIndex, studyBank, getCase, mockExams, progressCoverage } from '../app/core/library'
import { defaultPlan, planFor, savePlan, priorityWeight } from '../app/core/plan'
import { parseProfile } from '../app/core/validateProfile'
import { emptyProfile } from '../app/core/profile'
import { summarize } from '../app/core/schedule'
import { createSession } from '../app/core/study'
describe('Study by credential', () => {
  it('makes former questions available once and keeps historic scores out of new work', () => {
    const ids = mockExams.flatMap((f) => f.ids)
    expect(studyBank.length).toBe(51)
    expect(new Set(studyBank.map((q) => q.id)).size).toBe(51)
    for (const id of ids) {
      expect(caseIndex.get(id)?.pool).toBe('study')
      expect(createSession([getCase(id)], 'One', 'Study', 3).items[0].id).toBe(id)
    }
    const old = { id: ids[0], mode: 'Exam' as const, at: 1, pick: 2, unsure: false }
    const current = { ...old, mode: 'Study' as const, at: 3, pick: 0 }
    const h = summarize([old, current])
    expect(h.get(old.id)?.first).toEqual(current)
    expect(progressCoverage(h).overall.attempted).toBe(1)
  })
  it('round trips independent dates and selections from a version 1 plan', () => {
    const initial = {
      ...emptyProfile(),
      plan: { ...defaultPlan(), examDate: '2027-02-18', subjects: ['Chemistry'] },
    }
    const legacy = { ...initial, plan: { ...initial.plan, target: undefined } }
    expect(planFor(legacy, 'ASCP')).toEqual(initial.plan)
    const other = planFor(initial, 'AMT')
    expect(other.examDate).toBe('')
    expect(other.subjects).toContain('Lab operations')
    const changed = { ...other, examDate: '2027-04-30', subjects: ['Hematology'] }
    const switched = savePlan(initial, changed)
    const read = parseProfile(JSON.stringify(switched))
    expect(read.plan).toEqual(changed)
    expect(planFor(read, 'ASCP')).toEqual(initial.plan)
    const returned = savePlan(read, initial.plan)
    expect(planFor(returned, 'AMT')).toEqual(changed)
    expect(() =>
      parseProfile(
        JSON.stringify({ ...returned, alternatePlan: { ...changed, subjects: ['Unknown'] } }),
      ),
    ).toThrow()
    expect(priorityWeight('AMT', 'Lab operations')).toBe(30)
    expect(priorityWeight('AMT', 'Hematology')).toBe(47)
    expect(priorityWeight('AMT', 'Blood banking')).toBe(39)
    expect(priorityWeight('ASCP', 'Lab operations')).toBeLessThan(priorityWeight('ASCP', 'Chemistry'))
  })
})
