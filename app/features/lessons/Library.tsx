import { LessonGroups } from '../../components/LessonGroups'
import ImageIcon from 'lucide-react/icons/image'
import { priorities } from '../../core/plan'
import { lessons, lessonsIn, officialName } from '../../core/library'
import { useApp } from '../../shell/context'
import { SearchBox } from '../../components/Common'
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
  const group = area ? lessonsIn(area) : lessons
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
        <p role="status" aria-atomic="true">
          {term ? visible.length + ' of ' : ''}
          {group.length} {group.length === 1 ? 'lesson' : 'lessons'} ·{' '}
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
          <div className="empty">
            <p>No matching lessons. Try another subject or search term.</p>
            <button
              className="secondary"
              onClick={() => {
                setArea('')
                setTerm('')
              }}
            >
              Show all lessons
            </button>
          </div>
        )}
        <LessonGroups
          key={area + term}
          items={visible}
          ranked={!!term}
          priority={selections}
          noun="lessons"
        >
          {(l) => (
            <button key={l.id} onClick={() => learn(l.id)} className="subject lesson-row">
              <span className="grow">
                {l.title}
                <small>{l.objective}</small>
              </span>
              {l.images?.some((block) => block.length) && (
                <ImageIcon className="has-figures" size={17} aria-label="Includes images" />
              )}{' '}
              {profile.read.includes(l.id) && <Checked aria-label="Read" size={19} className="yes" />}
              <Right size={18} />
            </button>
          )}
        </LessonGroups>
      </section>
    </div>
  )
}
