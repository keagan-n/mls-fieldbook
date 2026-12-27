import { StudyImages } from '../books/StudyImages'
import { Arrow, Check, Flag, X, Checked, Book } from '../../components/Icons'
import { DataTable, SaveCase } from '../../components/Common'
import { useApp } from '../../shell/context'
import { getCase, lessonMap } from '../../core/library'
import { type Action } from '../../core/study'
import { type Session } from '../../core/profile'
import { ReadingList, SaveLesson } from '../lessons/ReadingList'
import { followingLesson } from '../../core/reading'
import { lessonStep, LESSON_RUN } from '../../core/adaptive'

import { Calc } from '../../components/Calculator'
import { Explanation, QuickFeedback } from './Feedback'

export function Stem({ id, reviewed = false }: { id: string; reviewed?: boolean }) {
  const q = getCase(id)
  const images = reviewed && q.reviewImages ? q.reviewImages : q.images
  return (
    <>
      <h2 className="stem">{q.stem}</h2>
      {images && <StudyImages key={id} images={images} />}
      {q.table && <DataTable label="Case findings" rows={q.table} />}
    </>
  )
}
export function Question({
  s,
  clock,
  now,
  canAnswer,
  send,
}: {
  s: Session
  clock: React.ReactNode
  now: number
  canAnswer: boolean
  send: (action: Action) => void
}) {
  const { profile, toggleSave, learn } = useApp()
  const { items, index, phase, deadline } = s
  const item = items[index]
  const total = items.length
  const linked = lessonMap.has(getCase(item.id).lessonId)
  const feedback = phase === 'feedback'
  const timed = !!deadline
  const step = lessonStep(s)
  const next = step?.complete
    ? followingLesson(profile, step.id, s.stream!.subjects, s.stream!.topics)
    : undefined
  return (
    <>
      <div className="row spread info">
        <strong>{s.stream ? 'Question ' + (index + 1) : 'Case ' + (index + 1) + ' of ' + total}</strong>
        <span className="grow" />
        {clock || (
          <span>
            {step
              ? 'Lesson practice · ' + step.used + ' of ' + LESSON_RUN
              : s.stream
                ? item.reason
                : 'Study mode'}
          </span>
        )}
        {timed ? (
          <button aria-pressed={!!item.flagged} onClick={() => send({ type: 'flag' })}>
            <Flag size={17} />
            {item.flagged ? 'Flagged' : 'Flag for review'}
          </button>
        ) : (
          <SaveCase saved={profile.saved.includes(item.id)} toggle={() => toggleSave(item.id)} />
        )}
      </div>
      {!s.stream && <progress value={index + 1} max={total} aria-label="Session progress" />}
      <div className="row spread tools">
        <small>{timed ? 'One best answer' : getCase(item.id).area}</small>
        {timed && phase === 'answer' && index < total - 1 && (
          <small className="pace">
            {Math.max(0, Math.floor((deadline! - now) / 1000 / (total - index)))} s available per
            remaining case
          </small>
        )}
        {!timed && (
          <div className="row lesson-tools">
            <ReadingList
              place="practice"
              currentLesson={feedback && linked ? getCase(item.id).lessonId : undefined}
            />
            <Calc key={item.id} />
          </div>
        )}
        {timed && s.target !== 'AMT' && <Calc key={item.id} />}
      </div>
      <Stem id={item.id} reviewed={feedback && !timed} />
      {feedback && !s.stream ? (
        <Explanation key={item.id} item={item} link />
      ) : !canAnswer && !feedback ? (
        <div className="prompt">
          <p>Predict your answer before reading the choices.</p>
          <button className="primary" onClick={() => send({ type: 'reveal' })}>
            Show choices <Arrow size={17} />
          </button>
        </div>
      ) : (
        item.order.map((n, i) => (
          <button
            key={n}
            className={
              'choice' +
              (feedback ? (n === 0 ? ' right-answer' : item.pick === n ? ' missed-answer' : '') : '')
            }
            disabled={feedback}
            aria-pressed={item.pick === n}
            onClick={() => send({ type: 'pick', choice: n })}
          >
            <b>{'ABCD'[i]}</b>
            {getCase(item.id).options[n]}
            {feedback ? (
              n === 0 ? (
                <Checked size={18} aria-label="Correct answer" />
              ) : item.pick === n ? (
                <X size={18} aria-label="Your answer" />
              ) : null
            ) : (
              item.pick === n && <Check size={18} />
            )}
          </button>
        ))
      )}
      {feedback && s.stream && <QuickFeedback key={index} item={item} />}
      {feedback && linked && !timed && !s.stream && (
        <div className="row spread save-linked">
          <span>{lessonMap.get(getCase(item.id).lessonId)?.title}</span>
          <SaveLesson id={getCase(item.id).lessonId} />
        </div>
      )}
      {step?.complete && (
        <div className="row spread save-linked">
          <button className="text read-linked" onClick={() => learn(step.id)}>
            <Book size={17} /> Read lesson
          </button>
          <SaveLesson id={step.id} />
        </div>
      )}
      {next && (
        <div className="lesson-ready row spread">
          <div className="grow">
            <small>Next lesson · {next.area}</small>
            <strong>{next.title}</strong>
          </div>
          <button className="secondary" onClick={() => learn(next.id)}>
            Next lesson <Arrow size={15} />
          </button>
        </div>
      )}
      {(canAnswer || feedback) && (
        <div className="row spread actions">
          {!timed && !feedback ? (
            <label>
              <input type="checkbox" checked={!!item.unsure} onChange={() => send({ type: 'unsure' })} />{' '}
              I’m unsure
            </label>
          ) : step?.complete ? (
            <small>
              Lesson complete. Continue with your selected{' '}
              {s.stream?.topics?.length ? 'topics' : 'sections'}.
            </small>
          ) : s.stream && linked ? (
            <>
              <button className="text read-linked" onClick={() => learn(getCase(item.id).lessonId)}>
                <Book size={17} />
                Read lesson<span> · {lessonMap.get(getCase(item.id).lessonId)?.title}</span>
              </button>
              <SaveLesson id={getCase(item.id).lessonId} />
            </>
          ) : (
            <small>
              {timed
                ? 'Timer keeps running if you exit.'
                : !linked
                  ? 'Clinical review pending'
                  : 'Explain why the other choices don’t fit.'}
            </small>
          )}
          <button
            className="primary"
            disabled={item.pick === undefined}
            onClick={() => send({ type: 'advance' })}
          >
            {!timed && !feedback
              ? 'Check answer'
              : s.stream
                ? step?.complete
                  ? 'Continue practice'
                  : 'Next question'
                : phase === 'check' || index === total - 1
                  ? timed
                    ? 'Review answers'
                    : 'See results'
                  : 'Next case'}{' '}
            <Arrow size={16} />
          </button>
        </div>
      )}
      {canAnswer && !feedback && (
        <small className="key-hint">
          Use A–D to choose an answer.{timed ? ' Press F to flag.' : ''}
        </small>
      )}
    </>
  )
}
