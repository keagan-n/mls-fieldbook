import { useState } from 'react'
import { EndLessonDialog } from '../practice/EndLessonDialog'
import { caseSummary, ChosenTopics, LessonPicker, topicCount } from '../lessons/Topics'
import { ReadingList } from '../lessons/ReadingList'
import { SectionList } from './FocusPlan'
import bench from '../../bench.svg'
import { practiceAreas, lessonMap, studyBank, studyTopics, topicMatches } from '../../core/library'
import { calendarText, defaultPlan } from '../../core/plan'
import { checked } from '../../core/study'
import { type Session } from '../../core/profile'
import { lessonPracticeExit, changeSections, suggestedLesson, weakTopics } from '../../core/adaptive'
import { useApp } from '../../shell/context'
import { SubjectIcon } from '../../components/Common'
import {
  Arrow,
  Book,
  Calendar,
  Check,
  Edit,
  InfinityIcon,
  Path,
  Play,
  Target,
} from '../../components/Icons'

function InProgress({
  session: s,
  edit,
  choose,
  clear,
}: {
  session: Session
  edit: () => void
  choose: () => void
  clear: () => void
}) {
  const { resume, finish, discard, profile, learn } = useApp()
  const [ending, setEnding] = useState(false)
  const lessonExit = lessonPracticeExit(s)
  const areasInSession = s.stream?.subjects ?? []
  const all = areasInSession.length === practiceAreas().length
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
                {s.title}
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
            {lessonExit ? (
              <button className="text" onClick={() => setEnding(true)}>
                End lesson practice
              </button>
            ) : active && checked(s) > 0 ? (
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
      {ending && lessonExit && (
        <EndLessonDialog cancel={() => setEnding(false)} exit={() => setEnding(false)} />
      )}
      {!s.deadline && <ReadingList place="home" />}
      {s.stream?.topics?.length ? (
        <ChosenTopics ids={s.stream.topics} edit={choose} clear={clear} paused />
      ) : (
        active && (
          <>
            <div className="row spread section-heading">
              <h2>Your sections</h2>
              <div className="row paused-edits">
                <button className="text" onClick={choose}>
                  <Target size={16} />
                  Choose topics
                </button>
                <button className="text" onClick={edit}>
                  <Edit size={16} />
                  Change sections
                </button>
              </div>
            </div>
            <div className={'current-sections' + (areasInSession.length > 3 ? ' many' : '')}>
              {areasInSession.map((a) => (
                <div key={a}>
                  <SubjectIcon area={a} />
                  {!all && a}
                </div>
              ))}
              {all && <strong>All available sections</strong>}
            </div>
            {last && (
              <button className="text last-read" onClick={() => learn(last.id)}>
                <Book size={17} />
                Continue reading · {last.title} <Arrow size={16} />
              </button>
            )}
          </>
        )
      )}
    </div>
  )
}
export function Dashboard() {
  const { profile, now, continuous, learn, update, goal, go } = useApp()
  const plan = profile.plan ?? defaultPlan()
  const active = profile.session?.phase !== 'done' ? profile.session : undefined
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<string[] | undefined>()
  const subjects =
    draft ?? active?.stream?.subjects ?? plan.subjects.filter((a) => practiceAreas().includes(a))
  const choices = studyTopics(subjects, plan.target)
  const count = subjects.filter((a) => practiceAreas().includes(a)).length
  const [picking, pick] = useState(false)
  // Never turn a saved topic filter into whole-section practice just because
  // the current library does not contain the selected material.
  const saved = active?.stream ? (active.stream.topics ?? []) : plan.topics
  const topics = editing || !count ? [] : saved
  const unavailable = !editing && saved.some((id) => !choices.some((t) => t.id === id))
  const available = studyBank.filter((q) => subjects.includes(q.area) && topicMatches(q, topics))
  function setTopics(ids: string[]) {
    const at = Date.now()
    update((p) => changeSections(p, subjects, at, ids))
    pick(false)
  }
  const picker = picking && (
    <LessonPicker initial={topics} subjects={subjects} close={() => pick(false)} apply={setTopics} />
  )
  const lesson = suggestedLesson(profile, subjects, topics)
  const trouble = weakTopics(profile).find((w) =>
    topics.length ? topics.includes(w.lesson.id) : subjects.includes(w.lesson.area),
  )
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
  if (!studyBank.length && !active)
    return (
      <section className="sub">
        <h1>Study</h1>
        <div className="panel">
          <h2>No library practice questions available</h2>
          <p>
            Check your library in Progress. You can still read lessons while practice is unavailable.
          </p>
          <div className="row">
            <button className="primary" onClick={() => go('Progress', 'library')}>
              Check library
            </button>
            <button className="text" onClick={() => go('Library')}>
              Read lessons
            </button>
          </div>
        </div>
        <ReadingList place="home" />
      </section>
    )
  if (active && !editing)
    return (
      <>
        <InProgress
          session={active}
          edit={() => setEditing(true)}
          choose={() => pick(true)}
          clear={() => setTopics([])}
        />
        {picker}
      </>
    )
  return (
    <div className="home">
      {unavailable && (
        <p role="status">
          Some saved topics are unavailable in this library. Choose new topics or whole sections to
          continue.
        </p>
      )}
      <div className="start-layout">
        {topics.length ? (
          <ChosenTopics ids={topics} edit={() => pick(true)} clear={() => setTopics([])} />
        ) : (
          <SectionList
            value={subjects}
            change={change}
            choose={editing || !choices.length ? undefined : () => pick(true)}
          />
        )}
        {picker}
        <section className="study-invite">
          <img src={bench} alt="" />
          <h2>
            {editing
              ? 'Update your practice'
              : topics.length
                ? 'Focused practice'
                : 'Study at your pace'}
          </h2>
          <p aria-live="polite">
            {topics.length
              ? topicCount(topics.length) + ' · ' + caseSummary(available)
              : count
                ? count + ' ' + (count === 1 ? 'section' : 'sections') + ' · ' + caseSummary(available)
                : 'Select at least one section'}
          </p>
          <button
            className="primary"
            disabled={unavailable || !count || !available.length}
            onClick={apply}
          >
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
            lesson && (
              <button className="text" onClick={() => learn(lesson.id)}>
                <Book size={17} />
                {continuing
                  ? 'Continue reading'
                  : trouble
                    ? 'Review a weak topic'
                    : 'Start with a lesson'}
              </button>
            )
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
      {!editing && <ReadingList place="home" />}
      {!editing && (
        <div className="row start-hint">
          <Path size={17} />
          <span className="grow">
            {studyBank.some((q) => q.local)
              ? 'All practice questions come from your library. Clinical review is pending.'
              : 'Review your answers and textbook references after each question.'}
          </span>
          {studyBank.some((q) => q.images?.length) && (
            <button className="text" onClick={() => go('Practice')}>
              Custom practice <Arrow size={15} />
            </button>
          )}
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
