import { areas, libraryLessons, type Topic } from './library'
import topicLinks from './studyTopics.json'

// Keep stable lesson IDs separate from presentation and from learners' ordered lists.
export const topicGroups: [string, string[]][] = [
  ['Light and measurement', ['book-photometry']],
  ['Hemoglobin structure', ['book-heme', 'book-globin']],
  ['Antibodies and blood groups', ['book-antibody', 'book-abo']],
  ['Units and statistics', ['book-concentration-units', 'book-center', 'book-spread', 'book-variation']],
]
for (const lesson of [...topicLinks, ...libraryLessons]) {
  const peers = topicGroups.find(([group]) => group === lesson.group)
  if (peers) peers[1].push(lesson.id)
  else topicGroups.push([lesson.group, [lesson.id]])
}
const index = new Map(topicGroups.flatMap(([name, ids]) => ids.map((id) => [id, name] as const)))
const order = new Map([...index.keys()].map((id, i) => [id, i]))
export const topicGroup = (id: string) =>
  id.startsWith('local-') ? 'Textbook practice' : (index.get(id) ?? 'Other topics')
export function curriculumOrder<T extends Topic>(items: T[]) {
  return items.slice().sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity))
}
export function groupLessons<T extends Topic>(items: T[], ranked = false, priority: string[] = []) {
  const grouped = new Map<string, Map<string, T[]>>()
  for (const item of items) {
    if (!grouped.has(item.area)) grouped.set(item.area, new Map())
    const section = grouped.get(item.area)!
    const name = topicGroup(item.id)
    if (!section.has(name)) section.set(name, [])
    section.get(name)!.push(item)
  }
  const subjects = [...grouped]
  const sequence = [...priority, ...areas]
  if (!ranked) subjects.sort(([a], [b]) => sequence.indexOf(a) - sequence.indexOf(b))
  return subjects.map(([area, section]) => {
    const groups = [...section].map(([name, rows]) => ({
      name,
      rows: ranked ? rows : curriculumOrder(rows),
    }))
    if (!ranked)
      groups.sort(
        (a, b) => (order.get(a.rows[0].id) ?? Infinity) - (order.get(b.rows[0].id) ?? Infinity),
      )
    return { area, groups, count: groups.reduce((s, g) => s + g.rows.length, 0) }
  })
}
