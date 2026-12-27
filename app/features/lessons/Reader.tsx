import { curriculumOrder, topicGroup } from '../../core/topicGroups'
import { StudyImages } from '../books/StudyImages'
import { useLayoutEffect, useEffectEvent } from 'react'
import { ReadingList, SaveLesson } from './ReadingList'
import { followingLesson, readingProgress } from '../../core/reading'
import { lessonsFor, LESSON_RUN } from '../../core/adaptive'
import { availablePlan, priorities } from '../../core/plan'
import {
  openable,
  lessons,
  lessonMap,
  lessonsIn,
  officialName,
  studyBank,
  caseCount,
  type Lesson,
} from '../../core/library'
import { useApp } from '../../shell/context'
import { DataTable, Sources } from '../../components/Common'
import { Arrow, Checked, Check, Right, Left, Book, X } from '../../components/Icons'

function Paragraphs({ body }: { body: string }) {
  return body.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)
}
export function Reader({
  lesson: l,
  back,
  exit,
  returnLabel,
}: {
  lesson: Lesson
  back: () => void
  exit: () => void
  returnLabel: string
}) {
  const { focus, learn, profile, update, continuous, resume } = useApp()
  const selected = profile.plan?.subjects ?? priorities
  const subjects = selected.includes(l.area) ? selected : [l.area]
  const active = profile.session?.phase !== 'done' ? profile.session : undefined
  const blocked = active && !openable(active)
  const canPractice =
    !l.readingOnly &&
    !blocked &&
    (!active ||
      (active.stream &&
        active.stream.lessonId !== l.id &&
        (active.phase === 'feedback' || active.items[active.index].pick === undefined)))
  function practice() {
    continuous(subjects, l.id)
  }
  const count = studyBank.filter((q) => q.lessonId === l.id).length
  const read = profile.read.includes(l.id)
  const chosen = profile.plan ? availablePlan(profile.plan).topics : []
  const focused = chosen.includes(l.id)
  const listed = profile.readingList?.includes(l.id)
  const group = listed
    ? readingProgress(profile).list
    : focused
      ? lessonsFor(subjects, chosen)
      : curriculumOrder(lessonsIn(l.area))
  const next = followingLesson(profile, l.id, subjects, chosen)
  const parent = l.buildsOn ? lessonMap.get(l.buildsOn) : undefined
  const related = parent ? [parent] : lessons.filter((other) => other.buildsOn === l.id)
  function toggle() {
    update((p) => ({ ...p, read: read ? p.read.filter((id) => id !== l.id) : [...p.read, l.id] }))
  }
  const scope = listed ? 'Reading list' : focused ? 'Your topics' : officialName(l.area)
  const leave = useEffectEvent(exit)
  useLayoutEffect(() => {
    function escape(e: KeyboardEvent) {
      if (
        e.key !== 'Escape' ||
        e.repeat ||
        e.isComposing ||
        e.defaultPrevented ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        document.querySelector('dialog[open]')
      )
        return
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('select,textarea,input,[contenteditable],.calculator,dialog')
      )
        return
      e.preventDefault()
      leave()
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [])
  const initialPosition = useEffectEvent(() => profile.reading?.[l.id] ?? 0)
  useLayoutEffect(() => {
    const max = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    let position = initialPosition()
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
    document.querySelector<HTMLElement>('.lesson-title')?.focus({ preventScroll: true })
    window.scrollTo(0, position * max())
    window.addEventListener('scroll', track, { passive: true })
    const current = document.querySelector<HTMLElement>('.chapters [aria-current]')
    const chapters = current?.closest<HTMLElement>('.chapters')
    if (current && chapters) {
      const bottom = current.offsetTop + current.offsetHeight
      if (bottom > chapters.clientHeight || current.offsetTop < chapters.scrollTop) {
        // Keep the full group heading, or at least one complete row, above the selection.
        let first = current.closest<HTMLElement>('.chapter-link')
        while (first && !first.querySelector('h4')) {
          const previous = first.previousElementSibling
          if (
            !(previous instanceof HTMLElement) ||
            !previous.matches('.chapter-link') ||
            bottom - previous.offsetTop > chapters.clientHeight - 12
          )
            break
          first = previous
        }
        chapters.scrollTop = first?.offsetTop ?? current.offsetTop
      } else chapters.scrollTop = 0
    }
    return () => {
      window.removeEventListener('scroll', track)
      window.clearTimeout(timer)
      store()
    }
  }, [l.id, update])
  return (
    <>
      <div className="lesson-controls row">
        <button
          className="secondary leave-lesson"
          onClick={exit}
          aria-keyshortcuts="Escape"
          title="Exit lesson (Esc)"
        >
          {returnLabel === 'Exit lesson' ? <X size={16} /> : <Left size={16} />}
          {returnLabel}
        </button>
        <div className="row lesson-commands">
          <SaveLesson id={l.id} />
          {canPractice && (
            <button className="primary" onClick={practice}>
              Practice this lesson <Arrow size={16} />
            </button>
          )}
        </div>
      </div>
      <div className="reader">
        <aside className="chapters">
          <button className="text" onClick={back}>
            <Left size={16} />
            All lessons
          </button>
          <h3>{scope}</h3>
          {group.map((c, i) => (
            <div key={c.id} className="chapter-link">
              {!listed && !focused && (i === 0 || topicGroup(group[i - 1].id) !== topicGroup(c.id)) && (
                <h4>{topicGroup(c.id)}</h4>
              )}
              <button aria-current={c.id === l.id ? 'page' : undefined} onClick={() => learn(c.id)}>
                {c.title}
                {profile.read.includes(c.id) && <Check size={14} />}
              </button>
            </div>
          ))}
        </aside>
        <article>
          <small className="chapter-place">
            {scope} · Lesson {group.indexOf(l) + 1} of {group.length}
          </small>
          <h1 className="lesson-title" tabIndex={-1}>
            {l.title}
          </h1>
          <p className="intro">{l.objective}</p>
          {l.sections.map((s, i) => (
            <section key={i}>
              <h2>{s.title}</h2>
              <Paragraphs body={s.body} />
              {l.images?.[i] && <StudyImages images={l.images[i]} />}
              {s.table && <DataTable rows={s.table} label={s.title} />}
            </section>
          ))}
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
          {l.recall && (
            <section>
              <h2>Check your recall</h2>
              {[l.recall, ...(l.checks ?? [])].map((check) => (
                <div key={check.prompt}>
                  <p>{check.prompt}</p>
                  <details className="reveal">
                    <summary>Reveal explanation</summary>
                    <Paragraphs body={check.solution} />
                  </details>
                </div>
              ))}
            </section>
          )}
          <details className="reveal">
            <summary>Textbook references ({l.sources.length})</summary>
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
            {blocked || l.readingOnly ? null : canPractice ? (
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
              Try {LESSON_RUN} related cases, then {next ? 'read the next lesson or ' : ''}keep
              practicing your selected {chosen.length ? 'topics' : 'sections'}.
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
            {count > 0 && (
              <button className="text" onClick={() => focus(l.area, l.id)}>
                Build a set · {caseCount(count)}
              </button>
            )}
          </div>
          <div className="reader-list-row row spread">
            <strong>Reading list</strong>
            <ReadingList place="reader" currentLesson={l.id} />
          </div>
        </article>
      </div>
    </>
  )
}
