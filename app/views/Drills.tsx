import { useEffect, useRef, useState } from 'react'
import { areas, guide, lessonMap } from '../core/library'
import { decks, drillSet, matchesAnswer, startDrills, type Deck, type Exercise } from '../core/drills'
import { defaultPlan } from '../core/plan'
import { useApp } from '../core/context'
import { SubjectIcon, Sources } from '../components/Common'
import {
  Arrow,
  Left,
  Check,
  Again,
  Book,
  Flashcards,
  Calculator,
  Chart,
  Right,
} from '../components/Icons'
import { Calc } from '../components/Calculator'

const copy = [
  'Explain a concept from memory. Compare your reasoning with the lesson, then decide how well you recalled it.',
  'Work from the measurements and enter a number. Each exercise includes the calculation and units.',
  'Recall the numerical targets in the MLS outline. These are for the exam only. Patient care uses the reporting laboratory’s own limits.',
]
const icons = [Flashcards, Calculator, Chart]
export function Tools({ due = false }: { due?: boolean }) {
  const { drill, profile, now } = useApp()
  const plan = profile.plan ?? defaultPlan()
  const area = due ? 'Due' : 'Focus'
  const tools = decks.map((k, i) => {
    const { due: ready, selected } = drillSet(k, area, plan, profile.drills, now)
    if (due && !ready.length) return null
    const Icon = icons[i]
    const summary = ready.length
      ? ready.length + ' due'
      : i === 0
        ? 'Explain it from memory'
        : i === 1
          ? 'Work through the numbers'
          : 'Recall exam values'
    return (
      <button className="line" key={k} onClick={() => drill(k, selected.length ? area : '')}>
        <Icon size={19} />
        <span className="grow">
          {k}
          <small>{summary}</small>
        </span>
        <Right size={16} />
      </button>
    )
  })
  return tools.some(Boolean) ? <section className="drill-tools panel">{tools}</section> : null
}

