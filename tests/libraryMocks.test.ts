import { describe, it, expect } from 'vitest'
import {
  caseIndex,
  previous,
  libraryExams,
  mockExams,
  cases,
  studyBank,
  byId,
  openable,
} from '../app/core/library'
import { fingerprint, installLocalLibrary } from '../app/core/localLibrary'

// Only synthetic records. Exercise activation and withholding without shipping
// any imported question text, answers, IDs or the real archive in the tests.
describe('Textbook mock assignments', () => {
  it('uses each verified item without depending on all older form members', async () => {
    const slots = previous.forms[0].slice(0, 5).concat(previous.amtForm.slice(0, 2))
    const items = slots.map((slot, index) => ({
      id: 'LX' + String(index).padStart(20, '0'),
      slot,
      lessonId: caseIndex.get(slot)!.lessonId,
      stem: 'Synthetic prompt ' + index,
      options: ['One', 'Two', 'Three', 'Four'],
      explanation: 'Fixture explanation ' + index,
    }))
    const entries = await Promise.all(
      items.map(async (q) => ({
        digest: await fingerprint(
          new TextEncoder().encode(
            JSON.stringify([q.id, q.lessonId, q.slot, q.stem, q.options, q.explanation, []]),
          ),
        ),
        area: caseIndex.get(q.slot)!.area,
        book: 1,
        page: 6,
        keyPage: 40,
      })),
    )
    libraryExams.push(
      { target: 'ASCP', title: 'Changed', entries: entries.slice(0, 2) },
      { target: 'ASCP', title: 'Incomplete', entries: entries.slice(2, 4) },
      { target: 'ASCP', title: 'Unexpected visual', entries: entries.slice(4, 5) },
      { target: 'ASCP', title: 'Wrong pool', entries: entries.slice(5) },
      { target: 'AMT', title: 'Complete', entries: entries.slice(5) },
    )
    const publicIds = Array.from(byId.keys())
    const additions = items.filter((_, n) => n !== 3)
    additions[0].options.reverse()
    Object.assign(additions[3], { images: [{ id: 'e'.repeat(32), label: 'Case figure' }] })
    const pack = { version: 1, items: additions, figures: {} }
    expect(await installLocalLibrary(JSON.stringify(pack))).toBe(4)
    expect(mockExams.filter((f) => f.local).map((f) => f.title)).toEqual(['Complete'])
    expect(mockExams.every((f) => f.local)).toBe(true)
    expect(studyBank).toHaveLength(4)
    expect(publicIds.every((id) => !byId.has(id) && caseIndex.has(id))).toBe(true)
    for (const q of additions) {
      expect(caseIndex.get(q.id)?.local).toBe(true)
      const eligible = [1, 2, 5, 6].includes(slots.indexOf(q.slot))
      expect(cases.some((c) => c.id === q.id)).toBe(eligible)
      expect(byId.has(q.id)).toBe(eligible)
    }
    const active = items.slice(5)
    expect(openable({ mode: 'Exam', target: 'AMT', items: active })).toBe(true)
    expect(openable({ mode: 'Timed', items: active })).toBe(true)
    expect(byId.get(active[0].id)?.sources[0]).toContain('Key on PDF p. 40')
  })
})
