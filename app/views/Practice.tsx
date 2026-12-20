import { useEffect, useRef, useState } from 'react'
import { Arrow, Check, Clock, Flag, X, Checked, Notebook, Book, Left, Stop } from '../components/Icons'
import { Brand, DataTable, SaveCase, Sources } from '../components/Common'
import { useApp } from '../core/context'
import { getCase, lessonMap, areas, secondsPerCase } from '../core/library'
import {
  breakdown,
  correct,
  formatClock,
  pacing,
  transition,
  type Item,
  type Session,
  type Action,
} from '../core/study'
import { priorities } from '../core/plan'
import { ReadingList, SaveLesson } from './ReadingList'
import { followingLesson } from '../core/reading'
import { continuePractice, lessonStep, LESSON_RUN } from '../core/adaptive'

import { Calc } from '../components/Calculator'
function Notes({ id }: { id: string }) {
  const { profile, update } = useApp()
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
          value={rule}
          placeholder="Write a rule in your own words. Avoid personal or patient information."
          onChange={(e) => edit(reason, e.target.value)}
        />
      </label>
      <small>Saved on this device under Review.</small>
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
          <p>{q.why[n]}</p>
        </div>
      ))}
      <details className="reveal">
        <summary>Sources and case ID · {q.id}</summary>
        <Sources links={q.sources} />
      </details>
      <Notes id={q.id} />
      {link && (
        <button className="text" onClick={() => learn(q.lessonId)}>
          <Book size={16} />
          Read lesson · {lessonMap.get(q.lessonId)?.title}
        </button>
      )}
    </div>
  )
}
function Stem({ id }: { id: string }) {
  const q = getCase(id)
  return (
    <>
      <h2 className="stem">{q.stem}</h2>
      {q.table && <DataTable label="Case findings" rows={q.table} />}
    </>
  )
}
function Timing({ s }: { s: Session }) {
  const t = pacing(s)
  return (
    <div className="timing">
      <div>
        <strong>{formatClock(t.total / 1000)}</strong>
        <small>Total time</small>
      </div>
      <div>
        <strong>{t.average === undefined ? '—' : t.average + ' s'}</strong>
        <small>First pass · {t.target} s pace</small>
      </div>
      <div>
        <strong>{t.review === undefined ? '—' : formatClock(t.review / 1000)}</strong>
        <small>End review</small>
      </div>
      <div>
        <strong>{t.revised}</strong>
        <small>Answers changed</small>
      </div>
      {t.revised > 0 && (
        <small>
          {t.gained} changed to correct · {t.lost} changed from correct · {t.revised - t.gained - t.lost}{' '}
          remained incorrect
        </small>
      )}
    </div>
  )
}
function RevisitTopics({ s }: { s: Session }) {
  const { focus, learn, profile } = useApp()
  const important = profile.plan?.subjects ?? priorities
  const topics = profile.plan?.topics ?? []
  const needs = new Map<string, number>()
  for (const i of s.items) {
    if (i.pick === 0 && !i.unsure) continue
    const { lessonId } = getCase(i.id)
    needs.set(lessonId, (needs.get(lessonId) ?? 0) + 1)
  }
  const rank = (id: string) =>
    topics.includes(id) ? 2 : Number(important.includes(lessonMap.get(id)!.area))
  const top = [...needs].sort(([a, x], [b, y]) => rank(b) - rank(a) || y - x).slice(0, 3)
  if (!top.length) return null
  return (
    <section className="next-topics">
      <h2>What to revisit</h2>
      <p>Missed, unsure or unanswered cases, with your study selections first.</p>
      {top.map(([id, n]) => {
        const l = lessonMap.get(id)!
        return (
          <div className="row" key={id}>
            <div className="grow">
              <strong>{l.title}</strong>
              <small>
                {l.area} · {n} to revisit
              </small>
            </div>
            <button className="text" onClick={() => learn(id)}>
              Read lesson
            </button>
            <button className="secondary" onClick={() => focus(l.area, id)}>
              Practice <Arrow size={15} />
            </button>
          </div>
        )
      })}
    </section>
  )
}
function AnswerRow({ t, i }: { t: Item; i: number }) {
  const { profile, toggleSave } = useApp()
  const [open, show] = useState(false)
  const q = getCase(t.id)
  return (
    <details className="result" onToggle={(e) => show(e.currentTarget.open)}>
      <summary>
        <span className="grow">
          {i + 1}. {q.topic}
          <small>
            {q.area}
            {t.elapsed !== undefined ? ' · ' + Math.round(t.elapsed / 1000) + ' s' : ''}
            {t.firstPick !== undefined && t.firstPick !== t.pick ? ' · Changed in review' : ''}
          </small>
        </span>
        {t.flagged && <Flag size={17} />}
        <b className={t.pick === 0 ? 'yes' : 'no'}>
          {t.pick === 0 ? 'Correct' : t.pick === undefined ? 'Unanswered' : 'Missed'}
        </b>
      </summary>
      {open && (
        <>
          <Stem id={t.id} />
          <SaveCase saved={profile.saved.includes(t.id)} toggle={() => toggleSave(t.id)} />
          <Explanation item={t} link />
        </>
      )}
    </details>
  )
}
export function Results({ s, exit }: { s: Session; exit: () => void }) {
  const { continuous, profile } = useApp()
  const [filter, setFilter] = useState('All')
  const [subject, select] = useState('')
  const present = areas.filter((a) => s.items.some((i) => getCase(i.id).area === a))
  const missed = s.items.filter((i) => i.pick !== undefined && i.pick !== 0).length
  const unanswered = s.items.filter((i) => i.pick === undefined).length
  return (
    <main className="workspace results">
      <div className="row spread">
        <strong>{s.title}</strong>
        <button onClick={exit}>
          <Left size={17} />
          Back
        </button>
      </div>
      <h1>
        {correct(s)} / {s.items.length} correct
      </h1>
      <p>
        {s.expired ? 'Time expired. ' : ''}
        {missed} missed · {unanswered} unanswered · {s.items.filter((i) => i.unsure).length} unsure
      </p>
      <p>
        {unanswered > 0
          ? 'Unanswered cases count toward this total but stay out of your answer history. '
          : ''}
        Practice scores don’t predict a certification result.
      </p>
      {s.deadline && <Timing s={s} />}
      <details className="reveal" open={s.mode === 'Exam'}>
        <summary>Breakdown by subject</summary>
        {breakdown(s).map(([area, items]) => (
          <div className="row spread" key={area}>
            <span>{area}</span>
            <strong>
              {items.filter((t) => t.pick === 0).length} / {items.length}
            </strong>
          </div>
        ))}
      </details>
      {s.stream && (!profile.session || profile.session.phase === 'done') && (
        <button
          className="secondary"
          onClick={() => continuous(profile.plan?.subjects ?? s.stream!.subjects)}
        >
          Keep practicing <Arrow size={16} />
        </button>
      )}
      <RevisitTopics s={s} />
      <div className="row spread result-heading">
        <h2>Review answers</h2>
        {present.length > 1 && (
          <select aria-label="Results subject" value={subject} onChange={(e) => select(e.target.value)}>
            <option value="">All subjects</option>
            {present.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        )}
      </div>
      <div className="chips">
        {[
          'All',
          'Incorrect',
          ...(unanswered ? ['Unanswered'] : []),
          ...(s.deadline ? ['Flagged', 'Changed', 'Over pace'] : ['Unsure']),
        ].map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f}
          </button>
        ))}
      </div>
      <div className="result-list" key={filter + subject}>
        {s.items.map((t, i) => {
          if (subject && getCase(t.id).area !== subject) return null
          if (
            (filter === 'Incorrect' && (t.pick === 0 || t.pick === undefined)) ||
            (filter === 'Flagged' && !t.flagged) ||
            (filter === 'Unsure' && !t.unsure) ||
            (filter === 'Unanswered' && t.pick !== undefined) ||
            (filter === 'Changed' && (t.firstPick === undefined || t.firstPick === t.pick)) ||
            (filter === 'Over pace' && (t.elapsed ?? 0) <= secondsPerCase(s.target) * 1000)
          )
            return null
          return <AnswerRow key={i} t={t} i={i} />
        })}
      </div>
      <button className="primary" onClick={exit}>
        Done reviewing
      </button>
    </main>
  )
}

