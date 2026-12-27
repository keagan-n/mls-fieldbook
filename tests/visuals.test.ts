import { describe, expect, it } from 'vitest'
import regions from '../desktop/studyLinks.json'
import {
  byId,
  lessonMap,
  caseIndex,
  libraryExams,
  mockExams,
  previous,
  studyBank,
} from '../app/core/library'
import { checkedFigures, fingerprint, installLocalLibrary } from '../app/core/localLibrary'

describe('Illustrated study eligibility', () => {
  it('admits only the verified picture when historical cases join practice', async () => {
    const slots = previous.forms[0].slice(0, 4)
    const photo = new Uint8Array([12, 17, 29, 38])
    const digest = await fingerprint(photo)
    const items = slots.map((slot, n) => ({
      id: 'LX' + String(n + 1).padStart(20, '0'),
      slot,
      lessonId: caseIndex.get(slot)!.lessonId,
      stem: 'Sample ' + n,
      options: ['One', 'Two', 'Three', 'Four'],
      explanation: 'Local explanation',
      images: [{ id: String(n + 1).repeat(32), label: 'Case figure' }],
    }))
    const entries = await Promise.all(
      items.map(async (q) => ({
        digest: await fingerprint(
          new TextEncoder().encode(
            JSON.stringify([
              q.id,
              q.lessonId,
              q.slot,
              q.stem,
              q.options,
              q.explanation,
              q.images.map((i) => [i.id, i.label]),
            ]),
          ),
        ),
        area: caseIndex.get(q.slot)!.area,
        book: 1,
        page: 10,
        keyPage: 20,
        imageDigests: [digest],
      })),
    )
    libraryExams.push(
      { target: 'ASCP', title: 'Complete image set', entries: entries.slice(0, 1) },
      { target: 'ASCP', title: 'Damaged image', entries: entries.slice(1, 2) },
      { target: 'ASCP', title: 'Missing image', entries: entries.slice(2, 3) },
      { target: 'ASCP', title: 'Read failed', entries: entries.slice(3) },
    )
    // The old library contains crops under older topics. Verify both their
    // identity and content before displaying them with the new caption.
    const title = 'book-photometry'
    const archived = [
      { id: 'a'.repeat(32), label: 'Obsolete caption', pointers: [[0.1, 0.8]] },
      { id: 'b'.repeat(32), label: 'Misplaced image' },
    ]
    for (const im of archived) {
      regions.push({
        ...regions[0],
        lessonId: title,
        section: 1,
        label: 'Reviewed label for ' + im.id[0],
        pointers: [[0.6, 0.5]],
        archive: { lookup: await fingerprint(new TextEncoder().encode(im.id)), digest },
      })
    }
    const figures = { [title]: [archived] }
    await installLocalLibrary(JSON.stringify({ version: 1, items, figures }), async (id) => {
      if (id.startsWith('b')) return new Uint8Array([99])
      if (id.startsWith('4')) throw Error('Read failed')
      return id.startsWith('3') ? null : id.startsWith('2') ? new Uint8Array([1]) : photo
    })
    const lesson = lessonMap.get(title)!
    expect(lesson.images?.[0]).toEqual([])
    expect(lesson.images?.[1]).toEqual([
      { id: archived[0].id, label: 'Reviewed label for a', pointers: [[0.6, 0.5]] },
    ])
    expect(checkedFigures.get(archived[0].id)).toEqual(photo)
    expect(checkedFigures.has(archived[1].id)).toBe(false)
    expect(mockExams.map((f) => f.title)).toEqual(['Complete image set'])
    expect(studyBank).toHaveLength(1)
    expect(byId.get(items[0].id)?.images).toEqual(items[0].images)
    expect(checkedFigures.get(items[0].images[0].id)).toEqual(photo)
    expect(items.slice(1).every((q) => !byId.has(q.id))).toBe(true)
  })
})
