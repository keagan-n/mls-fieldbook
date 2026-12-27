import { DAY } from '../../core/schedule'
import { weakPracticeTopics } from '../../core/adaptive'
import { defaultPlan, freshCases, checkpointSet } from '../../core/plan'
import { drillHistory, decks, drillById } from '../../core/drills'
import { useRef, useState } from 'react'
import {
  areas,
  byId,
  topicMatches,
  isStudyTopic,
  reserved,
  lessonMap,
  practiceTopics,
  caseCount,
  cases,
  caseIndex,
  openable,
  progressCoverage,
} from '../../core/library'
import { accuracy, correct } from '../../core/study'
import { useApp } from '../../shell/context'
import { SubjectIcon } from '../../components/Common'
import { Arrow, Right } from '../../components/Icons'
import { LibraryTransfer } from './LibraryTransfer'
import { Backup } from './Backup'

export function Progress() {
  const { profile, history, showResults, focus, drill, now, learn, continuous, start } = useApp()
  const data = useRef<HTMLDivElement>(null)
  const plan = profile.plan ?? defaultPlan()
  const [expanded, expand] = useState(false)
  const rank = (id: string, area: string) =>
    plan.topics.includes(id) ? 2 : Number(plan.subjects.includes(area))
  const weak = weakPracticeTopics(profile).sort(
    (a, b) => rank(b.lesson.id, b.lesson.area) - rank(a.lesson.id, a.lesson.area),
  )
  const available = freshCases(plan, history, now)
  const checks = Math.min(10, new Set(available.map((c) => c.lessonId)).size)
  const { overall, subjects } = progressCoverage(history)
  const topics = [...practiceTopics(plan.target).values()]
  const currentRead = profile.read.filter((id) => lessonMap.has(id)).length
  const previousRead = profile.read.length - currentRead
  const first = Array.from(history.values())
      .map((s) => s.first)
      .filter((a) => byId.has(a.id) && !reserved(a.id)),
    repeats = profile.log.filter(
      (a) => a.mode !== 'Exam' && byId.has(a.id) && !reserved(a.id) && history.get(a.id)?.first !== a,
    )
  const fresh = first.filter((a) => caseIndex.get(a.id)?.pool === 'checkpoint')
  const drills = [...drillHistory(profile.drills)].filter(([id]) => drillById.has(id))
  return (
    <section className="sub">
      <div className="row spread">
        <h1>Progress</h1>
        <button
          className="text"
          onClick={() => {
            data.current?.focus()
            data.current?.scrollIntoView({ block: 'start' })
          }}
        >
          Manage data
        </button>
      </div>
      <p>
        Each question counts once across topics. Repeat accuracy includes every attempt after the first.
      </p>
      <div className="numbers">
        {[
          [overall.total ? overall.attempted + ' / ' + overall.total : '—', 'Cases attempted'],
          [accuracy(first), 'First try'],
          [accuracy(repeats), 'Repeat accuracy'],
          [String(currentRead), 'Lessons read'],
        ].map(([n, name]) => (
          <div key={name}>
            <h2>{n}</h2>
            {name}
          </div>
        ))}
      </div>
      {previousRead > 0 && (
        <p>
          Your history also includes {previousRead} earlier {previousRead === 1 ? 'lesson' : 'lessons'}{' '}
          outside the current library.
        </p>
      )}
      {overall.earlier > 0 && (
        <p>
          Your history includes {caseCount(overall.earlier)} from earlier material. Practice totals and
          accuracy cover the current question bank.
        </p>
      )}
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
              {lessonMap.has(l.id) && (
                <button className="text" onClick={() => learn(l.id)}>
                  Read lesson
                </button>
              )}
              {isStudyTopic(l.id) && (
                <button
                  className="secondary"
                  onClick={() =>
                    lessonMap.has(l.id)
                      ? continuous(plan.subjects.includes(l.area) ? plan.subjects : [l.area], l.id)
                      : focus(l.area, l.id)
                  }
                >
                  Practice <Arrow size={15} />
                </button>
              )}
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
      {fresh.length > 0 && (
        <p>
          <strong>Earlier delayed checks</strong> · {fresh.filter((a) => a.pick === 0).length} of{' '}
          {fresh.length} correct on the first try.
        </p>
      )}
      {drills.length > 0 && (
        <>
          <h2>Study tools</h2>
          <p>Concept recall is self-rated. These exercises stay separate from case scores.</p>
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
      {overall.total > 0 && <p>Open a section to find a topic and practice it.</p>}
      {areas.map((area) => {
        const coverage = subjects.get(area)!
        const set = cases.filter((c) => c.area === area)
        const attempted = set.flatMap((c) => history.get(c.id)?.first || [])
        return coverage.total || coverage.earlier ? (
          <details key={area} className="domain">
            <summary className="subject">
              <SubjectIcon area={area} />
              <span className="grow">
                {area}
                <small>
                  {coverage.attempted} of {coverage.total} cases attempted
                  {coverage.earlier > 0 && ' · ' + coverage.earlier + ' from earlier material'}
                </small>
              </span>
              <strong>{accuracy(attempted)}</strong>
              <Right size={18} />
            </summary>
            {topics
              .filter((l) => l.area === area)
              .map((l) => {
                const pool = set.filter((c) => topicMatches(c, [l.id]))
                const log = pool.flatMap((c) => history.get(c.id)?.first || [])
                const remaining = pool.length - log.length
                const firstAt = Math.min(...log.map((x) => x.at))
                const later = log.filter((a) => a.at >= firstAt + DAY)
                return (
                  <button className="line" key={l.id} onClick={() => focus(l.area, l.id)}>
                    <span className="grow">
                      {l.title}
                      {pool.some((q) => q.practiceTopicId) && plan.target !== 'AMT' && (
                        <small>
                          {remaining} unseen{pool.length < 10 ? ' · Fewer than 10 cases' : ''}
                          {later.length
                            ? ' · New cases after 24 hours ' +
                              accuracy(later) +
                              ' (' +
                              later.length +
                              ')'
                            : ''}
                        </small>
                      )}
                    </span>
                    <small>{log.length} tried</small>
                    <b>{accuracy(log)}</b>
                    <Right size={17} />
                  </button>
                )
              })}
            {!coverage.total && <p>Only earlier attempts are recorded for this section.</p>}
          </details>
        ) : null
      })}
      <h2>Recent sessions</h2>
      {profile.recent.length === 0 && <p>Finish a session to see its results here.</p>}
      {profile.recent.map((s, i) =>
        openable(s) &&
        s.mode === 'Exam' &&
        profile.session?.mode === 'Exam' &&
        profile.session.phase !== 'done' ? (
          <div key={i} className="line">
            <span className="grow">
              {s.title}
              <small>Review available after the current exam</small>
            </span>
          </div>
        ) : openable(s) ? (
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
        ) : (
          <div className="line" key={i}>
            <span className="grow">
              {s.title}
              <small>{new Date(s.finished!).toLocaleString()} · Outside the current bank</small>
            </span>
            <b>
              {correct(s)} / {s.items.length}
            </b>
          </div>
        ),
      )}
      <div ref={data} tabIndex={-1}>
        <Backup />
        <LibraryTransfer />
      </div>
    </section>
  )
}