function QuickFeedback({ item }: { item: Item }) {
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
        {choice !== 0 && (
          <p>
            <strong className="no">Your answer</strong> · {q.why[choice]}
          </p>
        )}
        {(item.unsure || choice !== 0) && <small>Marked for review</small>}
      </div>
      <details className="reveal">
        <summary>Why the other choices don’t fit</summary>
        {item.order
          .filter((n) => n !== 0 && n !== choice)
          .map((n) => (
            <div key={n} className="why">
              <strong>
                {'ABCD'[item.order.indexOf(n)]}. {q.options[n]}
              </strong>
              <p>{q.why[n]}</p>
            </div>
          ))}
      </details>
      <Notes id={item.id} />
      <details className="reveal">
        <summary>Sources and case ID · {q.id}</summary>
        <Sources links={q.sources} />
      </details>
    </div>
  )
}

export function Practice({ exit }: { exit: () => void }) {
  const { profile, update, toggleSave, finish, learn } = useApp()
  const s = profile.session!
  const { items, index, phase, deadline } = s,
    item = items[index],
    total = items.length
  const [now, setNow] = useState(Date.now())
  const [flaggedOnly, onlyFlags] = useState(false)
  const focus = useRef<HTMLElement>(null)
  const finished = phase === 'done',
    feedback = phase === 'feedback',
    timed = !!deadline
  const step = lessonStep(s)
  const next = step?.complete
    ? followingLesson(profile, step.id, s.stream!.subjects, s.stream!.topics)
    : undefined
  const canAnswer = !!item && !feedback && (timed || item.revealed)
  function send(action: Action) {
    const at = Date.now()
    if (action.type === 'advance' && feedback && s.stream) {
      update((prev) => continuePractice(prev, at))
      return
    }
    update((prev) => transition(prev, action, at))
  }
  useEffect(() => {
    if (!deadline || finished) return
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [deadline, finished])
  useEffect(() => {
    window.scrollTo(0, 0)
    focus.current?.focus({ preventScroll: true })
  }, [index, phase])
  useEffect(() => {
    if (finished) return
    function key(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return
      if (
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.repeat ||
        (e.target instanceof HTMLElement &&
          e.target.closest('input,textarea,select,summary,dialog,.calculator'))
      )
        return
      const position = 'abcd'.indexOf(e.key.toLowerCase())
      if (timed && item && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        send({ type: 'flag' })
      }
      if (canAnswer && position !== -1) {
        e.preventDefault()
        send({ type: 'pick', choice: item.order[position] })
      }
      if (
        e.key === 'Enter' &&
        (!(e.target instanceof HTMLButtonElement) || e.target.classList.contains('choice')) &&
        item
      ) {
        e.preventDefault()
        if (!canAnswer && !feedback) send({ type: 'reveal' })
        else if (item.pick !== undefined) send({ type: 'advance' })
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  })
  if (finished) return null
  const clock = deadline && (
    <span role="timer" className={'row timer ' + (deadline - now < 60000 ? 'no' : '')}>
      <Clock size={18} />
      {formatClock((deadline - now) / 1000)}
    </span>
  )
  return (
    <>
      <header className="session-bar">
        <div className="wrap row spread">
          <Brand />
          <strong>{s.title}</strong>
          <div className="row session-buttons">
            {s.stream && (feedback || index > 0) && (
              <button className="text" onClick={finish}>
                <Stop size={17} />
                Finish &amp; review
              </button>
            )}
            <button className="secondary" onClick={exit}>
              Save &amp; exit <X size={17} />
            </button>
          </div>
        </div>
      </header>
      <main className={'workspace' + (s.stream ? ' continuous' : '')} ref={focus} tabIndex={-1}>
        {index === -1 ? (
          <>
            <div className="row spread">
              <h1>Review answers</h1>
              {clock}
            </div>
            <p>You’ve answered every case. Select a number to change an answer before submitting.</p>
            <div className="chips">
              <button aria-pressed={!flaggedOnly} onClick={() => onlyFlags(false)}>
                All · {total}
              </button>
              <button aria-pressed={flaggedOnly} onClick={() => onlyFlags(true)}>
                <Flag size={16} />
                {items.filter((i) => i.flagged).length} flagged
              </button>
            </div>
            {flaggedOnly && !items.some((i) => i.flagged) && (
              <p>No flags remain. Show all answers to review another case.</p>
            )}
            <div className="grid">
              {items.map((t, i) =>
                flaggedOnly && !t.flagged ? null : (
                  <button
                    className={t.flagged ? 'primary' : 'secondary'}
                    key={i}
                    aria-label={'Case ' + (i + 1) + (t.flagged ? ', flagged' : '')}
                    onClick={() => send({ type: 'revisit', index: i })}
                  >
                    {i + 1}
                    {t.flagged && <Flag size={14} />}
                  </button>
                ),
              )}
            </div>
            <div className="submit-area row spread">
              <small>Submitting ends the timer and locks your answers.</small>
              <button className="primary" onClick={() => send({ type: 'submit' })}>
                Submit session
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="row spread info">
              <strong>
                {s.stream ? 'Question ' + (index + 1) : 'Case ' + (index + 1) + ' of ' + total}
              </strong>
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
              {timed && phase === 'answer' && (
                <small className="pace">
                  {Math.max(0, Math.floor((deadline! - now) / 1000 / (total - index)))} s available per
                  remaining case
                </small>
              )}
              {!timed && (
                <div className="row lesson-tools">
                  <ReadingList
                    place="practice"
                    currentLesson={feedback ? getCase(item.id).lessonId : undefined}
                  />
                  <Calc key={item.id} />
                </div>
              )}
              {timed && s.target !== 'AMT' && <Calc key={item.id} />}
            </div>
            <Stem id={item.id} />
            {feedback && !s.stream ? (
              <Explanation key={item.id} item={item} link />
            ) : !canAnswer && !feedback ? (
              <div className="prompt">
                <p>Which finding matters most? Predict your answer before reading the choices.</p>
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
                    (feedback
                      ? n === 0
                        ? ' right-answer'
                        : item.pick === n
                          ? ' missed-answer'
                          : ''
                      : '')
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
            {feedback && !timed && !s.stream && (
              <div className="row spread save-linked">
                <span>{lessonMap.get(getCase(item.id).lessonId)?.title}</span>
                <SaveLesson id={getCase(item.id).lessonId} />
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
                    <input
                      type="checkbox"
                      checked={!!item.unsure}
                      onChange={() => send({ type: 'unsure' })}
                    />{' '}
                    I’m unsure
                  </label>
                ) : s.stream ? (
                  <>
                    <button
                      className="text read-linked"
                      onClick={() => learn(getCase(item.id).lessonId)}
                    >
                      <Book size={17} />
                      Read lesson<span> · {lessonMap.get(getCase(item.id).lessonId)?.title}</span>
                    </button>
                    <SaveLesson id={getCase(item.id).lessonId} />
                  </>
                ) : (
                  <small>
                    {timed
                      ? 'Timer keeps running if you exit.'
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
                      ? 'Next question'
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
        )}
      </main>
    </>
  )
}
