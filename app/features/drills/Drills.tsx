import { useEffect, useRef, useState } from 'react'
import { areas, guide, lessonMap } from '../../core/library'
import { decks, drillSet, startDrills, type Deck, type Exercise } from '../../core/drills'
import { defaultPlan, focusLabel } from '../../core/plan'
import { useApp } from '../../shell/context'
import { Sources } from '../../components/Common'
import { Arrow, Left, Book, Right } from '../../components/Icons'
import { Question, type Mark } from './Question'

const copy = [
  'Explain a concept from memory. Compare your reasoning with the lesson, then decide how well you recalled it.',
  'Work from the measurements and enter a number. Each exercise includes the calculation and units.',
  'Recall the numerical targets in the MLS outline. These are for the exam only. Patient care uses the reporting laboratory’s own limits.',
]

export function Drills({
  deck,
  initialArea,
  close,
}: {
  deck: Deck
  initialArea: string
  close: () => void
}) {
  const { profile, update, now, learn, temporary } = useApp()
  const plan = profile.plan ?? defaultPlan()
  const [area, select] = useState(initialArea)
  const [limit, size] = useState(6)
  const [set, begin] = useState<Exercise[]>([])
  const [results, score] = useState<Mark[]>([])
  const [index, go] = useState(0)
  const { group, selected, due, unseen } = drillSet(deck, area, plan, profile.drills, now)
  const subjectOptions = areas.filter((a) => group.some((d) => d.area === a))
  const card = set[index]
  const count = Math.min(selected.length, limit)
  const heading = useRef<HTMLElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [index, set])
  function record(mark: Mark) {
    const attempt = { ...mark, at: Date.now() }
    score((prev) => [...prev, mark])
    update((prev) => ({ ...prev, drills: [...(prev.drills ?? []), attempt] }))
  }
  const revisit = set.filter((_, i) => results[i] && (!results[i].success || results[i].unsure))
  const topics = new Set(revisit.map((d) => d.lessonId))
  const concept = deck === decks[0]
  const totalDue = drillSet(deck, 'Due', plan, profile.drills, now).due.length
  return (
    <main className="workspace drills" ref={heading} tabIndex={-1}>
      <div className="row spread">
        <button className="text" onClick={close}>
          <Left size={18} />
          {set.length && card ? 'End exercises' : 'Back'}
        </button>
        <small>
          {set.length && card ? 'Exercise ' + (index + 1) + ' of ' + set.length : 'Untimed practice'}
        </small>
      </div>
      {card ? (
        <>
          <h1>{deck}</h1>
          <progress value={index + 1} max={set.length} aria-label="Exercise progress" />
          <Question
            key={card.id}
            card={card}
            record={record}
            next={() => go((v) => v + 1)}
            last={index === set.length - 1}
          />
          <small className="drill-tip">
            {temporary
              ? 'Answers are temporary. Export your progress before closing.'
              : 'Checked answers are saved. Ending exercises closes this set.'}
          </small>
        </>
      ) : set.length ? (
        <>
          <p>{deck}</p>
          <h1>
            {results.filter((x) => x.success).length} of {results.length}{' '}
            {concept ? 'recalled' : 'correct'}
          </h1>
          <p>
            {concept ? 'Based on your self-assessment. ' : ''}
            {revisit.length
              ? revisit.length + ' to revisit. Try the related lessons or keep practicing.'
              : 'You’ve finished this set. Start another when you’re ready.'}
          </p>
          {[...topics].map((id) => (
            <button key={id} className="line" onClick={() => learn(id)}>
              <Book size={18} />
              <span className="grow">{lessonMap.get(id)?.title}</span>Read lesson <Right size={16} />
            </button>
          ))}
          <div className="row actions">
            <button className="primary" onClick={close}>
              Done
            </button>
            <button
              onClick={() => {
                begin([])
                go(0)
                score([])
              }}
            >
              Choose a set
            </button>
            {selected.length > 0 && (
              <button
                className="secondary"
                onClick={() => {
                  begin(startDrills(selected, limit, profile.drills, Date.now()))
                  go(0)
                  score([])
                }}
              >
                Keep practicing <Arrow size={16} />
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <h1>{deck}</h1>
          <p>{copy[decks.indexOf(deck)]}</p>
          <section className="panel setup">
            <h3>Choose a subject</h3>
            <div className="chips">
              {['Focus', '', ...subjectOptions, ...(totalDue ? ['Due'] : [])].map((a) => (
                <button key={a} aria-pressed={area === a} onClick={() => select(a)}>
                  {a === 'Focus'
                    ? plan.topics.length
                      ? 'My topics'
                      : 'My sections'
                    : a === 'Due'
                      ? 'Due now · ' + totalDue
                      : a || 'All subjects'}
                </button>
              ))}
            </div>
            {area === 'Focus' && selected.length > 0 && (
              <p>
                {focusLabel({
                  ...plan,
                  subjects: plan.subjects.filter((a) => selected.some((d) => d.area === a)),
                  topics: plan.topics.filter((id) => selected.some((d) => d.lessonId === id)),
                })}
              </p>
            )}
            <small>
              {selected.length
                ? selected.length + ' available · ' + due.length + ' due · ' + unseen.length + ' new'
                : 'No exercises in this selection. Choose another subject.'}
            </small>
            <h3>Maximum exercises</h3>
            <div className="chips">
              {[3, 6, 10, 15, 25].map((n) => (
                <button key={n} aria-pressed={limit === n} onClick={() => size(n)}>
                  {n}
                </button>
              ))}
            </div>
            <button
              className="primary"
              disabled={!count}
              onClick={() => begin(startDrills(selected, limit, profile.drills, now))}
            >
              Start {count} {count === 1 ? 'exercise' : 'exercises'} <Arrow size={17} />
            </button>
          </section>
          <p className="drill-tip">
            You’ll see due material first, followed by new exercises. Items you miss or feel unsure about
            return after a day.
          </p>
          {deck === decks[2] && <Sources links={[guide[1]]} />}
        </>
      )}
    </main>
  )
}
