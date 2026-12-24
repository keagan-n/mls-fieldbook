import { Tools } from '../drills/Tools'
import { useState } from 'react'
import { areas, caseCount, cases, lessonMap, byId, caseIndex, reserved } from '../../core/library'
import { eligible, type Filter } from '../../core/schedule'
import { useApp } from '../../shell/context'
import { SaveCase } from '../../components/Common'
import { Again, Arrow, Book, Check } from '../../components/Icons'

const tabs = ['Due', 'Missed', 'Unsure', 'Saved', 'Notes', 'Upcoming'] as const
export function ReviewQueue() {
  const { profile, start, history, toggleSave, now, go, learn } = useApp()
  const [tab, choose] = useState<(typeof tabs)[number]>('Due')
  const [area, select] = useState('')
  const explanations = {
    Due: 'Review cases after a gap. Correct answers you’re confident about return at longer intervals.',
    Missed:
      'Cases you answered incorrectly last time. A correct response removes a case from this list.',
    Unsure: 'Cases marked “I’m unsure” on your last attempt, including correct guesses.',
    Saved: 'Cases you bookmarked during practice or after a session.',
    Notes: 'Your own review notes. Choose a case to try it again without displaying the note.',
    Upcoming: 'Reviews scheduled for later. You can also practice a case early.',
  }
  const sets = tabs.map((t) =>
    cases
      .filter((c) => {
        if (area && c.area !== area) return false
        if (t === 'Notes') return profile.notes[c.id]?.reason || profile.notes[c.id]?.rule
        if (t === 'Upcoming') return (history.get(c.id)?.due || 0) > now
        return eligible(c.id, t as Filter, history, profile.saved, now)
      })
      .sort((a, b) => (history.get(a.id)?.due ?? 0) - (history.get(b.id)?.due ?? 0)),
  )
  const set = sets[tabs.indexOf(tab)]
  const archived = [...new Set([...profile.saved, ...Object.keys(profile.notes)])].filter(
    (id) =>
      (!byId.has(id) ||
        (reserved(id) && !(profile.session?.mode === 'Exam' && profile.session.phase !== 'done'))) &&
      (!area || caseIndex.get(id)?.area === area),
  )
  const next = sets[5][0]
  function date(id: string) {
    const due = history.get(id)?.due
    return due
      ? new Date(due).toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        })
      : ''
  }
  return (
    <section className="sub">
      <div className="row spread">
        <h1>Review queue</h1>
        <select aria-label="Review subject" value={area} onChange={(e) => select(e.target.value)}>
          <option value="">All subjects</option>
          {areas.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </div>
      <Tools due />
      <div className="chips">
        {tabs.map((t, i) => (
          <button key={t} aria-pressed={t === tab} onClick={() => choose(t)}>
            {t} · {sets[i].length}
          </button>
        ))}
      </div>
      <p>{explanations[tab]}</p>
      {!set.length ? (
        <div className="panel empty">
          <Check size={28} />
          <h2>{tab === 'Due' ? 'Nothing due right now' : 'No cases in this view'}</h2>
          <p>
            {tab === 'Due'
              ? next
                ? 'Your next review is scheduled for ' + date(next.id) + '.'
                : 'Your first reviews will appear one day after you answer cases.'
              : 'Try another filter or start a practice session.'}
          </p>
          <button className="primary" onClick={() => go('Practice')}>
            Choose practice <Arrow size={17} />
          </button>
        </div>
      ) : (
        <>
          <button className="primary" onClick={() => start(set.slice(0, 20), tab + ' review', 'Study')}>
            Review {caseCount(Math.min(set.length, 20))} <Arrow size={17} />
          </button>
          {set.map((c) => (
            <div className="record" key={c.id}>
              <div className="row spread">
                <div className="grow">
                  <strong>{c.topic}</strong>
                  <small>
                    {c.area}
                    {date(c.id)
                      ? ' · ' + (history.get(c.id)!.due <= now ? 'Due now' : 'Next ' + date(c.id))
                      : ''}
                  </small>
                </div>
                <SaveCase saved={profile.saved.includes(c.id)} toggle={() => toggleSave(c.id)} />
                {lessonMap.has(c.lessonId) && (
                  <button className="text" onClick={() => learn(c.lessonId)}>
                    <Book size={16} />
                    Read lesson
                  </button>
                )}
                <button className="secondary" onClick={() => start([c], c.area, 'Study')}>
                  <Again size={15} />
                  Practice
                </button>
              </div>
              {tab === 'Notes' && (
                <>
                  <p>{profile.notes[c.id]?.reason}</p>
                  <p>{profile.notes[c.id]?.rule}</p>
                </>
              )}
            </div>
          ))}
        </>
      )}
      {archived.length > 0 && (
        <details className="reveal">
          <summary>Saved items and notes from earlier cases ({archived.length})</summary>
          {archived.map((id) => (
            <div className="record" key={id}>
              <strong>
                {caseIndex.get(id)?.area} · {id}
              </strong>
              <p>{profile.notes[id]?.reason}</p>
              <p>{profile.notes[id]?.rule}</p>
              {profile.saved.includes(id) && (
                <button onClick={() => toggleSave(id)}>Remove bookmark</button>
              )}
            </div>
          ))}
        </details>
      )}
      <details className="reveal">
        <summary>How reviews work</summary>
        <p>
          After an error or an unsure answer, retry in one day. Successful reviews space the next attempt
          by 1, 3, 7 and then 14 days. Early repeats don’t accelerate the schedule. This is a study aid,
          not a measure of mastery.
        </p>
      </details>
    </section>
  )
}
