import { describe, expect, it } from 'vitest'
import { lessons, areas } from '../app/core/library'
import { lessonsFor } from '../app/core/adaptive'
import { groupLessons, topicGroups } from '../app/core/topicGroups'
import { searchLessons } from '../app/core/search'

describe('Study and Library organization', () => {
  it('places every lesson in exactly one named topic group and one subject', () => {
    const ids = topicGroups.flatMap(([, row]) => row).filter((id) => lessons.some((l) => l.id === id))
    expect(ids.slice().sort()).toEqual(lessons.map((l) => l.id).sort())
    const sections = groupLessons(lessons)
    expect(sections.map((s) => s.area)).toEqual(areas.filter((a) => lessons.some((l) => l.area === a)))
    expect(sections.flatMap((subject) => subject.groups)).toHaveLength(4)
    expect(sections.flatMap((s) => s.groups.flatMap((g) => g.rows))).toEqual(lessonsFor(areas))
  })
  it('retains explicit order and allows searching a topic group', () => {
    const ids = ['book-heme', 'book-photometry', 'book-abo']
    expect(lessonsFor(areas, ids).map((x) => x.id)).toEqual(ids)
    expect(searchLessons(lessons, 'hemoglobin structure').map((l) => l.id)).toContain('book-globin')
  })
})
