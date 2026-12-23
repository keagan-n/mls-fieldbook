import { Guide } from '../exams/Guide'
import { useState } from 'react'
import { ExamSwitch } from '../../components/ExamSwitch'
import { areas } from '../../core/library'
import { defaultPlan, validPlan } from '../../core/plan'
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
  const { temporary } = useApp()
  const all = value.length === areas.length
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
  const [plan, set] = useState(profile.plan ?? defaultPlan())
  const [recall, toggle] = useState(!!profile.recallFirst)
  if (guide) return <Guide initial={plan.target} close={() => setGuide(false)} />
  return (
    <Modal title="Your exam" onClose={close}>
      <ExamSwitch value={plan.target ?? 'ASCP'} set={(target) => set({ ...plan, target })} />
      <p>
        {plan.target === 'AMT'
          ? '210 questions in 3 hours 30 minutes.'
          : '100 questions in 2 hours 30 minutes.'}{' '}
        This sets your practice exam and timed pace.
      </p>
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
          update((p) => ({ ...p, plan, recallFirst: recall }))
          close()
        }}
      >
        Save preferences <Check size={17} />
      </button>
      <button className="text guide-link" onClick={() => setGuide(true)}>
        <Cap size={17} />
        View exam guide <Right size={15} />
      </button>
    </Modal>
  )
}
