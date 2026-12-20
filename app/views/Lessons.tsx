import { useLayoutEffect, useState } from 'react'
import { ReadingList, SaveLesson } from './ReadingList'
import { followingLesson, readingProgress } from '../core/reading'
import { lessonsFor, LESSON_RUN } from '../core/adaptive'
import { priorities } from '../core/plan'
import { LabExample } from './LabExample'
import {
  lessons,
  lessonMap,
  lessonsIn,
  officialName,
  studyBank,
  caseCount,
  type Lesson,
} from '../core/library'
import { useApp } from '../core/context'
import { DataTable, Sources, SearchBox, SubjectIcon } from '../components/Common'
import { SubjectList } from './Builder'
import { Arrow, Checked, Check, Right, Left, Book } from '../components/Icons'

import { searchLessons } from '../core/search'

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

function ControlPlot() {
  const [end, value] = useState(2.5)
  const data = [-0.4, 0.9, 0.3, 1.1, 2.3, end]
  const y = (n: number) => 124 - n * 31
  const x = (i: number) => 95 + i * 108
  return (
    <figure className="control">
      <figcaption>One control level across six runs</figcaption>
      <svg
        viewBox="0 0 705 268"
        role="img"
        aria-label={'Control chart in SD units. Runs 1 through 6 are ' + data.join(', ')}
      >
        {[-3, -2, -1, 0, 1, 2, 3].map((n) => (
          <g key={n}>
            <path
              d={'M65 ' + y(n) + 'H679'}
              stroke={n === 0 ? '#9692ac' : Math.abs(n) === 2 ? '#c75a52' : '#eae7f0'}
              strokeDasharray={Math.abs(n) === 2 ? '6 4' : ''}
            />
            <text x={3} y={y(n) + 5}>
              {n ? (n > 0 ? '+' : '') + n + ' SD' : 'Mean'}
            </text>
          </g>
        ))}
        <polyline
          points={data.map((n, i) => x(i) + ',' + y(n)).join(' ')}
          stroke="#6746d6"
          strokeWidth={3}
          fill="none"
        />
        {data.map((n, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(n)} r="6" fill="#6746d6" />
            <text x={x(i)} y={y(n) - 13} textAnchor="middle">
              {n > 0 ? '+' : ''}
              {n}
            </text>
            <text x={x(i)} y={253} textAnchor="middle">
              Run {i + 1}
            </text>
          </g>
        ))}
      </svg>
      <div className="row spread">
        <label htmlFor="run-value">Run 6</label>
        <input
          type="range"
          min="-3.3"
          max="3.3"
          step="0.1"
          id="run-value"
          value={end}
          onChange={(e) => value(Number(e.target.value))}
        />
        <output>
          {end > 0 ? '+' : ''}
          {end.toFixed(1)} SD
        </output>
      </div>
      <p aria-live="polite">
        {Math.abs(end) > 3
          ? 'Reject. The last result exceeds a 3 SD limit.'
          : end > 2
            ? 'Reject. Two consecutive runs exceed +2 SD on the same side.'
            : end < -2
              ? 'Warning. Opposite sides on different runs do not meet the within-run range rule.'
              : 'Run 6 does not exceed a 2 SD limit. Run 5 alone triggered a warning.'}
      </p>
      <small>
        Illustration using the classical 1₂s warning, 1₃s and 2₂s rejection rules. Move the slider to
        change the final result.
      </small>
    </figure>
  )
}

