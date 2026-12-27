import { it, expect, vi } from 'vitest'

it('adds topic access only for verified items, retains the existing session and schedules each ID once', async () => {
  const items = [1, 2, 3, 4].map((n) => ({
    id: 'LX' + String(n).padStart(20, '0'),
    lessonId: 'chem-glucose',
    stem: 'Sample ' + n,
    options: ['A', 'B', 'C', 'D'],
    explanation: 'Reason',
  }))
  const keys = await Promise.all(
    items.map(async (q) => {
      const bytes = new TextEncoder().encode(
        JSON.stringify([q.id, q.lessonId, null, q.stem, q.options, q.explanation, []]),
      )
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (x) =>
        x.toString(16).padStart(2, '0'),
      ).join('')
    }),
  )
  const raw = await vi.importActual<{ default: string }>('../app/generated.json?raw')
  const data = JSON.parse(raw.default)
  const old = 'volume-original'
  const id = 'ascp-che-sample'
  data.libraryLessons = [
    { ...data.lessons[0], id: old, area: 'Chemistry', requires: keys.slice(0, 3), group: 'Sample' },
  ]
  vi.doMock('../app/generated.json?raw', () => ({ default: JSON.stringify(data) }))
  vi.doMock('../app/core/studyTopics.json', () => ({
    default: [
      { id, title: 'Practice only', area: 'Chemistry', group: 'Sample', requires: keys.slice(2) },
    ],
  }))
  vi.doMock('../app/core/studyMatches.json', () => ({
    default: Object.fromEntries(keys.map((k) => [k, [1, 1, 2]])),
  }))
  const lib = await import('../app/core/library')
  const { installLocalLibrary } = await import('../app/core/localLibrary')
  const { emptyProfile } = await import('../app/core/profile')
  const { startPractice, changeSections, weakPracticeTopics, continuePractice } =
    await import('../app/core/adaptive')
  const { parseProfile } = await import('../app/core/validateProfile')
  const { focusSet, defaultPlan } = await import('../app/core/plan')
  const { transition } = await import('../app/core/study')
  expect(lib.isStudyTopic(id)).toBe(false)
  await installLocalLibrary(JSON.stringify({ version: 1, items, figures: {} }))
  const subjects = ['Chemistry']
  const rows = (topics: string[]) =>
    focusSet({ ...defaultPlan(), subjects, topics }, new Map(), 0).selected.map((q) => q.id)
  expect(rows([old])).toEqual(items.slice(0, 3).map((q) => q.id))
  expect(rows([id])).toEqual(items.slice(2).map((q) => q.id))
  expect(rows([old, id])).toEqual(rows([]))
  expect(lib.studyTopics(subjects, 'ASCP').map((t) => t.id)).toContain(id)
  expect(lib.studyTopics(subjects, 'AMT').map((t) => t.id)).not.toContain(id)
  expect(lib.lessonMap.has(id)).toBe(false)
  const active = startPractice(changeSections(emptyProfile(), subjects, 1, [id]), subjects, 2)
  expect(lib.openable(active.session!)).toBe(true)
  const question = active.session!.items[0]
  expect(rows([id])).toContain(question.id)
  const saved = parseProfile(JSON.stringify(active))
  expect(saved.session).toEqual(active.session)
  const picked = transition(saved, { type: 'pick', choice: 1 }, 3)
  const graded = transition(picked, { type: 'advance' }, 4)
  expect(weakPracticeTopics(graded).map((x) => x.lesson.id)).toContain(id)
  const next = continuePractice(graded, 5)
  expect(next.session!.items[1].id).not.toBe(question.id)
  expect(rows([id])).toContain(next.session!.items[1].id)
  expect(next.log).toHaveLength(1)
  const resuming = parseProfile(JSON.stringify(next))
  lib.clearIncludedQuestions()
  expect(lib.isStudyTopic(id)).toBe(false)
  expect(lib.openable(resuming.session!)).toBe(false)
})
