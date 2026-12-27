import type * as Library from '../app/core/library'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { emptyProfile } from '../app/core/profile'
import { searchLessons } from '../app/core/search'
import { type Topic, lessons, studyBank } from '../app/core/library'
import { ChosenTopics, LessonPicker } from '../app/features/lessons/Topics'

const topic = vi.hoisted<Topic>(() => ({
  id: 'practice-only',
  area: 'Hematology',
  title: 'White cell morphology',
}))
vi.mock('../app/shell/context', () => ({ useApp: () => ({ profile: emptyProfile() }) }))
vi.mock('../app/core/library', async (importOriginal) => {
  const lib = await importOriginal<typeof Library>()
  const candidate = {
    ...lib.studyBank.find((q) => q.area === topic.area)!,
    practiceTopicId: topic.id,
    images: [{ id: 'test', label: 'Example' }],
  }
  return {
    ...lib,
    studyBank: [candidate],
    studyTopics: () => [lib.lessonMap.get(candidate.lessonId)!, topic],
    isStudyTopic: (id: string) => id === topic.id || lib.practiceLesson(id),
    topicIndex: new Map(lib.topicIndex).set(topic.id, topic),
  }
})

describe('Choosing practice topics', () => {
  const noop = () => {}
  const picker = (forList: boolean) =>
    renderToStaticMarkup(
      createElement(LessonPicker, {
        initial: forList ? [] : [studyBank[0].lessonId, topic.id],
        subjects: [topic.area],
        apply: noop,
        close: noop,
        forList,
      }),
    )
  it('searches mixed groups without requiring lesson text or exposing answers', () => {
    const options = [...lessons, topic]
    expect(searchLessons(options, 'hematology white-cell')[0]).toBe(topic)
    expect(searchLessons([topic], 'unrelated information')).toHaveLength(0)
  })
  it('keeps short lab abbreviations distinct from fragments of unrelated words', () => {
    const target = { ...topic, id: 'ascp-blo-sample', title: 'Antiglobulin testing (DAT, IAT)' }
    const other = { ...topic, id: 'ascp-che-sample', title: 'Data analysis' }
    expect(searchLessons([other, target], 'DAT')).toEqual([target])
    expect(searchLessons([other, target], 'anal')).toEqual([other])
  })
  it('counts a shared image question once and keeps practice-only topics off reading lists', () => {
    const html = picker(false)
    expect(html).toContain(topic.title)
    expect(html).toContain('Use 2 topics')
    expect(html).toContain('1 case · 1 with images')
    expect(html).not.toContain('2 cases')
    expect(picker(true)).not.toContain(topic.title)
  })
  it('shows a selected topic with no lesson and no reading action', () => {
    const html = renderToStaticMarkup(
      createElement(ChosenTopics, { ids: [topic.id], edit: noop, clear: noop }),
    )
    expect(html).toContain(topic.title)
    expect(html).toContain('1 case · 1 with images')
    expect(html).not.toContain('Read lesson')
    expect(html).toContain('Use whole sections')
  })
})
