import { useEffect, useRef } from 'react'
import { Checked, Notebook, Book } from '../../components/Icons'
import { Sources } from '../../components/Common'
import { useApp } from '../../shell/context'
import { getCase, lessonMap, reserved } from '../../core/library'
import { type Item } from '../../core/profile'

function Notes({ id }: { id: string }) {
  const { profile, update, temporary } = useApp()
  const { reason = '', rule = '' } = profile.notes[id] || {}
  function edit(reason: string, rule: string) {
    update((prev) => ({ ...prev, notes: { ...prev.notes, [id]: { reason, rule } } }))
  }
  return (
    <details className="reveal">
      <summary>
        <Notebook size={18} />
        {reason || rule ? 'My review note' : 'Add a review note'}
      </summary>
      <label>
        What made this difficult?
        <select value={reason} onChange={(e) => edit(e.target.value, rule)}>
          <option value="">Choose a reason</option>
          {[
            'Knowledge gap',
            'Pattern interpretation',
            'Specimen or method',
            'Calculation or units',
            'Misread the case',
            'Guessed correctly',
            'Question needs checking',
          ].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      <label>
        What will you check next time?
        <textarea
          maxLength={700}
          onFocus={(e) => {
            const el = e.currentTarget
            if (el.getBoundingClientRect().bottom > window.innerHeight - 110)
              el.scrollIntoView({ block: 'center' })
          }}
          value={rule}
          placeholder="Write a rule in your own words. Avoid personal or patient information."
          onChange={(e) => edit(reason, e.target.value)}
        />
      </label>
      <small>
        {temporary
          ? 'Temporary note. Export your progress before closing.'
          : 'Saved on this device under Review.'}
      </small>
    </details>
  )
}
export function Explanation({ item, link = false }: { item: Item; link?: boolean }) {
  const { learn } = useApp()
  const { pick, order } = item,
    q = getCase(item.id)
  const right = pick === 0
  return (
    <div className="feedback">
      <h3 className={right ? 'yes' : 'no'}>
        {right ? <Checked size={20} /> : null}
        {right ? 'Correct' : pick === undefined ? 'Unanswered' : 'Review the key finding'}
      </h3>
      {[0, ...order.filter((n) => n !== 0)].map((n) => (
        <div key={n} className={'why ' + (n === 0 ? 'right' : n === pick ? 'wrong' : '')}>
          <strong>
            {'ABCD'[order.indexOf(n)]}. {q.options[n]}
          </strong>
          {n === 0 && <small>Correct answer{right ? ' · Your choice' : ''}</small>}
          {n === pick && !right && <small>Your choice</small>}
          {q.why[n] && <p>{q.why[n]}</p>}
        </div>
      ))}
      <details className="reveal">
        <summary>
          {q.sources.length ? 'Sources and case ID' : 'Case ID'} · {q.id}
        </summary>
        {q.sources.length ? <Sources links={q.sources} /> : <p>{q.topic}</p>}
      </details>
      {q.teachingNote && <p className="study-note">{q.teachingNote}</p>}
      {q.local ? (
        <small>Textbook answer · Clinical review pending</small>
      ) : (
        <small>Fieldbook question based on textbook passages</small>
      )}
      {!reserved(q.id) && <Notes id={q.id} />}
      {link && lessonMap.has(q.lessonId) && (
        <button className="text" onClick={() => learn(q.lessonId)}>
          <Book size={16} />
          Read lesson · {lessonMap.get(q.lessonId)?.title}
        </button>
      )}
    </div>
  )
}
export function QuickFeedback({ item }: { item: Item }) {
  const key = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Wait for question navigation to reset the scroll position, then keep
    // the answer and its explanation clear of the sticky action buttons.
    const frame = requestAnimationFrame(() => {
      const box = key.current?.getBoundingClientRect()
      if (!box) return
      const toolbar = key.current?.closest('main')?.querySelector('.actions')?.getBoundingClientRect()
      const bottom = Math.min(window.innerHeight, toolbar?.top ?? Infinity) - 20
      const offset = Math.min(box.top - 24, box.bottom - bottom)
      if (offset > 0) window.scrollBy({ top: offset, behavior: 'instant' })
    })
    return () => cancelAnimationFrame(frame)
  }, [item.id])
  const q = getCase(item.id),
    choice = item.pick!
  return (
    <div className="feedback concise">
      <div className="answer-key" role="status" ref={key}>
        <h3 className="yes">
          {choice === 0 ? (
            <>
              <Checked size={19} />
              Correct
            </>
          ) : (
            <>
              Correct answer · {'ABCD'[item.order.indexOf(0)]}. {q.options[0]}
            </>
          )}
        </h3>
        <p>{q.why[0]}</p>
        {choice !== 0 && q.why[choice] && (
          <p>
            <strong className="no">Your answer</strong> · {q.why[choice]}
          </p>
        )}
        {(item.unsure || choice !== 0) && <small>Marked for review</small>}
      </div>
      {q.why.slice(1).some(Boolean) && (
        <details className="reveal">
          <summary>Why the other choices don’t fit</summary>
          {item.order
            .filter((n) => n !== 0 && n !== choice)
            .map((n) => (
              <div key={n} className="why">
                <strong>
                  {'ABCD'[item.order.indexOf(n)]}. {q.options[n]}
                </strong>
                {q.why[n] && <p>{q.why[n]}</p>}
              </div>
            ))}
        </details>
      )}
      {q.teachingNote && <p className="study-note">{q.teachingNote}</p>}
      {q.local ? (
        <small>Textbook answer · Clinical review pending</small>
      ) : (
        <small>Fieldbook question based on textbook passages</small>
      )}
      <Notes id={item.id} />

      <details className="reveal">
        <summary>
          {q.sources.length ? 'Sources and case ID' : 'Case ID'} · {q.id}
        </summary>
        {q.sources.length ? <Sources links={q.sources} /> : <p>{q.topic}</p>}
      </details>
    </div>
  )
}
