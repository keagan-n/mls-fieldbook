import { areas, lessons, practiceAreas } from '../core/library'
import { SubjectIcon } from './Common'
import { Layers } from './Icons'

export function SubjectList({
  current,
  set,
  practice,
}: {
  practice?: boolean
  current: string
  set: (s: string) => void
}) {
  return (
    <aside className="subjects">
      <h3>Subjects</h3>
      {[
        '',
        ...(practice ? practiceAreas() : areas.filter((a) => lessons.some((l) => l.area === a))),
      ].map((a) => (
        <button key={a} onClick={() => set(a)} aria-pressed={a === current}>
          {a ? <SubjectIcon area={a} /> : <Layers size={18} />}
          {a || 'All subjects'}
        </button>
      ))}
    </aside>
  )
}
