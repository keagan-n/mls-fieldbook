import { topicGroup } from './topicGroups'
import { lessonMap, normalize, studyBank, type Lesson, type Topic } from './library'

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

// For example, searching for DAT should not pull in every mention of data.
const abbreviations = new Set(['dat', 'iat', 'cbc', 'abg', 'tdm', 'rbc', 'wbc', 'rh', 'abo'])
function contains(text: string, word: string) {
  if (!abbreviations.has(word)) return text.includes(word)
  const tokens = text.split(' ')
  return tokens.includes(word) || tokens.includes(word + 's')
}

// A practice-only topic can be found from its reviewed title and grouping.
// It has no reading to index, and search should never expose an answer as a hint.
export function searchLessons<T extends Topic>(group: T[], term: string) {
  const words = normalize(term).split(' ').filter(Boolean)
  if (!words.length) return group
  const titleScore = (l: Topic) => words.reduce((n, w) => n + Number(normalize(l.title).includes(w)), 0)
  return group
    .filter((t) => {
      const lesson = lessonMap.get(t.id)
      const text = lesson ? searchText(lesson) : normalize([t.title, t.area, topicGroup(t.id)].join(' '))
      return words.every((word) => contains(text, word))
    })
    .sort((a, b) => titleScore(b) - titleScore(a))
}