function Paragraphs({ body }: { body: string }) {
  return body.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)
}
export function Reader({ lesson: l, back }: { lesson: Lesson; back: () => void }) {
  const { focus, learn, profile, update, continuous, resume } = useApp()
  const subjects = profile.plan?.subjects ?? priorities
  const active = profile.session?.phase !== 'done' ? profile.session : undefined
  const canPractice =
    !active ||
    (active.stream && (active.phase === 'feedback' || active.items[active.index].pick === undefined))
  function practice() {
    continuous(subjects, l.id)
  }
  const count = studyBank.filter((q) => q.lessonId === l.id).length
  const read = profile.read.includes(l.id)
  const chosen = profile.plan?.topics ?? []
  const focused = chosen.includes(l.id)
  const listed = profile.readingList?.includes(l.id)
  const group = listed
    ? readingProgress(profile).list
    : focused
      ? lessonsFor(subjects, chosen)
      : lessonsIn(l.area)
  const next = followingLesson(profile, l.id, subjects, chosen)
  const parent = l.buildsOn ? lessonMap.get(l.buildsOn) : undefined
  const related = parent ? [parent] : lessons.filter((other) => other.buildsOn === l.id)
  function toggle() {
    update((p) => ({ ...p, read: read ? p.read.filter((id) => id !== l.id) : [...p.read, l.id] }))
  }
  useLayoutEffect(() => {
    const max = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    let position = profile.reading?.[l.id] ?? 0
    let last = position
    let timer: number | undefined
    const store = () => {
      if (last === position) return
      last = position
      const ratio = position
      update((p) => ({ ...p, reading: { ...p.reading, [l.id]: ratio } }))
    }
    function track() {
      const length = max()
      position = length ? Math.min(1, Math.max(0, window.scrollY / length)) : 0
      window.clearTimeout(timer)
      timer = window.setTimeout(store, 250)
    }
    window.scrollTo(0, position * max())
    window.addEventListener('scroll', track, { passive: true })
    const current = document.querySelector<HTMLElement>('.chapters [aria-current]')
    if (
      current &&
      current.parentElement &&
      current.parentElement.scrollHeight > current.parentElement.clientHeight
    ) {
      current.parentElement.scrollTop = Math.max(0, current.offsetTop - 115)
    }
    return () => {
      window.removeEventListener('scroll', track)
      window.clearTimeout(timer)
      store()
    }
  }, [l.id])
  return (
    <div className="reader">
      <aside className="chapters">
        <button className="text" onClick={back}>
          <Left size={16} />
          All lessons
        </button>
        <h3>{listed ? 'Reading list' : focused ? 'Your topics' : officialName(l.area)}</h3>
        {group.map((c) => (
          <button
            key={c.id}
            aria-current={c.id === l.id ? 'page' : undefined}
            onClick={() => learn(c.id)}
          >
            {c.title}
            {profile.read.includes(c.id) && <Check size={14} />}
          </button>
        ))}
      </aside>
      <article>
        <div className="row spread chapter-toolbar">
          <small>
            {officialName(l.area)} · Lesson {group.indexOf(l) + 1} of {group.length}
          </small>
          <SaveLesson id={l.id} />
          {canPractice ? (
            <button className="text" onClick={practice}>
              Practice this lesson <Arrow size={16} />
            </button>
          ) : (
            <button className="text" onClick={resume}>
              Back to question <Arrow size={16} />
            </button>
          )}
        </div>
        <h1>{l.title}</h1>
        <p className="intro">{l.objective}</p>
        {l.sections.map((s, i) => (
          <section key={i}>
            <h2>{s.title}</h2>
            <Paragraphs body={s.body} />
            {s.table && <DataTable rows={s.table} label={s.title} />}
            {l.id === 'ops-qc' && i === 2 && <ControlPlot />}
          </section>
        ))}
        <LabExample topic={l.id} />
        <div className="example">
          <h2>Worked example</h2>
          <strong>{l.example.prompt}</strong>
          <Paragraphs body={l.example.solution} />
        </div>
        <section className="walkthrough">
          <h2>Work through another case</h2>
          <p>{l.walkthrough.prompt}</p>
          <ol>
            {l.walkthrough.steps.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        </section>
        <section>
          <h2>Check your recall</h2>
          <p>{l.recall.prompt}</p>
          <details className="reveal">
            <summary>Reveal explanation</summary>
            <Paragraphs body={l.recall.solution} />
          </details>
        </section>
        <details className="reveal">
          <summary>References ({l.sources.length})</summary>
          <Sources links={l.sources} />
        </details>
        {related.length > 0 && (
          <section className="related-lessons">
            <h2>{parent ? 'Review the basics' : 'Go deeper'}</h2>
            {related.map((other) => (
              <div className="row spread" key={other.id}>
                <button className="text" onClick={() => learn(other.id)}>
                  <Book size={16} />
                  {other.title}
                  <Right size={16} />
                </button>
                <SaveLesson id={other.id} />
              </div>
            ))}
          </section>
        )}
        <div className="row spread lesson-actions">
          <button aria-pressed={read} onClick={toggle}>
            <Checked size={17} />
            {read ? 'Marked as read' : 'Mark as read'}
          </button>
          {canPractice ? (
            <button className="primary" onClick={practice}>
              Practice this lesson <Arrow size={18} />
            </button>
          ) : (
            <button className="primary" onClick={resume}>
              Back to question <Arrow size={16} />
            </button>
          )}
        </div>
        {canPractice && (
          <small>
            Try {LESSON_RUN} related cases, then {next ? 'read the next lesson or ' : ''}keep practicing
            your selected {chosen.length ? 'topics' : 'sections'}.
          </small>
        )}
        <div className="row spread lesson-links">
          {next && (
            <button
              className="text"
              onClick={() => {
                if (!read) toggle()
                learn(next.id)
              }}
            >
              Mark read &amp; continue · {next.title}
              <Right size={17} />
            </button>
          )}
          <button className="text" onClick={() => focus(l.area, l.id)}>
            Build a set · {caseCount(count)}
          </button>
        </div>
        <div className="reader-list-row row spread">
          <strong>Reading list</strong>
          <ReadingList place="reader" currentLesson={l.id} />
        </div>
      </article>
    </div>
  )
}
