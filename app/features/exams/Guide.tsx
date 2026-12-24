import { useState } from 'react'
import {
  calendarText,
  defaultPlan,
  availablePlan,
  focusLabel,
  focusSession,
  focusSet,
} from '../../core/plan'
import {
  areas,
  caseCount,
  getCase,
  mockExams,
  studyBank,
  openable,
  secondsPerCase,
  type Credential,
} from '../../core/library'
import { useApp } from '../../shell/context'
import { Modal } from '../../components/Common'
import { Arrow, Calendar, Clock } from '../../components/Icons'

export function Guide({ close, initial }: { close: () => void; initial?: Credential }) {
  const { profile } = useApp()
  const target = initial ?? profile.plan?.target ?? 'ASCP'
  return (
    <Modal title="Timed practice" onClose={close}>
      <p>
        Fieldbook allows {secondsPerCase(target)} seconds per question with your {target} setting. The
        clock keeps running after you leave.
      </p>
      <p>
        Use your study selections to build a timed set. After submission, review the answer, its
        explanation and the textbook pages.
      </p>
      <p>
        Short mock exams use separate questions and a fixed subject mix. Your study selections apply to
        timed sets only. The clock includes answer review. Scores don’t predict certification results.
      </p>
    </Modal>
  )
}
function MockPicker({ preferred }: { preferred: Credential }) {
  const { profile, start, showResults, resume, go } = useApp()
  const [selected, choose] = useState('')
  const options = (['ASCP', 'AMT'] as const).flatMap((target) =>
    mockExams.filter((f) => f.target === target),
  )
  const current = profile.session
  const active =
    current?.mode === 'Exam' && openable(current)
      ? options.find(
          (f) =>
            f.ids.length === current.items.length && current.items.every((i) => f.ids.includes(i.id)),
        )
      : undefined
  const form =
    options.find((f) => f.title === selected) ??
    active ??
    options.find((f) => f.target === preferred) ??
    options[0]
  if (!form)
    return (
      <section className="panel">
        <h2>Short mock exams</h2>
        <p>No complete mock exam is available in your library.</p>
        {studyBank.length > 0 && (
          <button className="text" onClick={() => go('Progress', 'library')}>
            Check library <Arrow size={15} />
          </button>
        )}
      </section>
    )
  const items = form.ids.map(getCase)
  const seconds = items.length * secondsPerCase(form.target)
  const time = Math.floor(seconds / 60) + ' min' + (seconds % 60 ? ' ' + (seconds % 60) + ' sec' : '')
  const prior = profile.recent.find(
    (s) =>
      s.mode === 'Exam' &&
      s.items.length === form.ids.length &&
      s.items.every((i) => form.ids.includes(i.id)) &&
      openable(s),
  )
  const running = current?.mode === 'Exam' && current.phase !== 'done'
  const same = running && active === form
  const subjects = areas
    .map((area) => ({ area, count: items.filter((q) => q.area === area).length }))
    .filter((s) => s.count)
  return (
    <section className="panel mock-picker" aria-label="Short mock exams">
      <div className="row spread">
        <label htmlFor="mock-form">Short mock exam</label>
        <small>
          {options.length} {options.length === 1 ? 'form' : 'forms'} available
        </small>
      </div>
      <select id="mock-form" value={form.title} onChange={(e) => choose(e.target.value)}>
        {options.map((f) => (
          <option key={f.title} value={f.title}>
            {f.title}
          </option>
        ))}
      </select>
      <div aria-live="polite">
        <div className="row mock-summary">
          <Clock size={17} />
          <strong>
            {items.length} questions · {time}
          </strong>
          <span>{secondsPerCase(form.target)} seconds per question</span>
        </div>
        <ul className="mock-subjects">
          {subjects.map(({ area, count }) => (
            <li key={area}>
              {area}
              <b>{count}</b>
            </li>
          ))}
        </ul>
      </div>
      <p>
        {form.local
          ? 'Uses questions from your textbook library.'
          : 'Uses the included textbook-based questions.'}{' '}
        These short forms cover selected subjects. Review flagged answers before time runs out.
        Explanations appear after submission.
      </p>
      <div className="row spread">
        <button className="primary" onClick={() => (same ? resume() : start(items, form.title, 'Exam'))}>
          {same ? 'Resume mock exam' : prior ? 'Retake mock exam' : 'Start mock exam'}{' '}
          <Arrow size={17} />
        </button>
        {prior && !running && (
          <button className="text" onClick={() => showResults(prior)}>
            Last result · {prior.items.filter((i) => i.pick === 0).length} / {prior.items.length}
          </button>
        )}
      </div>
      <small>
        Independent practice · No professional MLS review. Scores do not predict exam results.
      </small>
    </section>
  )
}

export function Exams() {
  const { profile, history, start, now, goal, go } = useApp()
  const plan = availablePlan(profile.plan ?? defaultPlan())
  const [length, change] = useState(10)
  const { size, selected } = focusSet({ ...plan, size: length }, history, now)
  return (
    <section className="sub exams">
      <div className="row spread">
        <h1>Exams</h1>
        <button className="text" onClick={goal}>
          <Calendar size={16} />
          {calendarText(plan.examDate, now)}
        </button>
      </div>
      <MockPicker key={plan.target} preferred={plan.target ?? 'ASCP'} />
      {studyBank.length > 0 ? (
        <div className="panel">
          <h2>Timed set</h2>
          <p>
            {focusLabel(plan)} · {caseCount(selected.length)}
          </p>
          {size > 0 && (
            <>
              <p>
                Draw from your regular practice questions at the {plan.target ?? 'ASCP'} pace. The timer
                keeps running if you leave.
              </p>
              <div className="chips">
                {[5, 10, 25, 50, 75, 100, selected.length]
                  .filter((n, i, a) => n <= Math.min(100, selected.length) && a.indexOf(n) === i)
                  .map((n) => (
                    <button key={n} aria-pressed={size === n} onClick={() => change(n)}>
                      {caseCount(n)}
                    </button>
                  ))}
              </div>
              <button
                className="primary"
                onClick={() =>
                  start(
                    focusSession({ ...plan, size: length }, history, Date.now()),
                    'Timed set',
                    'Timed',
                  )
                }
              >
                Start {caseCount(size)} · {(size * secondsPerCase(plan.target)) / 60} min{' '}
                <Arrow size={17} />
              </button>
            </>
          )}
          <button className="text" onClick={() => go('Study')}>
            Change study selections
          </button>
        </div>
      ) : (
        <button className="text" onClick={() => go('Progress', 'library')}>
          Check library
        </button>
      )}
    </section>
  )
}
