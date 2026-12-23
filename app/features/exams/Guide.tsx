import {
  areas,
  officialName,
  forms,
  studyBank,
  getCase,
  weighting,
  guide,
  checkpoints,
  lessons,
  amtAreas,
  amtGuide,
  amtForm,
  type Credential,
} from '../../core/library'
import { shuffle } from '../../core/schedule'
import { calendarText, defaultPlan, focusLabel, focusSession, focusSet } from '../../core/plan'
import { secondsPerCase } from '../../core/library'
import { useApp } from '../../shell/context'
import { Modal, Sources } from '../../components/Common'
import { Arrow, Clock, Check, Calendar, Cap } from '../../components/Icons'
import { useState } from 'react'
import { ExamSwitch } from '../../components/ExamSwitch'

function Distribution({ amt }: { amt: boolean }) {
  return (
    <details className="reveal">
      <summary>{amt ? 'Questions by work area' : 'Exam weights by subject'}</summary>
      {amt
        ? amtAreas.map((a) => (
            <div className="row spread" key={a.name}>
              {a.name}
              <b>{a.count}</b>
            </div>
          ))
        : areas.map((area) => (
            <div className="row spread" key={area}>
              {officialName(area)}
              <b>{weighting(area)}</b>
            </div>
          ))}
    </details>
  )
}
export function Guide({ close, initial }: { close: () => void; initial?: Credential }) {
  const { showExam, profile } = useApp()
  const [target, choose] = useState<Credential>(initial ?? profile.plan?.target ?? 'ASCP')
  const amt = target === 'AMT'
  return (
    <Modal title="MLS exam guide" onClose={close}>
      <ExamSwitch value={target} set={choose} />
      {amt ? (
        <>
          <p>
            AMT allows 3½ hours for 210 questions. That averages one minute per item. Calculators are not
            permitted.
          </p>
          <Distribution amt />
          <p>
            AMT separates coagulation from hematology and splits immunohematology from transfusion
            services. The study library groups those related areas together. The AMT practice exam
            preserves the nine published counts.
          </p>
        </>
      ) : (
        <>
          <p>
            ASCP gives you 150 minutes for 100 questions. Choose one best answer from four before moving
            on. Flag cases to revisit after your first pass, time permitting. An onscreen calculator is
            available.
          </p>
          <Distribution amt={false} />
          <p>
            The real exam adapts to your responses. The passing score of 400 on the 100–999 scale has no
            fixed percentage equivalent.
          </p>
          <p>
            Each of the {forms.length} practice exams has 20 questions per larger subject and 6 or 7 per
            smaller one. Questions are reserved for that form.
          </p>
          <details className="reveal">
            <summary>What changed in the 2026 outline?</summary>
            <p>
              The June 9, 2026 guide uses US regulatory sources and June 2026 rules for donor
              eligibility. Learn the specified calculations and common reference ranges before exam day.
              Other ranges may be provided as needed.
            </p>
            <p>
              The Study tools in the Library cover calculations and exam ranges. These composite values
              are for exam practice only.
            </p>
          </details>
        </>
      )}
      <details className="reveal">
        <summary>What should I study first?</summary>
        <p>
          Choose sections under Study. Predict your answer, check the explanation and open the related
          lesson. After a miss or an unsure answer, Fieldbook looks for a different case on that topic
          after a gap. Later sessions can include spaced reviews and new checks.
        </p>
        <p>
          The shared study library has {lessons.length} lessons, {studyBank.length} practice cases and{' '}
          {checkpoints.length} delayed checks. Practice exams use separate cases.
        </p>
      </details>
      <p>
        These original exercises await independent clinical review. Some topics, especially microbiology
        techniques and slide recognition, need additional preparation.
      </p>
      <Sources links={amt ? amtGuide : guide} />
      <button className="primary" onClick={() => showExam(target)}>
        Choose a practice exam <Arrow size={17} />
      </button>
    </Modal>
  )
}

