import { useState } from 'react'
import { SectionList } from './FocusPlan'
import bench from '../bench.svg'
import { areas, lessonsIn, lessonMap } from '../core/library'
import { calendarText, defaultPlan } from '../core/plan'
import { checked, type Session } from '../core/study'
import { changeSections, suggestedLesson, weakTopics } from '../core/adaptive'
import { useApp } from '../core/context'
import { SubjectIcon } from '../components/Common'
import { Arrow, Book, Calendar, Check, Edit, InfinityIcon, Path, Play } from '../components/Icons'

function InProgress({ session: s, edit }: { session: Session; edit: () => void }) {
  const { resume, finish, discard, profile, learn } = useApp()
  const areasInSession = s.stream?.subjects ?? []
  const all = areasInSession.length === areas.length
  const active = !!s.stream
  const last = lessonMap.get(profile.lastLesson ?? '')
  return (
    <div className="home">
      <section className="hero">
        <div>
          <span className="label">
            {active ? (
              <>
                <InfinityIcon size={19} />
                Continuous practice
              </>
            ) : (
              s.title
            )}
          </span>
          <h1>
            {active ? 'Continue practice' : s.deadline ? 'Resume timed session' : 'Continue your set'}
          </h1>
          <p>
            {active
              ? checked(s) + ' answered · Pick up where you left off.'
              : (s.index === -1 ? 'Review answers' : 'Case ' + (s.index + 1) + ' of ' + s.items.length) +
                (s.deadline ? ' · Your timer is running.' : '')}
          </p>
          <div className="row">
            <button className="primary" onClick={resume}>
              <Play size={16} />
              Resume practice
            </button>
            {active && checked(s) > 0 ? (
              <button className="text" onClick={finish}>
                Finish &amp; review
              </button>
            ) : (
              <button onClick={discard}>Discard session</button>
            )}
          </div>
        </div>
        <img src={bench} alt="" />
      </section>
      {active && (
        <>
          <div className="row spread section-heading">
            <h2>Your sections</h2>
            <button className="text" onClick={edit}>
              <Edit size={16} />
              Change sections
            </button>
          </div>
          <div className={'current-sections' + (areasInSession.length > 3 ? ' many' : '')}>
            {areasInSession.map((a) => (
              <div key={a}>
                <SubjectIcon area={a} />
                {!all && a}
              </div>
            ))}
            {all && <strong>All seven sections</strong>}
          </div>
          {last && (
            <button className="text last-read" onClick={() => learn(last.id)}>
              <Book size={17} />
              Continue reading · {last.title} <Arrow size={16} />
            </button>
          )}
        </>
      )}
    </div>
  )
}
export function Dashboard() {
  const { profile, now, continuous, learn, update, goal } = useApp()
  const plan = profile.plan ?? defaultPlan()
  const active = profile.session?.phase !== 'done' ? profile.session : undefined
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<string[] | undefined>()
  const subjects = draft ?? active?.stream?.subjects ?? plan.subjects
  const count = subjects.length
  const lesson = suggestedLesson(profile, subjects)
  const trouble = weakTopics(profile).find((w) => subjects.includes(w.lesson.area))
  const continuing = lesson && lesson.id === profile.lastLesson && !profile.read.includes(lesson.id)
  function change(next: string[]) {
    if (!editing && next.length) {
      const t = Date.now()
      update((prev) => changeSections(prev, next, t))
      setDraft(undefined)
    } else setDraft(next)
  }
  function apply() {
    if (!editing) {
      continuous(subjects)
      return
    }
    const t = Date.now()
    update((prev) => changeSections(prev, subjects, t))
    setEditing(false)
    setDraft(undefined)
  }
  if (active && !editing) return <InProgress session={active} edit={() => setEditing(true)} />
  return (
    <div className="home">
      <div className="start-layout">
        <SectionList value={subjects} change={change} />
        <section className="study-invite">
          <img src={bench} alt="" />
          <h2>{editing ? 'Update your practice' : 'Study at your pace'}</h2>
          <p aria-live="polite">
            {count
              ? count +
                ' ' +
                (count === 1 ? 'section' : 'sections') +
                ' · ' +
                subjects.reduce((n, a) => n + lessonsIn(a).length, 0) +
                ' lessons'
              : 'Select at least one section'}
          </p>
          <button className="primary" disabled={!count} onClick={apply}>
            {editing ? (
              <>
                Save sections <Check size={18} />
              </>
            ) : (
              <>
                Start practice <Arrow size={18} />
              </>
            )}
          </button>
          {editing ? (
            <button
              className="text"
              onClick={() => {
                setEditing(false)
                setDraft(undefined)
              }}
            >
              Cancel
            </button>
          ) : (
            <button className="text" disabled={!lesson} onClick={() => learn(lesson.id)}>
              <Book size={17} />
              {continuing ? 'Continue reading' : trouble ? 'Review a weak topic' : 'Start with a lesson'}
            </button>
          )}
          <small>
            {editing
              ? 'Your checked answers stay in this session. Changes apply to the next unanswered question.'
              : continuing
                ? lesson.title
                : trouble
                  ? trouble.lesson.title
                  : 'Keep going as long as you like. Questions adapt to your answers.'}
          </small>
        </section>
      </div>
      {!editing && (
        <div className="row start-hint">
          <Path size={17} />
          <span className="grow">
            Missed or unsure? You’ll see the lesson and get another chance to practice.
          </span>
          {plan.examDate && (
            <button className="text" onClick={goal}>
              <Calendar size={16} />
              {calendarText(plan.examDate, now)}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
