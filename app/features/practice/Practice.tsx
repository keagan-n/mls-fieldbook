import { useEffect, useRef, useState } from 'react'
import { Clock, X, Stop } from '../../components/Icons'
import { Brand } from '../../components/Common'
import { useApp } from '../../shell/context'
import { formatClock, transition, type Action } from '../../core/study'
import { EndLessonDialog } from './EndLessonDialog'
import { continuePractice, lessonPracticeExit } from '../../core/adaptive'

import { AnswerReview } from './AnswerReview'
import { Question } from './Question'

export function Practice({ exit }: { exit: () => void }) {
  const { profile, update, finish, temporary } = useApp()
  const s = profile.session!
  const { items, index, phase, deadline } = s,
    item = items[index]
  const [now, setNow] = useState(Date.now())
  const [flaggedOnly, onlyFlags] = useState(false)
  const [endingLesson, setEndingLesson] = useState(false)
  const lessonExit = lessonPracticeExit(s)
  const focus = useRef<HTMLElement>(null)
  const finished = phase === 'done',
    feedback = phase === 'feedback',
    timed = !!deadline
  const canAnswer = !!item && !feedback && (timed || !!item.revealed)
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
        e.defaultPrevented ||
        e.isComposing ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.repeat ||
        (e.target instanceof HTMLElement &&
          e.target.closest('input,textarea,select,summary,dialog,.calculator,[contenteditable]'))
      )
        return
      if (lessonExit && e.key === 'Escape' && !e.shiftKey) {
        e.preventDefault()
        setEndingLesson(true)
        return
      }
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
            {lessonExit && (
              <button className="text end-lesson" onClick={() => setEndingLesson(true)}>
                End lesson practice
              </button>
            )}
            {s.stream && (feedback || index > 0) && (
              <button className="text" onClick={finish}>
                <Stop size={17} />
                Finish &amp; review
              </button>
            )}
            <button className="secondary" onClick={exit}>
              {temporary ? 'Pause & exit' : 'Save & exit'} <X size={17} />
            </button>
          </div>
        </div>
      </header>
      <main className={'workspace' + (s.stream ? ' continuous' : '')} ref={focus} tabIndex={-1}>
        {index === -1 ? (
          <AnswerReview
            items={items}
            clock={clock}
            flaggedOnly={flaggedOnly}
            onlyFlags={onlyFlags}
            send={send}
          />
        ) : (
          <Question s={s} clock={clock} now={now} canAnswer={canAnswer} send={send} />
        )}
      </main>
      {endingLesson && lessonExit && (
        <EndLessonDialog cancel={() => setEndingLesson(false)} exit={exit} />
      )}
    </>
  )
}
