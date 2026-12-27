import { LessonGroups } from '../../components/LessonGroups'
import { topicGroup } from '../../core/topicGroups'
import { useState } from 'react'
import {
  practiceTopics,
  topicMatches,
  studyBank,
  caseCount,
  matches,
  officialName,
  lessonMap,
  secondsPerCase,
} from '../../core/library'
import { eligible, filters, sample } from '../../core/schedule'
import { selection, type Selection, useApp } from '../../shell/context'
import { SearchBox } from '../../components/Common'
import { Arrow, Check, Clock, Plus, Minus, Book } from '../../components/Icons'
import { SubjectList } from '../../components/SubjectList'

export function Builder({ value: v, change }: { value: Selection; change: (value: Selection) => void }) {
  const { history, now, profile, start, learn, go } = useApp()
  const [editing, setEditing] = useState<string>()
  if (!studyBank.length)
    return (
      <section className="sub">
        <h1>Custom practice</h1>
        <p>No library practice questions available.</p>
        <button className="text" onClick={() => go('Progress', 'library')}>
          Check library
        </button>
      </section>
    )
  const patch = (p: Partial<Selection>) => {
    change({ ...v, ...p })
    setEditing(undefined)
  }
  const canLevel = studyBank.some((c) => (!v.area || v.area === c.area) && c.level === 'Foundation')
  const catalog = practiceTopics(profile.plan?.target)
  const visual = studyBank.filter((q) => q.images?.length)
  const imageTopics = new Set(
    visual.flatMap((q) => (q.practiceTopicId ? [q.lessonId, q.practiceTopicId] : [q.lessonId])),
  )
  const all = studyBank.filter(
    (q) =>
      (!v.area || q.area === v.area) &&
      (!v.level || v.level === q.level) &&
      (!v.withImages || q.images?.length) &&
      eligible(q.id, v.filter, history, profile.saved, now),
  )
  const visible = [...catalog.values()].filter(
    (l) =>
      (!v.area || l.area === v.area) &&
      (!v.withImages || imageTopics.has(l.id)) &&
      matches(
        [
          l.title,
          topicGroup(l.id),
          l.area,
          lessonMap.get(l.id)?.objective,
          ...studyBank.filter((q) => topicMatches(q, [l.id])).map((q) => q.topic),
        ].join(' '),
        v.search,
      ),
  )
  const pool = all.filter((q) =>
    v.topics.length ? topicMatches(q, v.topics) : visible.some((l) => topicMatches(q, [l.id])),
  )
  const selectable = visible.filter((l) => all.some((q) => topicMatches(q, [l.id]))).map((l) => l.id)
  const allSelected = selectable.length > 0 && selectable.every((id) => v.topics.includes(id))
  const size = Math.min(
    editing === undefined ? v.size : Math.max(1, Math.floor(Number(editing)) || 1),
    pool.length,
  )
  const single = v.topics.length === 1 ? lessonMap.get(v.topics[0]) : undefined
  const selectedTopic = v.topics.length === 1 ? catalog.get(v.topics[0]) : undefined
  const title = selectedTopic?.title || (v.area ? officialName(v.area) : 'Custom practice')
  function toggle(id: string) {
    patch({ topics: v.topics.includes(id) ? v.topics.filter((t) => t !== id) : [...v.topics, id] })
  }
  const configureSize = (n: number) =>
    patch({ size: Math.max(1, Math.min(pool.length, Math.floor(n) || 1)) })
  return (
    <div className="builder">
      <SubjectList
        practice
        current={v.area}
        set={(area) =>
          change({
            ...selection(area),
            mode: v.mode,
            size: v.size,
            filter: v.filter,
            withImages: v.withImages && visual.some((q) => !area || q.area === area),
          })
        }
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
          {visual.some((q) => !v.area || v.area === q.area) && (
            <button
              aria-pressed={!!v.withImages}
              onClick={() =>
                patch({
                  withImages: !v.withImages,
                  topics: v.topics,
                })
              }
            >
              With images
            </button>
          )}
        </div>
        <SearchBox
          query={v.search}
          set={(search) => patch({ search })}
          placeholder="Find a topic or keyword"
        />
        <div className="row spread count">
          <small>
            {visible.length} {visible.length === 1 ? 'topic' : 'topics'}
          </small>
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
        {!visible.length && (
          <div className="empty">
            <p role="status">No matching topics. Try a broader term.</p>
            <button className="secondary" onClick={() => patch({ search: '', area: '' })}>
              Show all topics
            </button>
          </div>
        )}
        <LessonGroups key={v.area + v.search} items={visible}>
          {(l) => {
            const n = all.filter((q) => topicMatches(q, [l.id])).length,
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
                <span className="grow">{l.title}</span>
                <small>{caseCount(n)}</small>
              </button>
            )
          }}
        </LessonGroups>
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
                  aria-label={'Remove ' + catalog.get(id)?.title}
                >
                  {catalog.get(id)?.title} <span>×</span>
                </button>
              ))
            ) : (
              <p>{v.search ? 'All matching topics' : v.area || 'All subjects'}</p>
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
              sample(
                pool,
                size,
                history,
                now,
                v.topics.length || v.area
                  ? profile.plan?.target === 'AMT'
                    ? 'lessonId'
                    : 'topic'
                  : 'area',
              ),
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
      </aside>
    </div>
  )
}
