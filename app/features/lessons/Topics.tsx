import { topicGroup } from '../../core/topicGroups'
import { LessonGroups } from '../../components/LessonGroups'
import { useEffect, useRef, useState } from 'react'
import { Modal, SubjectIcon } from '../../components/Common'
import { Book, Check, Edit, Left, Right, Search } from '../../components/Icons'
import { lessonsFor, weakTopics } from '../../core/adaptive'
import { useApp } from '../../shell/context'
import { type Lesson, caseCount, lessonMap, studyBank } from '../../core/library'
import { searchLessons } from '../../core/search'

export function topicCount(n: number) {
  return n + (n === 1 ? ' topic' : ' topics')
}

export function LessonPicker({
  forList = false,
  currentLesson,
  subjects,
  initial,
  apply,
  close,
}: {
  forList?: boolean
  currentLesson?: string
  subjects: string[]
  initial: string[]
  apply: (ids: string[]) => void
  close: () => void
}) {
  const { profile } = useApp()
  const [term, search] = useState('')
  const [area, filter] = useState('')
  const [chosen, select] = useState(initial)
  const [view, show] = useState<'All' | 'To revisit' | 'Selected'>('All')
  const searchBar = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    searchBar.current?.focus()
  }, [])
  useEffect(() => {
    list.current?.scrollTo(0, 0)
  }, [term, area, view])
  const group = lessonsFor(subjects).filter((l) => forList || !l.readingOnly)
  const existing = forList ? (profile.readingList ?? []) : []
  const noun = forList ? 'lessons' : 'topics'
  const countLabel = forList
    ? chosen.length + (chosen.length === 1 ? ' lesson' : ' lessons')
    : topicCount(chosen.length)
  if (forList) {
    // Pin the lesson connected to a checked answer without revealing the
    // topic of an unanswered case.
    const priority = (id: string) => Number(id === currentLesson) * 2 - Number(existing.includes(id))
    group.sort((a, b) => priority(b.id) - priority(a.id))
  }
  const weak = weakTopics(profile).map((s) => s.lesson.id)
  const retry = group
    .filter((l) => weak.includes(l.id))
    .sort((a, b) => weak.indexOf(a.id) - weak.indexOf(b.id))
  const base =
    view === 'To revisit'
      ? retry
      : view === 'Selected'
        ? chosen.length
          ? lessonsFor(subjects, chosen)
          : []
        : group
  const visible = searchLessons(area ? base.filter((l) => l.area === area) : base, term)
  const available = visible.filter((l) => !existing.includes(l.id))
  const allShown = !!available.length && available.every((l) => chosen.includes(l.id))
  const count = studyBank.filter((q) => chosen.includes(q.lessonId)).length
  function toggle(id: string) {
    select((current) => (current.includes(id) ? current.filter((t) => t !== id) : [...current, id]))
  }
  function pickVisible(ids: string[], remove: boolean) {
    select((current) =>
      remove ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])],
    )
  }
  const option = (l: Lesson) => (
    <label key={l.id}>
      {view === 'Selected' && <span className="topic-position">{chosen.indexOf(l.id) + 1}</span>}
      <span className="grow">
        <strong>{l.title}</strong>
        <small>
          {view !== 'All' && l.area + ' · ' + topicGroup(l.id) + ' · '}
          {caseCount(studyBank.filter((q) => q.lessonId === l.id).length)}
          {existing.includes(l.id)
            ? ' · On your list'
            : forList && currentLesson === l.id
              ? ' · This question'
              : weak.includes(l.id)
                ? ' · To revisit'
                : forList && profile.read.includes(l.id)
                  ? ' · Read'
                  : ''}
        </small>
      </span>
      <input
        aria-label={l.title}
        type="checkbox"
        checked={chosen.includes(l.id) || existing.includes(l.id)}
        disabled={existing.includes(l.id)}
        onChange={() => toggle(l.id)}
      />
    </label>
  )
  return (
    <Modal title={forList ? 'Add lessons' : 'Choose topics'} onClose={close}>
      <div className="topic-picker">
        <p>
          {forList
            ? 'Pick lessons in reading order. Your practice selection stays the same.'
            : 'Choose what to read and practice. You can return to whole sections anytime.'}
        </p>
        <div className="topic-search">
          <div className="search">
            <Search size={18} />
            <input
              ref={searchBar}
              type="search"
              aria-label={'Search ' + noun}
              value={term}
              onChange={(e) => search(e.target.value)}
              placeholder={'Search ' + noun + ' or keywords'}
            />
          </div>
          {subjects.length > 1 && (
            <select
              aria-label={'Filter ' + noun + ' by section'}
              value={area}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">{forList ? 'All sections' : 'My sections'}</option>
              {subjects.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="row spread topic-tools">
          <div className="row">
            {(['All', 'To revisit', 'Selected'] as const).map((v) => (
              <button
                key={v}
                aria-pressed={view === v}
                onClick={() => {
                  if (view !== v) {
                    search('')
                    filter('')
                    show(v)
                  }
                }}
              >
                {v}
                {v === 'Selected'
                  ? ' · ' + chosen.length
                  : v === 'To revisit'
                    ? ' · ' + retry.length
                    : ''}
              </button>
            ))}
          </div>
          {view !== 'Selected' && (
            <button
              className="text"
              disabled={!available.length}
              onClick={() =>
                pickVisible(
                  available.map((l) => l.id),
                  allShown,
                )
              }
            >
              {allShown ? 'Deselect shown' : term ? 'Select matches' : 'Select all'}{' '}
              <span aria-hidden="true">({available.length})</span>
            </button>
          )}
        </div>
        <div
          className="topic-scroll"
          ref={list}
          role="group"
          aria-label={forList ? 'Lessons' : 'Topics'}
        >
          {view !== 'All' ? (
            visible.map(option)
          ) : (
            <LessonGroups
              key={term + area + view}
              items={visible}
              ranked={!!term || !!currentLesson}
              noun={noun}
              action={(name, rows) => {
                const ids = rows.filter((l) => !existing.includes(l.id)).map((l) => l.id)
                if (!ids.length) return null
                const all = ids.every((id) => chosen.includes(id))
                return (
                  <button
                    type="button"
                    className="text group-pick"
                    aria-label={(all ? 'Deselect ' : 'Select ') + name}
                    onClick={() => pickVisible(ids, all)}
                  >
                    {all ? 'Deselect group' : 'Select group'}
                  </button>
                )
              }}
            >
              {option}
            </LessonGroups>
          )}
          {!visible.length && (
            <div className="topic-empty">
              <Book size={24} />
              <strong>
                {term
                  ? 'No ' + noun + ' match that search'
                  : view === 'Selected'
                    ? 'No ' + noun + ' selected here'
                    : 'No ' + noun + ' to revisit here'}
              </strong>
              <p>
                {view === 'To revisit' && !term
                  ? 'Missed and uncertain answers will appear here.'
                  : 'Choose another filter to see more topics.'}
              </p>
              <button
                className="text"
                onClick={() => {
                  search('')
                  filter('')
                  show('All')
                }}
              >
                Show all {noun}
              </button>
            </div>
          )}
        </div>
        <div className="row topic-confirm">
          <div className="grow" aria-live="polite">
            <strong>{countLabel}</strong>
            <small>
              {forList ? existing.length + ' already on your list' : caseCount(count) + ' for practice'}
            </small>
          </div>
          {chosen.length > 0 && (
            <button className="text" onClick={() => select([])}>
              Clear
            </button>
          )}
          <button onClick={close}>Cancel</button>
          <button className="primary" disabled={!chosen.length} onClick={() => apply(chosen)}>
            {forList ? 'Add' : 'Use'} {countLabel} <Check size={17} />
          </button>
        </div>
      </div>
    </Modal>
  )
}

export function ChosenTopics({
  ids,
  edit,
  clear,
  paused = false,
}: {
  ids: string[]
  edit: () => void
  clear: () => void
  paused?: boolean
}) {
  const { learn, profile } = useApp()
  return (
    <section className="picked-topics picker">
      <div className="row spread">
        {paused ? <h2>Your topics</h2> : <h1>Your topics</h1>}
        <button className="text" onClick={edit}>
          <Edit size={15} />
          Edit topics
        </button>
      </div>
      <p>Open a lesson, or practice just these topics.</p>
      <div className="topic-cards">
        {ids.map((id) => {
          const l = lessonMap.get(id)
          if (!l) return null
          return (
            <button key={l.id} onClick={() => learn(id)}>
              <SubjectIcon area={l.area} />
              <span className="grow">
                <strong>{l.title}</strong>
                <small>
                  {l.area} · {topicGroup(l.id)} ·{' '}
                  {profile.read.includes(id)
                    ? 'Read'
                    : profile.lastLesson === id
                      ? 'Continue reading'
                      : 'Read lesson'}
                </small>
              </span>
              <Right size={18} />
            </button>
          )
        })}
      </div>
      <button className="text clear-topics" onClick={clear}>
        <Left size={16} />
        Use whole sections
      </button>
    </section>
  )
}
