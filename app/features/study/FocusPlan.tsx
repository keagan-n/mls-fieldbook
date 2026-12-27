import { Guide } from '../exams/Guide'
import { useState } from 'react'
import { ExamSwitch } from '../../components/ExamSwitch'
import { practiceAreas, studyBank } from '../../core/library'
import { validPlan, planFor, savePlan, blueprints, priorityWeight } from '../../core/plan'
import { useApp } from '../../shell/context'
import { Modal, SubjectIcon } from '../../components/Common'
import { Check, Cap, Right, Target } from '../../components/Icons'

export function SectionList({
  value,
  change,
  choose,
}: {
  choose?: () => void
  value: string[]
  change: (sections: string[]) => void
}) {
  const { temporary, profile } = useApp()
  const areas = practiceAreas().sort(
    (a, b) => priorityWeight(profile.plan?.target, b) - priorityWeight(profile.plan?.target, a),
  )
  const all = areas.every((a) => value.includes(a))
  return (
    <section className="picker">
      <div className="row spread">
        <h1>Choose sections</h1>
        <button className="text" onClick={() => change(all ? [] : areas.slice())}>
          {all ? 'Clear all' : 'Select all'}
        </button>
      </div>
      <div className="row spread picker-caption">
        <p>
          {temporary ? 'Your choices apply until you close the app.' : 'We’ll remember your choices.'}
        </p>
        {choose && (
          <button disabled={!value.length} className="text" onClick={choose}>
            <Target size={16} />
            Choose topics
          </button>
        )}
      </div>
      <div className="section-options" role="group" aria-label="Sections for practice">
        {areas.map((area) => (
          <label key={area}>
            <SubjectIcon area={area} />
            <span className="grow">{area}</span>
            <input
              type="checkbox"
              checked={value.includes(area)}
              onChange={() =>
                change(areas.filter((a) => (a === area ? !value.includes(a) : value.includes(a))))
              }
            />
          </label>
        ))}
      </div>
    </section>
  )
}

export function Goal({ close }: { close: () => void }) {
  const { profile, update } = useApp()
  const [guide, setGuide] = useState(false)
  const [selected, select] = useState(profile.plan?.target ?? 'ASCP')
  const [drafts, setDrafts] = useState(() => ({
    ASCP: planFor(profile, 'ASCP'),
    AMT: planFor(profile, 'AMT'),
  }))
  const plan = drafts[selected]
  const set = (next: typeof plan) => setDrafts({ ...drafts, [selected]: next })
  const [recall, toggle] = useState(!!profile.recallFirst)
  if (guide) return <Guide initial={plan.target} close={() => setGuide(false)} />
  return (
    <Modal title="Your exam" onClose={close}>
      <ExamSwitch value={plan.target ?? 'ASCP'} set={select} />
      <p>
        Each exam remembers its own sections, topics and date. Your answers and reading progress carry
        across both.
      </p>
      <details className="reveal focus-weights">
        <summary>{selected} study priorities</summary>
        {blueprints[selected].map((row) => (
          <div className="row spread" key={row.title}>
            <span>{row.title}</span>
            <strong>{row.share}</strong>
          </div>
        ))}
        <small>
          These percentages describe the exam. Study balances available questions with your selections
          and review needs.{' '}
          {selected === 'AMT' &&
            'Find coagulation in Hematology, immunohematology in Blood banking and general laboratory in Lab operations.'}
        </small>
        {practiceAreas().length < 7 && (
          <small>Practice is currently available in {practiceAreas().length} of 7 subject groups.</small>
        )}
        {studyBank.some((q) => q.local) && (
          <small>Microbiology coverage is limited. Check the available cases in Custom practice.</small>
        )}
      </details>
      {profile.session && profile.session.phase !== 'done' && (
        <small>
          Finish your current set to start the new selection. An active timer keeps its original
          deadline.
        </small>
      )}
      <p>Fieldbook uses {plan.target === 'AMT' ? 60 : 90} seconds per question for timed practice.</p>
      <label className="goal-date">
        Exam date <small>Optional</small>
        <input
          type="date"
          value={plan.examDate}
          onChange={(e) => set({ ...plan, examDate: e.target.value })}
        />
      </label>
      <label className="adjust">
        <input type="checkbox" checked={recall} onChange={(e) => toggle(e.target.checked)} />
        Hide choices until I’m ready
      </label>
      <small>
        In continuous practice, try to recall an answer before you see the options. Changes apply to the
        next question.
      </small>
      <button
        className="primary goal-save"
        disabled={!validPlan(plan)}
        onClick={() => {
          update((p) => ({
            ...savePlan(p, plan),
            alternatePlan: drafts[selected === 'AMT' ? 'ASCP' : 'AMT'],
            recallFirst: recall,
          }))
          close()
        }}
      >
        Save preferences <Check size={17} />
      </button>
      <button className="text guide-link" onClick={() => setGuide(true)}>
        <Cap size={17} />
        About timed practice <Right size={15} />
      </button>
    </Modal>
  )
}