export function Exams() {
  const { profile, history, showExam, start, now, showGuide, goal } = useApp()
  const plan = profile.plan ?? defaultPlan()
  const [length, change] = useState(25)
  const { size } = focusSet({ ...plan, size: length }, history, now)
  const amt = plan.target === 'AMT'
  return (
    <section className="sub exams">
      <div className="row spread">
        <h1>Exams</h1>
        <button className="text" onClick={goal}>
          <Calendar size={16} />
          {calendarText(plan.examDate, now)}
        </button>
      </div>
      <p>
        {plan.target ?? 'ASCP'} MLS · Work against the clock and review explanations after submitting.
        Timers continue when you leave the app.
      </p>
      <div className="panel">
        <h2>Full practice exam</h2>
        <strong className="row">
          <Clock size={18} />
          {amt ? '210 questions · 3 hours 30 minutes' : '100 questions · 2 hours 30 minutes'}
        </strong>
        <p>
          {amt
            ? 'One dedicated form across nine work areas. No calculator.'
            : 'Three separate forms across all seven sections. An onscreen calculator is available.'}{' '}
          Shorter sets use the sections or topics you chose in Study.
        </p>
        <button className="primary" onClick={() => showExam()}>
          Choose practice exam <Arrow size={17} />
        </button>
      </div>
      <div className="panel">
        <h2>Timed set</h2>
        <p>{focusLabel(plan)}</p>
        <div className="chips">
          {[10, 25, 50, 75, 100].map((n) => (
            <button key={n} aria-pressed={length === n} onClick={() => change(n)}>
              {n} cases
            </button>
          ))}
        </div>
        <button
          className="secondary"
          onClick={() =>
            start(focusSession({ ...plan, size: length }, history, Date.now()), 'Timed set', 'Timed')
          }
        >
          Start {size} cases · {(size * secondsPerCase(plan.target)) / 60} min <Arrow size={17} />
        </button>
        {size < length && <small>There are {size} distinct practice cases in your selection.</small>}
      </div>
      <button className="text" onClick={showGuide}>
        <Cap size={18} />
        Exam guide
      </button>
    </section>
  )
}

export function Exam({ close, initial }: { close: () => void; initial: Credential }) {
  const { start, history } = useApp()
  const [target, set] = useState<Credential>(initial)
  const amt = target === 'AMT'
  const sets = amt ? [amtForm] : forms
  const unseen = sets.map((set) => set.filter((id) => !history.has(id)).length)
  const [choice, select] = useState(unseen.indexOf(Math.max(...unseen)))
  const [adjust, setAdjust] = useState(true)
  const index = amt ? 0 : choice
  const minutes = amt ? 210 : 150
  function title(n: number) {
    return amt ? 'AMT practice exam' : 'ASCP practice exam ' + (n + 1)
  }
  return (
    <Modal title="Timed practice exam" onClose={close}>
      <div className="exam-options">
        <ExamSwitch
          value={target}
          set={(c) => {
            set(c)
            select(0)
          }}
        />
        <p className="row">
          <Clock size={18} />
          {amt ? '210 cases · 3 hours 30 minutes' : '100 cases · 2 hours 30 minutes'}
        </p>
        <p>
          Answer each case before advancing. Flag answers for a final review. You’ll see explanations
          after you submit.
        </p>
        {sets.map((form, i) => (
          <button key={i} className="choice" aria-pressed={i === index} onClick={() => select(i)}>
            <span className="grow">
              {title(i)}
              <small>
                {unseen[i]} of {form.length} cases unseen
              </small>
            </span>
            {index === i && <Check size={17} />}
          </button>
        ))}
        {amt ? (
          <>
            <Distribution amt />
            <p>
              This set follows AMT’s nine work areas and one-minute average pace. The calculator is off.
              Navigation follows Fieldbook’s practice format.
            </p>
          </>
        ) : (
          <>
            <label className="adjust">
              <input type="checkbox" checked={adjust} onChange={(e) => setAdjust(e.target.checked)} />
              Adjust question order as I answer
            </label>
            <small>
              {adjust
                ? 'When available, a correct answer brings forward a harder case and a miss brings forward an easier one.'
                : 'Cases appear in random order.'}{' '}
              The same 100 cases stay in the set. Difficulty is estimated. This does not reproduce ASCP
              scoring.
            </small>
          </>
        )}
      </div>
      <div className="exam-confirm">
        <p>The timer keeps running even if you leave or close the app.</p>
        <div className="row spread">
          <button onClick={close}>Cancel</button>
          <button
            className="primary"
            disabled={!sets[index]?.length}
            onClick={() =>
              start(shuffle(sets[index]).map(getCase), title(index), 'Exam', !amt && adjust)
            }
          >
            Start {minutes}-minute exam <Arrow size={18} />
          </button>
        </div>
      </div>
    </Modal>
  )
}
