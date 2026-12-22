import { priorities } from '../../core/plan'
import { lessons, lessonsIn, officialName } from '../../core/library'
import { useApp } from '../../shell/context'
import { SearchBox, SubjectIcon } from '../../components/Common'
import { SubjectList } from '../../components/SubjectList'
import { Arrow, Checked, Right, Book } from '../../components/Icons'

import { searchLessons } from '../../core/search'

export function Library({
  area,
  setArea,
  term,
  setTerm,
}: {
  area: string
  setArea: (s: string) => void
  term: string
  setTerm: (s: string) => void
}) {
  const { profile, learn } = useApp()
  const last = lessons.find((l) => l.id === profile.lastLesson)
  const selections = profile.plan?.subjects ?? priorities
  const group = area
    ? lessonsIn(area)
    : [...lessons].sort(
        (a, b) => Number(selections.includes(b.area)) - Number(selections.includes(a.area)),
      )
  const visible = searchLessons(group, term)
  return (
    <div className="library">
      <SubjectList
        current={area}
        set={(a) => {
          setArea(a)
          setTerm('')
        }}
      />
      <section>
        <h1>{area ? officialName(area) : 'Lessons'}</h1>
        <p>
          {visible.length} of {group.length} lessons ·{' '}
          {group.filter((l) => profile.read.includes(l.id)).length} read
        </p>
        {last && !term && !area && (
          <button className="text last-read" onClick={() => learn(last.id)}>
            <Book size={17} />
            {profile.read.includes(last.id) ? 'Last lesson' : 'Continue reading'} · {last.title}{' '}
            <Arrow size={16} />
          </button>
        )}
        <SearchBox query={term} set={setTerm} placeholder="Search the lessons" />
        {!visible.length && (
          <p className="empty">No matching lessons. Try another subject or search term.</p>
        )}
        {visible.map((l) => (
          <button key={l.id} onClick={() => learn(l.id)} className="subject lesson-row">
            <SubjectIcon area={l.area} />
            <span className="grow">
              {l.title}
              <small>{l.objective}</small>
            </span>
            {profile.read.includes(l.id) && <Checked aria-label="Read" size={19} className="yes" />}
            <Right size={18} />
          </button>
        ))}
      </section>
    </div>
  )
}
