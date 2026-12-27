import { useState } from 'react'
import { Arrow, Flag, Left } from '../../components/Icons'
import { SaveCase } from '../../components/Common'
import { useApp } from '../../shell/context'
import {
  getCase,
  lessonMap,
  topicIndex,
  primaryTopic,
  areas,
  secondsPerCase,
  reserved,
} from '../../core/library'
import { breakdown, correct, formatClock, pacing } from '../../core/study'
import { type Item, type Session } from '../../core/profile'
import { priorities } from '../../core/plan'

import { Explanation } from './Feedback'
import { Stem } from './Question'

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
    const lessonId = primaryTopic(getCase(i.id), profile.plan?.target)
    if (!topicIndex.has(lessonId)) continue
    needs.set(lessonId, (needs.get(lessonId) ?? 0) + 1)
  }
  const rank = (id: string) =>
    topics.includes(id) ? 2 : Number(important.includes(topicIndex.get(id)!.area))
  const top = [...needs].sort(([a, x], [b, y]) => rank(b) - rank(a) || y - x).slice(0, 3)
  if (!top.length) return null
  return (
    <section className="next-topics">
      <h2>What to revisit</h2>
      <p>Missed, unsure or unanswered cases, with your study selections first.</p>
      {top.map(([id, n]) => {
        const l = topicIndex.get(id)!
        return (
          <div className="row" key={id}>
            <div className="grow">
              <strong>{l.title}</strong>
              <small>
                {l.area} · {n} to revisit
              </small>
            </div>
            {lessonMap.has(id) && (
              <button className="text" onClick={() => learn(id)}>
                Read lesson
              </button>
            )}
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
          <Stem id={t.id} reviewed />
          {!reserved(t.id) && (
            <SaveCase saved={profile.saved.includes(t.id)} toggle={() => toggleSave(t.id)} />
          )}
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
  const visible = s.items
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => {
      if (subject && getCase(t.id).area !== subject) return false
      if (
        (filter === 'Incorrect' && (t.pick === 0 || t.pick === undefined)) ||
        (filter === 'Flagged' && !t.flagged) ||
        (filter === 'Unsure' && !t.unsure) ||
        (filter === 'Unanswered' && t.pick !== undefined) ||
        (filter === 'Changed' && (t.firstPick === undefined || t.firstPick === t.pick)) ||
        (filter === 'Over pace' && (t.elapsed ?? 0) <= secondsPerCase(s.target) * 1000)
      )
        return false
      return true
    })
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
        {s.mode === 'Exam' && 'This short mock covers selected subjects. '}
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
        {visible.length ? (
          visible.map(({ t, i }) => <AnswerRow key={i} t={t} i={i} />)
        ) : (
          <div className="row spread no-results">
            <p role="status">No cases match this filter.</p>
            <button
              className="text"
              onClick={() => {
                setFilter('All')
                select('')
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
      <button className="primary" onClick={exit}>
        Done reviewing
      </button>
    </main>
  )
}
