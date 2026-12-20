import { useState } from 'react'
import {
  areas,
  lessons,
  studyBank,
  caseCount,
  matches,
  officialName,
  lessonMap,
  secondsPerCase,
} from '../core/library'
import { eligible, filters, sample } from '../core/study'
import { selection, type Selection, useApp } from '../core/context'
import { SearchBox, SubjectIcon } from '../components/Common'
import { Arrow, Check, Clock, Layers, Plus, Minus, Book, Right } from '../components/Icons'

export function SubjectList({ current, set }: { current: string; set: (s: string) => void }) {
  return (
    <aside className="subjects">
      <h3>Subjects</h3>
      {['', ...areas].map((a) => (
        <button key={a} onClick={() => set(a)} aria-pressed={a === current}>
          {a ? <SubjectIcon area={a} /> : <Layers size={18} />}
          {a || 'All subjects'}
        </button>
      ))}
    </aside>
  )
}
export function Builder({ value: v, change }: { value: Selection; change: (value: Selection) => void }) {
  const { history, now, profile, start, learn, showExam } = useApp()
  const [editing, setEditing] = useState<string>()
  const patch = (p: Partial<Selection>) => {
    change({ ...v, ...p })
    setEditing(undefined)
  }
  const canLevel = v.area ? studyBank.some((c) => c.area === v.area && c.level === 'Foundation') : true
  const all = studyBank.filter(
    (q) =>
      (!v.area || q.area === v.area) &&
      (!v.level || v.level === q.level) &&
      eligible(q.id, v.filter, history, profile.saved, now),
  )
  const visible = lessons.filter(
    (l) =>
      (!v.area || l.area === v.area) &&
      matches(
        [
          l.title,
          l.area,
          l.objective,
          ...studyBank.filter((q) => q.lessonId === l.id).map((q) => q.topic),
        ].join(' '),
        v.search,
      ),
  )
  const pool = all.filter((q) =>
    v.topics.length ? v.topics.includes(q.lessonId) : visible.some((l) => l.id === q.lessonId),
  )
  const selectable = visible.filter((l) => all.some((q) => q.lessonId === l.id)).map((l) => l.id)
  const allSelected = selectable.length > 0 && selectable.every((id) => v.topics.includes(id))
  const size = Math.min(
    editing === undefined ? v.size : Math.max(1, Math.floor(Number(editing)) || 1),
    pool.length,
  )
  const single = v.topics.length === 1 ? lessonMap.get(v.topics[0]) : undefined
  const title = single?.title || (v.area ? officialName(v.area) : 'Custom practice')
  function toggle(id: string) {
    patch({ topics: v.topics.includes(id) ? v.topics.filter((t) => t !== id) : [...v.topics, id] })
  }
  const configureSize = (n: number) =>
    patch({ size: Math.max(1, Math.min(pool.length, Math.floor(n) || 1)) })
  return (
    <div className="builder">
      <SubjectList
        current={v.area}
        set={(area) => change({ ...selection(area), mode: v.mode, size: v.size, filter: v.filter })}
      />
      <section className="topic-list">
        <h1>{v.area ? officialName(v.area) : 'All subjects'}</h1>
        <p>Choose one or more topics, or practice the whole list.</p>
        <div className="chips">
          {filters.map((f) => (
            <button key={f} aria-pressed={v.filter === f} onClick={() => patch({ filter: f })}>
              {f}
            </button>
          ))}
        </div>
        <SearchBox
          query={v.search}
          set={(search) => patch({ search })}
          placeholder="Find a topic or keyword"
        />
        <div className="row spread count">
          <small>{visible.length} topics</small>
          {!allSelected && (
            <button
              className="text"
              disabled={!selectable.length}
              onClick={() => patch({ topics: [...new Set([...v.topics, ...selectable])] })}
            >
              {v.search ? 'Select matches' : 'Select all'}
            </button>
          )}
          {canLevel && (
            <select
              aria-label="Case difficulty"
              value={v.level}
              onChange={(e) => patch({ level: e.target.value })}
            >
              <option value="">All levels</option>
              <option>Foundation</option>
              <option>Application</option>
              <option>Challenge</option>
            </select>
          )}
          {v.topics.length > 0 && (
            <button className="text" onClick={() => patch({ topics: [] })}>
              Clear selection
            </button>
          )}
        </div>
        {!visible.length && <p className="empty">No matching topics. Try a broader term.</p>}
        {visible.map((l) => {
          const n = all.filter((q) => q.lessonId === l.id).length,
            checked = v.topics.includes(l.id)
          return (
            <button
              key={l.id}
              className="topic-row"
              aria-pressed={checked}
              onClick={() => toggle(l.id)}
              disabled={!n && !checked}
            >
              <span className="box">{checked && <Check size={15} />}</span>
              <span className="grow">
                {l.title}
                {!v.area && <small>{l.area}</small>}
              </span>
              <small>{caseCount(n)}</small>
            </button>
          )
        })}
      </section>
      <aside className="settings panel">
        <h2>Session setup</h2>
        <div className="setting">
          <div className="row spread">
            <h3>Topics</h3>
            <small>{caseCount(pool.length)}</small>
          </div>
          <div className="picked">
            {v.topics.length > 6 ? (
              <p>{v.topics.length} topics selected</p>
            ) : v.topics.length ? (
              v.topics.map((id) => (
                <button
                  key={id}
                  onClick={() => toggle(id)}
                  aria-label={'Remove ' + lessonMap.get(id)?.title}
                >
                  {lessonMap.get(id)?.title} <span>×</span>
                </button>
              ))
            ) : (
              <p>{v.search ? 'All matching topics' : v.area || 'All seven subjects'}</p>
            )}
          </div>
          {single && (
            <button className="text" onClick={() => learn(single.id)}>
              <Book size={16} />
              Read lesson
            </button>
          )}
        </div>
        <div className="setting">
          <h3>Practice mode</h3>
          {(['Study', 'Timed'] as const).map((m) => (
            <button
              className="secondary"
              key={m}
              aria-pressed={m === v.mode}
              onClick={() => patch({ mode: m })}
            >
              {m === v.mode ? (
                <Check size={17} />
              ) : m === 'Study' ? (
                <Book size={17} />
              ) : (
                <Clock size={17} />
              )}
              {m === 'Study' ? 'Study with feedback' : 'Timed practice'}
            </button>
          ))}
        </div>
        <div className="setting">
          <label htmlFor="size">Number of cases</label>
          <div className="stepper">
            <button
              aria-label="Fewer cases"
              disabled={size <= 1}
              onClick={() => configureSize(size - 1)}
            >
              <Minus size={18} />
            </button>
            <input
              id="size"
              type="number"
              min={1}
              max={pool.length}
              value={editing ?? size}
              aria-label="Number of cases"
              onFocus={(e) => e.target.select()}
              disabled={!pool.length}
              onChange={(e) => setEditing(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
              onBlur={() => {
                if (editing !== undefined) configureSize(Number(editing))
              }}
            />
            <button
              aria-label="More cases"
              disabled={size >= pool.length}
              onClick={() => configureSize(size + 1)}
            >
              <Plus size={18} />
            </button>
          </div>
        </div>
        <button
          className="primary"
          disabled={!size}
          onClick={() =>
            start(
              sample(pool, size, history, now, v.topics.length || v.area ? 'lessonId' : 'area'),
              title,
              v.mode,
            )
          }
        >
          Start session <Arrow size={18} />
        </button>
        <small aria-live="polite">
          {!size
            ? 'No matching practice cases. Change the filters or topic.'
            : v.mode === 'Timed'
              ? (size * secondsPerCase(profile.plan?.target)) / 60 +
                ' minutes. Review after all answers. The clock keeps running if you leave.'
              : 'Untimed. Try to recall the answer before seeing choices.'}
        </small>
        <button className="text exam-link" onClick={() => showExam()}>
          Full practice exam <Right size={17} />
        </button>
      </aside>
    </div>
  )
}
