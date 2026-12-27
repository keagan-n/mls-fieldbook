import { describe, it, expect, vi, beforeEach } from 'vitest'

const heading = 'volume-chem-light'
async function digest(v: unknown) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(v)))
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
}
const group = 'Optics'
const items = [1, 2, 3, 4].map((n) => ({
  id: 'LX' + String(n).padStart(20, '0'),
  lessonId: 'chem-glucose',
  stem: 'Synthetic stem ' + n,
  options: ['K' + n, 'Foil B', 'Foil C', 'Foil D'],
  explanation: 'Synthetic rationale ' + n,
}))
const keys = await Promise.all(
  items.map((q) => digest([q.id, q.lessonId, null, q.stem, q.options, q.explanation, []])),
)
const bank = (rows = items) =>
  JSON.stringify({
    version: 1,
    items: rows,
    figures: {},
    lessons: [{ id: 'chem-glucose', title: 'Retired' }],
  })
beforeEach(async () => {
  vi.resetModules()
  const { default: raw } = await vi.importActual<{ default: string }>('../app/generated.json?raw')
  const data = JSON.parse(raw)
  data.libraryLessons = [
    { ...data.lessons[0], id: heading, title: 'Light fractions', group, requires: keys.slice(0, 3) },
  ]
  vi.doMock('../app/generated.json?raw', () => ({ default: JSON.stringify(data) }))
  vi.doMock('../app/core/studyMatches.json', () => ({
    default: Object.fromEntries(keys.map((k, n) => [k, [1, 10 + n, 40 + n]])),
  }))
})
describe('An update on an existing personal library', () => {
  it('checks every current item and the staged image bytes before allowing replacement', async () => {
    const image = { id: 'a'.repeat(32), label: 'Case figure' }
    const hash = '1'.repeat(64)
    const q = { ...items[0], id: 'LX' + 'f'.repeat(20), images: [image] }
    const key = await digest([
      q.id,
      q.lessonId,
      null,
      q.stem,
      q.options,
      q.explanation,
      [[image.id, image.label]],
    ])
    vi.doMock('../app/core/studyMatches.json', () => ({
      default: {
        ...Object.fromEntries(keys.map((k) => [k, [1, 1, 2]])),
        [key]: [1, 1, 2, hash],
      },
    }))
    const { installLocalLibrary, prepareLocalLibrary, reviewReplacement } =
      await import('../app/core/localLibrary')
    await installLocalLibrary(bank())
    const preview = (rows: typeof items, images?: Record<string, string>) => {
      const { records, swaps } = prepareLocalLibrary(bank(rows), true)
      return reviewReplacement(records, swaps, images)
    }
    expect(await preview(items.slice(1))).toBeNull()
    expect(
      await preview([{ ...items[0], options: [...items[0].options].reverse() }, ...items.slice(1)]),
    ).toBeNull()
    expect(await preview([...items, q])).toBeNull()
    expect(await preview([...items, q], { [image.id]: '2'.repeat(64) })).toBeNull()
    expect(await preview([...items, q], { [image.id]: hash })).toBe(5)
    expect(await preview(items)).toBe(4)
  })
  it('loads the reviewed curriculum from the installed bank before opening a saved profile', async () => {
    const lib = await import('../app/core/library')
    const { searchLessons } = await import('../app/core/search')
    const { drills } = await import('../app/core/drills')
    const { installLocalLibrary } = await import('../app/core/localLibrary')
    const { parseProfile } = await import('../app/core/validateProfile')
    const { emptyProfile } = await import('../app/core/profile')
    const { readingProgress } = await import('../app/core/reading')
    const { topicGroup } = await import('../app/core/topicGroups')
    const { startPractice } = await import('../app/core/adaptive')
    expect(lib.lessonMap.has(heading)).toBe(false)
    const p = {
      ...emptyProfile(),
      read: ['chem-glucose'],
      readingList: ['chem-glucose', heading],
      lastLesson: heading,
      reading: { [heading]: 0.75 },
      drills: [{ id: 'concept-' + heading, at: 20, success: true, unsure: false }],
    }
    expect(parseProfile(JSON.stringify(p))).toEqual(p)
    expect(readingProgress(p).list).toHaveLength(0)
    expect(await installLocalLibrary(bank())).toBe(4)
    const lesson = lib.lessonMap.get(heading)!
    expect(lesson.cases).toEqual(items.slice(0, 3).map((q) => q.id))
    expect(lib.lessons).toHaveLength(10)
    const topics = lib.practiceTopics()
    expect(topics.size).toBe(2)
    expect(topics.get(heading)?.title).toBe('Light fractions')
    expect([...topics.values()].filter((t) => t.title === 'Light fractions')).toHaveLength(1)
    expect(lib.lessonMap.has('chem-glucose')).toBe(false)
    expect(searchLessons(lib.lessons, 'light fractions')).toContain(lesson)
    expect(drills.some((d) => d.lessonId === heading)).toBe(true)
    expect(topicGroup(heading)).toBe(group)
    expect(readingProgress(p).list).toEqual([lesson])
    const active = startPractice(p, ['Chemistry'], 200, heading)
    expect(lib.openable(active.session!)).toBe(true)
    expect(lesson.cases).toContain(active.session!.items[0].id)
    expect(parseProfile(JSON.stringify(active))).toEqual(active)
    for (const q of items.slice(0, 3)) {
      expect(lib.practiceGroup(lib.getCase(q.id))).toBe(heading)
      expect(lib.getCase(q.id).why[0]).toBe(q.explanation)
      expect(lib.caseIndex.get(q.id)?.lessonId).toBe(q.lessonId)
    }
    expect(lib.getCase(items[3].id).lessonId).toMatch(/^local-/)
  })
  it('keeps earlier public answers and notes as history without offering public questions', async () => {
    const lib = await import('../app/core/library')
    const { installLocalLibrary, prepareLocalLibrary } = await import('../app/core/localLibrary')
    const { emptyProfile } = await import('../app/core/profile')
    const { createSession, transition } = await import('../app/core/study')
    const { parseProfile } = await import('../app/core/validateProfile')
    const { searchLessons } = await import('../app/core/search')
    const { availablePlan, defaultPlan, focusSet } = await import('../app/core/plan')
    const { startPractice } = await import('../app/core/adaptive')
    const { drills, knownDrills } = await import('../app/core/drills')
    const { summarize } = await import('../app/core/schedule')
    const standard = lib.studyBank[0]
    const question = standard.id
    const oldLesson = lib.lessonMap.get(standard.lessonId)!
    const publicIds = Array.from(lib.byId.keys())
    expect(publicIds).toHaveLength(51)
    expect(searchLessons(lib.lessons, standard.stem)).toContain(oldLesson)
    const mock = createSession(lib.mockExams[0].ids.map(lib.getCase), 'Earlier', 'Exam', 5)
    const study = createSession([standard], 'Earlier', 'Study', 6)
    const p = {
      ...emptyProfile(),
      log: [
        { id: question, at: 2, mode: 'Study', pick: 0, unsure: false },
        { id: mock.items[0].id, at: 3, mode: 'Exam', pick: 1, unsure: false },
      ],
      plan: { ...defaultPlan(), topics: [standard.lessonId] },
      session: mock,
      read: [standard.lessonId],
      saved: [question],
      notes: { [question]: { rule: 'earlier note', reason: '' } },
      drills: [{ id: 'concept-' + standard.lessonId, at: 4, success: true, unsure: false }],
    }
    const serialized = JSON.stringify(p)
    const { records } = prepareLocalLibrary(bank(), true)
    expect(parseProfile(serialized, records)).toEqual(p)
    expect(lib.openable(study)).toBe(true)
    expect(lib.openable(mock)).toBe(true)
    await installLocalLibrary(bank())
    const kept = parseProfile(serialized)
    expect(kept).toEqual(p)
    expect(lib.openable(study)).toBe(false)
    expect(lib.openable(mock)).toBe(false)
    expect(transition(kept, { type: 'expire' }, mock.deadline! + 1)).toBe(kept)
    expect(lib.byId.size).toBe(4)
    expect(lib.mockExams).toHaveLength(0)
    expect(lib.studyBank.map((q) => q.id)).toEqual(items.map((q) => q.id))
    expect(lib.cases.every((q) => q.local)).toBe(true)
    for (const id of publicIds) {
      expect(lib.caseIndex.has(id)).toBe(true)
      expect(lib.caseIndex.get(id)).not.toHaveProperty('stem')
      expect(() => lib.getCase(id)).toThrow()
    }
    const reading = lib.lessonMap.get(standard.lessonId)!
    expect(reading.sections).toEqual(oldLesson.sections)
    expect(reading.cases).toEqual([])
    expect(reading.readingOnly).toBe(true)
    expect(reading.recall).toBeUndefined()
    expect(lib.practiceLesson(reading.id)).toBe(false)
    expect(knownDrills.has('concept-' + reading.id)).toBe(true)
    expect(drills.map((d) => d.lessonId)).toEqual([heading])
    expect(searchLessons(lib.lessons, standard.stem)).not.toContain(reading)
    const selected = availablePlan(kept.plan!)
    expect(selected.topics).toEqual([])
    const history = summarize(kept.log)
    expect(lib.progressCoverage(history).overall).toEqual({ attempted: 0, total: 4, earlier: 1 })
    expect(focusSet(selected, history, 12).selected).toEqual(lib.studyBank)
    const ready = { ...kept, session: undefined }
    expect(startPractice(ready, ['Chemistry'], 12, reading.id)).toBe(ready)
    expect(startPractice(ready, ['Chemistry'], 12).session?.items[0].id).toMatch(/^LX/)
  })

  it('never guesses a lesson from legacy topic text when any required case changes', async () => {
    const { installLocalLibrary } = await import('../app/core/localLibrary')
    const lib = await import('../app/core/library')
    const altered = [...items]
    altered[0] = { ...items[0], options: [...items[0].options].reverse() }
    expect(await installLocalLibrary(bank(altered))).toBe(3)
    expect(lib.byId.has(items[0].id)).toBe(false)
    expect(lib.lessonMap.has(heading)).toBe(false)
    expect(lib.lessons).toHaveLength(9)
    expect(lib.getCase(items[1].id).lessonId).toMatch(/^local-/)
    expect(lib.caseIndex.has(items[0].id)).toBe(true)
    expect(lib.practiceTopics().size).toBe(1)
  })
})
