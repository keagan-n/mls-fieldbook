import { lessonMap, type Lesson } from './library'
import type { Profile } from './profile'
import { nextLesson } from './adaptive'

// This ordered list is independent of the current practice selection. Reading,
// rearranging or removing a lesson never edits attempts or a question in progress.
export function addLessons(p: Profile, ids: string[]): Profile {
  const readingList = new Set(p.readingList)
  for (const id of ids) if (lessonMap.has(id)) readingList.add(id)
  if (readingList.size === (p.readingList?.length ?? 0)) return p
  return { ...p, readingList: [...readingList] }
}

export function removeLesson(p: Profile, id: string): Profile {
  if (!p.readingList?.includes(id)) return p
  return { ...p, readingList: p.readingList.filter((item) => item !== id) }
}

export function moveLesson(p: Profile, id: string, by: -1 | 1): Profile {
  const readingList = p.readingList?.slice() ?? []
  const index = readingList.indexOf(id)
  let destination = index + by
  while (
    destination >= 0 &&
    destination < readingList.length &&
    !lessonMap.has(readingList[destination])
  )
    destination += by
  if (index < 0 || destination < 0 || destination >= readingList.length) return p
  readingList.splice(index, 1)
  readingList.splice(destination, 0, id)
  return { ...p, readingList }
}

export function readingProgress(p: Profile) {
  const list = (p.readingList ?? []).flatMap((id) => lessonMap.get(id) ?? [])
  const pending = list.filter((l) => !p.read.includes(l.id))
  const current = pending.find((l) => p.lastLesson === l.id)
  return { list, completed: list.length - pending.length, next: current ?? pending[0] }
}

export function followingLesson(
  p: Profile,
  id: string,
  subjects: string[],
  topics: string[] = [],
): Lesson | undefined {
  const list = (p.readingList ?? []).filter((i) => lessonMap.has(i))
  const index = list.indexOf(id)
  if (index === -1) return nextLesson(id, subjects, topics)
  return lessonMap.get(list[index + 1])
}
