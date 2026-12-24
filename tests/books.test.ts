import { describe, expect, it } from 'vitest'
import { caseIndex, topicIndex } from '../app/core/library'
import { bocSets, harrSets, type Region } from '../app/features/books/pages'
import atlas from '../app/features/books/atlas.json'
import { identify } from '../app/features/books/originals'
import links from '../app/features/books/readingPages.json'

function valid(b: Region, pages: number, width: number, height: number) {
  return (
    Number.isInteger(b.page) &&
    b.page > 0 &&
    b.page <= pages &&
    b.x >= 0 &&
    b.y >= 0 &&
    b.width > 0 &&
    b.height > 0 &&
    b.x + b.width <= width &&
    b.y + b.height <= height
  )
}

describe('Local PDF references', () => {
  it('indexes all numbered positions and separates questions from review', () => {
    const sets = bocSets('')
    expect(sets.map((s) => s.count)).toEqual([438, 376, 256, 320, 194, 386, 323, 269])
    expect(bocSets('Lab operations')[0].title).toBe('Laboratory operations')
    let held = 0
    let following = 0
    for (const s of sets) {
      for (let i = 1; i <= s.count; i++) {
        const v = s.locate(i)
        const parts = [
          v.prompt,
          v.answer,
          ...(v.continuation ?? []),
          ...(v.answerContinuation ?? []),
          v.answerFigure,
          v.questionFigure,
        ]
        expect(parts.every((b) => !b || valid(b, 730, 612, 792))).toBe(true)
        expect(v.prompt.page).toBeLessThan(v.answer.page)
        if (v.unavailable) held++
        following += (v.continuation?.length ?? 0) + (v.answerContinuation?.length ?? 0)
        if (i === s.count) continue
        const next = s.locate(i + 1)
        for (const kind of ['prompt', 'answer'] as const) {
          const r = v[kind]
          if (r.page === next[kind].page) expect(r.y + r.height).toBeLessThanOrEqual(next[kind].y)
        }
      }
    }
    expect(held).toBe(6)
    expect(following).toBe(24)
    expect(sets[0].locate(5).continuation).toBeUndefined()
    expect(sets[5].locate(33).unavailable).toBe(true)
  })
  it('keeps the plate answer column outside the question and the mock key on a separate page', () => {
    const [plates, mock] = harrSets('')
    expect(plates.locate(58).unavailable).toBe(true)
    for (let i = 1; i <= 60; i++) {
      const v = plates.locate(i)
      expect(v.images).toHaveLength(i === 47 ? 2 : 1)
      expect([v.prompt, v.answer, ...v.images!].every((b) => valid(b, 301, 800, 600))).toBe(true)
      expect(v.prompt.x + v.prompt.width).toBeLessThan(v.answer.x)
    }
    expect(mock.mock).toBe(true)
    for (let i = 1; i <= 100; i++) {
      const v = mock.locate(i)
      expect(v.prompt.page).toBeLessThan(v.answer.page)
      expect(v.answer.page).toBe(294)
    }
  })
  it('has valid page and item references, with no direct jump to a held item', () => {
    const sets = bocSets('')
    for (const [k, v] of Object.entries(links)) {
      expect(caseIndex.has(k) || topicIndex.has(k)).toBe(true)
      if ('boc' in v) {
        const s = sets[v.boc.chapter - 1]
        expect(v.boc.item).toBeGreaterThan(0)
        expect(v.boc.item).toBeLessThanOrEqual(s.count)
        expect(s.locate(v.boc.item).unavailable).toBe(false)
      }
      if ('harr' in v) {
        const h = v.harr
        if ('page' in h) expect(h.page > 0 && 9 + Math.floor(h.page / 2) <= 301).toBe(true)
        if ('plate' in h) expect(h.plate > 0 && h.plate <= 60 && h.plate !== 58).toBe(true)
      }
      if ('rodak' in v) expect(v.rodak > 0 && v.rodak <= 917).toBe(true)
      if ('bottomLine' in v) expect(v.bottomLine > 0 && v.bottomLine <= 284).toBe(true)
      if ('bailey' in v) expect(v.bailey > 0 && v.bailey <= 1137).toBe(true)
    }
  })
  it('rejects a different file before matching any placements', async () => {
    expect(await identify(new ArrayBuffer(16))).toBeUndefined()
  })
  it('places each checked view inside its original page', () => {
    const fields = Object.values(atlas)
    expect(fields.length).toBe(121)
    expect(fields.every((f) => valid(f.box, 917, 612, 783) && f.label.length > 0)).toBe(true)
  })
})
