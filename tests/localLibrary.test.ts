import { describe, it, expect } from 'vitest'
import { byId, studyBank, amtForm, forms, getCase } from '../app/core/library'
import { prepareLocalLibrary, installLocalLibrary } from '../app/core/localLibrary'
import { emptyProfile } from '../app/core/profile'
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
  it('keeps legacy IDs, form sizes, area counts, saved answers and the regular review timing', () => {
    const old = fixture.items[1].slot!
    const amt = getCase(amtForm[0]).amtArea
    installLocalLibrary(JSON.stringify(fixture))
    expect(getCase(old).pool).toBe('exam')
    expect(forms.flat()).toHaveLength(300)
    expect(amtForm).toHaveLength(210)
    expect(getCase(amtForm[0]).amtArea).toBe(amt)
    expect(forms[0][0]).toBe(make(2).id)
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
