import { describe, it, expect } from 'vitest'
import {
  byId,
  studyBank,
  caseIndex,
  previous,
  openable,
  lessons,
  cases,
  lessonMap,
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
  lessonId: slot ? caseIndex.get(slot)!.lessonId : 'chem-glucose',
  slot,
  stem: 'Local question ' + n,
  options: ['first', 'second', 'third', 'fourth'],
  explanation: 'Local explanation',
  images: [{ id: 'f'.repeat(32), label: 'Case figure' }],
})
const fixture = {
  version: 1,
  items: [make(1), make(2, previous.forms[0][0]), make(3, previous.amtForm[0])],
  figures: {},
}

describe('Private question bank selection', () => {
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
  it('accepts bounded lesson pointers and rejects them in scored prompts', () => {
    const image = { id: 'f'.repeat(32), label: 'Case figure', pointers: [[0.3, 0.6]] }
    const bank = (pointers: number[][]) =>
      JSON.stringify({ ...fixture, figures: { 'chem-glucose': [[{ ...image, pointers }]] } })
    expect(prepareLocalLibrary(bank(image.pointers)).figures['chem-glucose'][0][0]).toEqual(image)
    for (const points of [[[1.1, 0.5]], [[0]], Array(9).fill([0.4, 0.5])])
      expect(() => prepareLocalLibrary(bank(points))).toThrow()
    expect(() =>
      prepareLocalLibrary(JSON.stringify({ ...fixture, items: [{ ...make(7), images: [image] }] })),
    ).toThrow()
  })
  it('keeps unsupported imports out of practice, review and reserved slots', async () => {
    expect(cases).toHaveLength(27)
    const old = previous.forms[0][0]
    const item = fixture.items[0]
    const bank = {
      ...fixture,
      items: [{ ...item, verified: true, approved: true }, ...fixture.items.slice(1)],
    }
    expect(await installLocalLibrary(JSON.stringify(bank))).toBe(0)
    expect(forms).toHaveLength(0)
    expect(amtForm).toHaveLength(0)
    expect([...forms.flat(), ...amtForm].some((id) => id.startsWith('LX'))).toBe(false)
    expect(byId.has(item.id)).toBe(false)
    expect(caseIndex.get(item.id)?.local).toBe(true)
    expect(() => getCase(old)).toThrow()
    expect(() => getCase(item.id)).toThrow()
    expect(() => createSession(studyBank.slice(0, 2), 'Incomplete', 'Exam', 2)).toThrow()
    const prior = {
      ...emptyProfile(),
      log: [old, item.id].map((id) => ({ id, at: 10, pick: 0, unsure: false, mode: 'Study' })),
      saved: [old, item.id],
      notes: { [item.id]: { rule: 'mine', reason: '' } },
    }
    const restored = parseProfile(JSON.stringify(prior))
    expect(restored).toEqual(prior)
    expect(progressCoverage(summarize(restored.log)).overall).toEqual({
      total: studyBank.length,
      attempted: 0,
      earlier: 1,
    })
    expect(studyBank).toHaveLength(0)
    expect(byId.size).toBe(0)
    expect(() => prepareLocalLibrary(JSON.stringify(bank), true)).not.toThrow()
    expect(() =>
      prepareLocalLibrary(JSON.stringify({ ...bank, items: [make(8, item.id)] }), true),
    ).toThrow()
  })
  it('preserves a retired deadline and original choices without exposing or regrading them', () => {
    const ids = previous.forms[0]
    const saved = {
      ...emptyProfile(),
      session: {
        mode: 'Exam',
        target: 'ASCP',
        title: 'Earlier exam',
        started: 30,
        index: 0,
        phase: 'answer',
        deadline: 30 + 9000000,
        items: ids.map((id) => ({ id, pick: 2, order: [3, 2, 0, 1] })),
      },
      read: ['chem-acid'],
      lastLesson: 'chem-acid',
      readingList: ['chem-acid'],
      reading: { 'chem-acid': 0.3 },
      drills: [
        { id: 'math-iron', at: 5, success: true, unsure: false },
        { id: 'range-sodium', at: 6, success: true, unsure: true },
      ],
    }
    const restored = parseProfile(JSON.stringify(saved))
    expect(restored).toEqual(saved)
    expect(openable(restored.session!)).toBe(false)
    expect(transition(restored, { type: 'expire' }, 99999999)).toBe(restored)
    expect(lessonMap.has('chem-acid')).toBe(false)
    expect(lessons.length).toBe(9)
  })
})