type Mark = { id: string; success: boolean; unsure: boolean }
function Question({
  card,
  record,
  next,
  last,
}: {
  card: Exercise
  record: (r: Mark) => void
  next: () => void
  last: boolean
}) {
  const [answers, fill] = useState<string[]>(card.values?.map(() => '') ?? [])
  const [shown, reveal] = useState(false)
  const [unsure, mark] = useState(false)
  const [scored, setScore] = useState<Mark>()
  const { learn } = useApp()
  const { values, unit, places } = card
  const lesson = lessonMap.get(card.lessonId)!
  const committed = useRef(false)
  const advanceLabel = last ? 'See results' : 'Next exercise'
  const range = card.deck === decks[2]
  const numeric = !!values
  function check(success: boolean) {
    if (committed.current) return
    committed.current = true
    const result = { id: card.id, success, unsure }
    setScore(result)
    reveal(true)
    record(result)
  }
  const attempt = () => check(!!values && matchesAnswer(values, answers))
  return (
    <>
      <div className="row spread">
        <span className="row">
          <SubjectIcon area={card.area} />
          {card.area}
        </span>
        {card.deck === decks[1] && <Calc />}
      </div>
      <h2 className="stem">{range ? card.title : card.prompt}</h2>
      {range && (
        <p>
          {card.prompt}{' '}
          {unit && (
            <>
              Use <b>{unit}</b>.
            </>
          )}
        </p>
      )}
      {numeric ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!shown) attempt()
          }}
        >
          <div className="row inputs">
            {card.sign && <b>{card.sign}</b>}
            {values.map((_, i) => (
              <label key={i}>
                {values.length === 1 ? 'Your answer' : i === 0 ? 'Lower limit' : 'Upper limit'}
                <input
                  type="number"
                  inputMode="decimal"
                  autoComplete="off"
                  step="any"
                  required
                  disabled={shown}
                  value={answers[i]}
                  onChange={(e) => fill(answers.map((v, k) => (i === k ? e.target.value : v)))}
                />
              </label>
            ))}
            <strong>{unit}</strong>
          </div>
          {!shown && (
            <>
              {places !== undefined && (
                <small>
                  {places === 0
                    ? 'Give a whole number.'
                    : 'Round to ' + places + ' decimal ' + (places === 1 ? 'place.' : 'places.')}{' '}
                  Round only the final result.
                </small>
              )}
              <label className="adjust">
                <input type="checkbox" checked={unsure} onChange={(e) => mark(e.target.checked)} />
                I’m unsure
              </label>
              <div className="row">
                <button className="primary" type="submit" disabled={answers.some((v) => !v)}>
                  Check answer
                </button>
                <button type="button" onClick={() => check(false)}>
                  I don’t know yet
                </button>
              </div>
            </>
          )}
        </form>
      ) : !shown ? (
        <div className="prompt">
          <p>Say your explanation out loud or write it down before checking.</p>
          <button className="primary" onClick={() => reveal(true)}>
            Reveal explanation <Arrow size={17} />
          </button>
        </div>
      ) : null}
      {shown && (
        <div className="explained">
          <div role="status">
            <h3 className={scored ? (scored.success ? 'yes' : 'no') : ''}>
              {scored ? (scored.success ? 'Correct' : 'Review this one') : 'Compare your reasoning'}
            </h3>
            <p>{card.solution}</p>
          </div>
          <button className="text" onClick={() => learn(card.lessonId)}>
            <Book size={16} />
            Read lesson · {lesson.title}
          </button>
          <details className="reveal">
            <summary>Worked example</summary>
            <p>{lesson.objective}</p>
            <strong>{lesson.example.prompt}</strong>
            <p>{lesson.example.solution}</p>
          </details>
          <details className="reveal">
            <summary>Study source</summary>
            <Sources links={range ? [guide[1]] : lessonMap.get(card.lessonId)!.sources} />
          </details>
          {numeric ? (
            <div className="row spread actions">
              <small>
                {unsure || !scored?.success ? 'Added to your reviews.' : 'Next review scheduled.'}
              </small>
              <button className="primary" onClick={next}>
                {advanceLabel}
                <Arrow size={16} />
              </button>
            </div>
          ) : (
            <>
              <p>Could you explain the key idea without looking?</p>
              <div className="row">
                <button
                  className="secondary"
                  onClick={() => {
                    check(false)
                    next()
                  }}
                >
                  <Again size={17} />
                  Review again
                </button>
                <button
                  className="primary"
                  onClick={() => {
                    check(true)
                    next()
                  }}
                >
                  <Check size={17} />I recalled it
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </>
  )
}

export function Drills({
  deck,
  initialArea,
  close,
}: {
  deck: Deck
  initialArea: string
  close: () => void
}) {
  const { profile, update, now, learn } = useApp()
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
          {set.length && card ? 'Save & exit' : 'Back'}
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
            Each answer is saved. Exercises return under Progress → Review & notes when due.
          </small>
        </>
      ) : set.length ? (
        <>
          <h1>
            {results.filter((x) => x.success).length} of {results.length}{' '}
            {concept ? 'recalled' : 'correct'}
          </h1>
          <p>
            {concept ? 'Based on your self-assessment. ' : ''}
            {revisit.length
              ? revisit.length + ' to revisit. Try the related lessons or keep practicing.'
              : 'Your answers are saved. Keep going with another set when you’re ready.'}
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
                    ? 'My sections'
                    : a === 'Due'
                      ? 'Due now · ' + totalDue
                      : a || 'All subjects'}
                </button>
              ))}
            </div>
            {area === 'Focus' && (
              <p>
                {plan.subjects.filter((a) => subjectOptions.includes(a)).join(' · ')}
                {plan.topics.length ? ' · Filtered by topic' : ''}
              </p>
            )}
            <small>
              {selected.length
                ? selected.length + ' available · ' + due.length + ' due · ' + unseen.length + ' new'
                : 'No exercises in this selection. Choose another subject.'}
            </small>
            <h3>Set length</h3>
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
