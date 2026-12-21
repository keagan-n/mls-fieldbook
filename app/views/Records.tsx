import { weakTopics } from '../core/adaptive'
import { defaultPlan, freshCases, checkpointSet } from '../core/plan'
import { Tools } from './Drills'
import { drillHistory, decks, drillById } from '../core/drills'
import { useRef, useState } from 'react'
import { areas, lessonsIn, caseCount, cases, getCase } from '../core/library'
import { accuracy, eligible, type Filter, type Profile, correct } from '../core/study'
import { useApp } from '../core/context'
import { SaveCase, SubjectIcon, Modal } from '../components/Common'
import { Again, Arrow, Book, Right, Save, Upload, Check } from '../components/Icons'
import { download, parseProfile } from '../core/storage'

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
                <button className="text" onClick={() => learn(c.lessonId)}>
                  <Book size={16} />
                  Read lesson
                </button>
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

function Backup() {
  const { profile, restore } = useApp()
  const input = useRef<HTMLInputElement>(null)
  const [incoming, read] = useState<Profile>(),
    [error, setError] = useState('')
  async function showBackups() {
    const opened = await window.fieldbookDesktop?.updates?.backups().catch(() => false)
    setError(
      opened
        ? ''
        : 'No update folder opened. Your first automatic backup is saved when you install an update here.',
    )
  }
  async function load(file?: File) {
    if (!file) return
    try {
      if (file.size > 6_000_000) throw Error()
      const p = parseProfile(await file.text())
      read(p)
      setError('')
    } catch {
      setError(
        'This file could not be verified. Choose an MLS Fieldbook backup for this version. Your progress is unchanged.',
      )
    }
    if (input.current) input.current.value = ''
  }
  return (
    <div className="backup">
      <h2>Your data</h2>
      <p>Progress and notes stay on this device. Keep your backup private.</p>
      <div className="row">
        <button className="secondary" onClick={() => download(profile)}>
          <Save size={16} />
          Export progress
        </button>
        <button onClick={() => input.current?.click()}>
          <Upload size={16} />
          Restore backup
        </button>
        {window.fieldbookDesktop?.updates && (
          <button className="text" onClick={showBackups}>
            Open update backups
          </button>
        )}
      </div>
      <input
        hidden
        type="file"
        accept="application/json,.json"
        ref={input}
        onChange={(e) => load(e.target.files?.[0])}
      />
      {error && <p role="alert">{error}</p>}
      {incoming && (
        <Modal title="Restore progress?" onClose={() => read(undefined)}>
          <p>
            This replaces the current {profile.log.length} answers, notes and any active session with the
            backup containing {incoming.log.length} answers. Export the current profile first if you want
            to keep it.
          </p>
          <div className="row">
            <button onClick={() => read(undefined)}>Cancel</button>
            <button
              className="primary"
              onClick={() => {
                restore(incoming)
                read(undefined)
              }}
            >
              Restore backup
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
export function Progress() {
  const { profile, history, showResults, focus, drill, now, learn, continuous, start } = useApp()
  const plan = profile.plan ?? defaultPlan()
  const [expanded, expand] = useState(false)
  const rank = (id: string, area: string) =>
    plan.topics.includes(id) ? 2 : Number(plan.subjects.includes(area))
  const weak = weakTopics(profile).sort(
    (a, b) => rank(b.lesson.id, b.lesson.area) - rank(a.lesson.id, a.lesson.area),
  )
  const available = freshCases(plan, history, now)
  const checks = Math.min(10, new Set(available.map((c) => c.lessonId)).size)
  const first = Array.from(history.values()).map((s) => s.first),
    repeats = profile.log.filter((a) => history.get(a.id)?.first !== a)
  const fresh = first.filter((a) => getCase(a.id).pool === 'checkpoint')
  const drills = [...drillHistory(profile.drills)]
  return (
    <section className="sub">
      <h1>Progress</h1>
      <p>
        First tries measure new cases. Repeats can reflect familiarity. Neither predicts an exam score.
      </p>
      <div className="numbers">
        {[
          [first.length + ' / ' + cases.length, 'Cases attempted'],
          [accuracy(first), 'First try'],
          [accuracy(repeats), 'Repeat accuracy'],
          [String(profile.read.length), 'Lessons read'],
        ].map(([n, name]) => (
          <div key={name}>
            <h2>{n}</h2>
            {name}
          </div>
        ))}
      </div>
      {weak.length > 0 && (
        <section className="weak-lessons">
          <h2>What to revisit</h2>
          <p>Recent misses and unsure answers, with your study selections first.</p>
          {(expanded ? weak : weak.slice(0, 5)).map(({ lesson: l, missed, unsure, exercises }) => (
            <div className="row" key={l.id}>
              <SubjectIcon area={l.area} />
              <div className="grow">
                <strong>{l.title}</strong>
                <small>
                  {l.area} ·{' '}
                  {[
                    missed && missed + ' missed',
                    unsure && unsure + ' unsure',
                    exercises && exercises + ' to retry in Study tools',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </div>
              <button className="text" onClick={() => learn(l.id)}>
                Read lesson
              </button>
              <button className="secondary" onClick={() => continuous(plan.subjects, l.id)}>
                Practice <Arrow size={15} />
              </button>
            </div>
          ))}
          {weak.length > 5 && (
            <button className="text fresh" aria-expanded={expanded} onClick={() => expand(!expanded)}>
              {expanded ? 'Show fewer topics' : 'Show all ' + weak.length + ' topics'}
            </button>
          )}
        </section>
      )}
      {checks > 0 && (
        <button
          className="text fresh"
          onClick={() => start(checkpointSet(available, checks), 'Delayed check', 'Study')}
        >
          Try {caseCount(checks)} on earlier topics <Arrow size={16} />
        </button>
      )}
      <p>
        <strong>Fresh cases after a gap</strong> ·{' '}
        {fresh.length
          ? fresh.filter((a) => a.pick === 0).length +
            ' of ' +
            fresh.length +
            ' correct on the first try.'
          : 'No delayed checks completed yet.'}
      </p>
      {drills.length > 0 && (
        <>
          <h2>Study tools</h2>
          <p>
            Concept recall is self-rated. Calculations and ranges are checked against the answer key.
            These exercises stay separate from case scores.
          </p>
          {decks.map((k) => {
            const set = drills.filter(([id]) => drillById.get(id)?.deck === k)
            const due = set.filter(([, s]) => s.due <= now).length
            return set.length ? (
              <button key={k} className="line" onClick={() => drill(k, due ? 'Due' : '')}>
                <span className="grow">
                  {k}
                  <small>
                    {set.length} tried · {due} due
                  </small>
                </span>
                <span>
                  {set.filter(([, s]) => s.last.success).length}{' '}
                  {k === decks[0] ? 'recalled' : 'correct'} last time
                </span>
                <Right size={16} />
              </button>
            ) : null
          })}
        </>
      )}
      <h2>First attempts by subject</h2>
      <p>Open a section to find a topic and practice it.</p>
      {areas.map((area) => {
        const set = cases.filter((c) => c.area === area)
        const attempted = set.flatMap((c) => history.get(c.id)?.first || [])
        return (
          <details key={area} className="domain">
            <summary className="subject">
              <SubjectIcon area={area} />
              <span className="grow">
                {area}
                <small>
                  {attempted.length} of {set.length} cases attempted
                </small>
              </span>
              <strong>{accuracy(attempted)}</strong>
              <Right size={18} />
            </summary>
            {lessonsIn(area).map((l) => {
              const log = set
                .filter((c) => c.lessonId === l.id)
                .flatMap((c) => history.get(c.id)?.first || [])
              return (
                <button className="line" key={l.id} onClick={() => focus(l.area, l.id)}>
                  <span className="grow">{l.title}</span>
                  <small>{log.length} tried</small>
                  <b>{accuracy(log)}</b>
                  <Right size={17} />
                </button>
              )
            })}
          </details>
        )
      })}
      <h2>Recent sessions</h2>
      {profile.recent.length === 0 && <p>Finish a session to see its results here.</p>}
      {profile.recent.map((s, i) => (
        <button key={i} className="line" onClick={() => showResults(s)}>
          <span className="grow">
            {s.title}
            <small>
              {s.mode} · {new Date(s.finished!).toLocaleString()}
            </small>
          </span>
          <b>
            {correct(s)} / {s.items.length}
          </b>
          <Right size={18} />
        </button>
      ))}
      <Backup />
    </section>
  )
}
