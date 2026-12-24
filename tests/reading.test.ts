import './syntheticCatalog'
import { describe, expect, it } from 'vitest'
import {
  addLessons,
  followingLesson,
  moveLesson,
  readingProgress,
  removeLesson,
} from '../app/core/reading'
import { changeSections, startPractice } from '../app/core/adaptive'
import { emptyProfile } from '../app/core/profile'
import { transition } from '../app/core/study'
import { parseProfile } from '../app/core/validateProfile'
import { lessons } from '../app/core/library'
import { searchLessons } from '../app/core/search'

describe('Reading list', () => {
  const ids = ['chem-acid', 'heme-indices', 'blood-panels']
  const plan = changeSections(emptyProfile(), ['Chemistry'], 10, ['chem-acid'])
  const ongoing = transition(startPractice(plan, ['Chemistry'], 11), { type: 'pick', choice: 2 }, 12)
  it('keeps question state and scope intact through edits across subjects', () => {
    const listed = addLessons(ongoing, [...ids, ids[0], 'invalid'])
    expect(listed.readingList).toEqual(ids)
    const moved = moveLesson(listed, ids[1], -1)
    expect(moved.readingList).toEqual([ids[1], ids[0], ids[2]])
    expect(listed.readingList).toEqual(ids)
    expect(moveLesson(moved, ids[1], -1)).toBe(moved)
    expect(moveLesson(moved, ids[2], 1)).toBe(moved)
    expect(moveLesson(moved, 'not-there', 1)).toBe(moved)
    const updated = removeLesson(moved, ids[0])
    expect(updated.readingList).toEqual([ids[1], ids[2]])
    expect(updated.plan).toBe(ongoing.plan)
    expect(updated.session).toBe(ongoing.session)
    expect(updated.read).toEqual([])
    expect(updated.log).toEqual([])
    expect(parseProfile(JSON.stringify(updated))).toEqual(updated)
  })
  it('continues at an unfinished lesson, honors manual order and preserves reading history', () => {
    const p = addLessons({ ...ongoing, read: [ids[0]], lastLesson: ids[2] }, ids)
    expect(readingProgress(p).completed).toBe(1)
    expect(readingProgress(p).next.id).toBe(ids[2])
    expect(followingLesson(p, ids[0], ['Chemistry'], [ids[0]])?.id).toBe(ids[1])
    expect(followingLesson(p, ids[2], ['Chemistry'])).toBeUndefined()
    expect(followingLesson(ongoing, ids[0], ['Chemistry'], [ids[0]])).toBeUndefined()
    const done = { ...p, read: ids }
    expect(readingProgress(done).next).toBeUndefined()
    expect(removeLesson(done, ids[0]).read).toEqual(ids)
  })
  it('loads earlier backups and rejects ambiguous or nonexistent saved lessons', () => {
    expect(parseProfile(JSON.stringify(ongoing)).readingList).toBeUndefined()
    for (const readingList of [[ids[0], ids[0]], ['invalid'], [null], 3, 'bad', {}]) {
      expect(() => parseProfile(JSON.stringify({ ...ongoing, readingList }))).toThrow()
    }
  })
  it('finds terms in both the second case and its reasoning', () => {
    const chapter = lessons.find((l) => l.id === 'chem-acid')!
    expect(searchLessons(lessons, chapter.walkthrough.prompt)).toContain(chapter)
    for (const step of chapter.walkthrough.steps) {
      expect(searchLessons(lessons, step)).toContain(chapter)
    }
  })
  it('finds accurate title matches and respects section restrictions', () => {
    expect(searchLessons(lessons, 'acid base disorders')[0].id).toBe(ids[0])
    expect(
      searchLessons(
        lessons.filter((l) => l.area === 'Hematology'),
        'acid base disorders',
      ).every((l) => l.area === 'Hematology'),
    ).toBe(true)
    expect(searchLessons(lessons, '  ')).toBe(lessons)
  })
})
