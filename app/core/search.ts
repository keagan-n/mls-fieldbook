import { topicGroup } from './topicGroups'
import { normalize, studyBank, type Lesson } from './library'

// Search only the selected library's current practice and teaching material.
const index = new WeakMap<Lesson, string>()
function searchText(l: Lesson) {
  const cached = index.get(l)
  if (cached !== undefined) return cached
  const words = normalize(
    [
      l.title,
      topicGroup(l.id),
      l.objective,
      ...(l.images?.flat().map((image) => image.label) ?? []),
      l.area,
      ...l.sections.map((section) => section.title + ' ' + section.body),
      l.example.prompt,
      l.example.solution,
      l.walkthrough.prompt,
      ...l.walkthrough.steps,
      l.recall?.prompt,
      l.recall?.solution,
      ...(l.checks?.flatMap((c) => [c.prompt, c.solution]) ?? []),
      ...studyBank
        .filter((q) => q.lessonId === l.id)
        .flatMap((q) => [q.topic, q.stem, ...q.options, ...q.why]),
    ].join(' '),
  )
  index.set(l, words)
  return words
}

export function searchLessons(group: Lesson[], term: string) {
  const words = normalize(term).split(' ').filter(Boolean)
  if (!words.length) return group
  const titleScore = (l: Lesson) => words.reduce((n, w) => n + Number(normalize(l.title).includes(w)), 0)
  return group
    .filter((l) => words.every((word) => searchText(l).includes(word)))
    .sort((a, b) => titleScore(b) - titleScore(a))
}
