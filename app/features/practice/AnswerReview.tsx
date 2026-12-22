import { Flag } from '../../components/Icons'
import { type Action } from '../../core/study'
import { type Item } from '../../core/profile'

export function AnswerReview({
  items,
  clock,
  flaggedOnly,
  onlyFlags,
  send,
}: {
  items: Item[]
  clock: React.ReactNode
  flaggedOnly: boolean
  onlyFlags: (value: boolean) => void
  send: (action: Action) => void
}) {
  const total = items.length
  return (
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
  )
}
