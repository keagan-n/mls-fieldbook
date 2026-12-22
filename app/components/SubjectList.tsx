import { areas } from '../core/library'
import { SubjectIcon } from './Common'
import { Layers } from './Icons'

export function SubjectList({ current, set }: { current: string; set: (s: string) => void }) {
  return (
    <aside className="subjects">
      <h3>Subjects</h3>
      {['', ...areas].map((a) => (
        <button key={a} onClick={() => set(a)} aria-pressed={a === current}>
          {a ? <SubjectIcon area={a} /> : <Layers size={18} />}
          {a || 'All subjects'}
        </button>
      ))}
    </aside>
  )
}
