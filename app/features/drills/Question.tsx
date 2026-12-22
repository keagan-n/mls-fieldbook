import { useRef, useState } from 'react'
import { guide, lessonMap } from '../../core/library'
import { decks, matchesAnswer, type Exercise } from '../../core/drills'
import { useApp } from '../../shell/context'
import { SubjectIcon, Sources } from '../../components/Common'
import { Arrow, Check, Again, Book } from '../../components/Icons'
import { Calc } from '../../components/Calculator'

export type Mark = { id: string; success: boolean; unsure: boolean }
export function Question({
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
