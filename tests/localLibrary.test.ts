import { describe, it, expect } from 'vitest'
import {
  byId,
  studyBank,
  checkpoints,
  amtForm,
  forms,
  getCase,
  progressCoverage,
} from '../app/core/library'
import { prepareLocalLibrary, installLocalLibrary } from '../app/core/localLibrary'
import { emptyProfile } from '../app/core/profile'
import { summarize } from '../app/core/schedule'
import { parseProfile } from '../app/core/validateProfile'
import { createSession, transition } from '../app/core/study'

const make = (n: number, slot?: string) => ({
  id: 'LX' + String(n).padStart(20, '0'),
  lessonId: slot ? getCase(slot).lessonId : 'chem-glucose',
  slot,
  stem: 'Local question ' + n,
  options: ['first', 'second', 'third', 'fourth'],
  explanation: 'Local explanation',
  images: [{ id: 'f'.repeat(32), label: 'Case figure' }],
})
const fixture = { version: 1, items: [make(1), make(2, forms[0][0]), make(3, amtForm[0])], figures: {} }

describe('Private additions to the standard bank', () => {
  it('rejects inconsistent sets without installing any part', () => {
    for (const row of [
      make(1),
      { ...make(9), options: ['a', 'a', 'a', 'a'] },
      { ...make(9), lessonId: 'missing' },
      make(9, studyBank[0].id),
      { ...make(9), images: [{ id: '../x', label: 'Plate' }] },
      { ...make(9), images: [{ id: 'f'.repeat(32), label: 'answer' }] },
    ]) {
      expect(() =>
        prepareLocalLibrary(JSON.stringify({ ...fixture, items: [...fixture.items, row] })),
      ).toThrow()
    }
    expect(byId.has(make(1).id)).toBe(false)
  })
  it('counts only active exam slots and keeps earlier attempts separate after restore', () => {
    const old = forms[0][1]
    const area = getCase(old).area
    const items = [make(10, old), make(11, amtForm[1])]
    const total = studyBank.length + checkpoints.length + forms.flat().length + amtForm.length
    const subjectTotal = [
      ...studyBank,
      ...checkpoints,
      ...forms.flat().map(getCase),
      ...amtForm.map(getCase),
    ].filter((q) => q.area === area).length
    const profile = emptyProfile()
    const attempt = { id: old, pick: 0, at: 10, mode: 'Exam' as const, unsure: false }
    profile.log.push(attempt, { ...attempt, at: 20 })
    const saved = JSON.stringify(profile)
    installLocalLibrary(JSON.stringify({ ...fixture, items }))
    const restored = parseProfile(saved)
    const before = progressCoverage(summarize(restored.log))
    expect(before.overall).toEqual({ total, attempted: 0, earlier: 1 })
    expect(before.subjects.get(area)).toEqual({ total: subjectTotal, attempted: 0, earlier: 1 })
    restored.log.push({ ...attempt, id: items[0].id, at: 30 })
    const after = progressCoverage(summarize(restored.log))
    expect(after.overall).toEqual({ total, attempted: 1, earlier: 1 })
    expect(after.subjects.get(area)).toEqual({ total: subjectTotal, attempted: 1, earlier: 1 })
  })
  it('keeps legacy IDs, form sizes, area counts, saved answers and the regular review timing', () => {
    const old = fixture.items[1].slot!
    const amt = getCase(amtForm[0]).amtArea
    installLocalLibrary(JSON.stringify(fixture))
    expect(getCase(old).pool).toBe('exam')
    expect(forms.flat()).toHaveLength(300)
    expect(amtForm).toHaveLength(210)
    expect(getCase(amtForm[0]).amtArea).toBe(amt)
    expect(forms[0][0]).toBe(make(2).id)
    // A replacement can only target a slot that also exists at cold startup.
    const nested = { ...fixture, items: [...fixture.items, make(99, forms[0][0])] }
    expect(() => prepareLocalLibrary(JSON.stringify(nested), true)).toThrow()
    expect(() => prepareLocalLibrary(JSON.stringify(fixture), true)).not.toThrow()
    expect(studyBank.some((q) => q.id === make(1).id)).toBe(true)
    expect(studyBank.some((q) => q.id === make(2).id)).toBe(false)
    const start = {
      ...emptyProfile(),
      session: createSession(forms[0].map(getCase), 'ASCP practice exam 1', 'Exam', 30),
    }
    const answered = transition(start, { type: 'pick', choice: 0 }, 40)
    const saved = JSON.stringify(transition(answered, { type: 'advance' }, 50))
    expect(saved).not.toContain('Local explanation')
    expect(saved).not.toContain('Local question')
    expect(saved).not.toContain('f'.repeat(32))
    const restored = parseProfile(saved)
    expect(restored.log).toHaveLength(0)
    expect(restored.session?.items[0].pick).toBe(0)
    expect(restored.session?.deadline).toBe(30 + 9000000)
    expect(restored.session?.phase).toBe('answer')
  })
})
