import { useState } from 'react'
import { Modal, SubjectIcon } from '../../components/Common'
import { Books, Check, MoveDown, MoveUp, Plus, Right, X } from '../../components/Icons'
import { useApp } from '../../shell/context'
import { areas, lessonMap } from '../../core/library'
import { addLessons, moveLesson, readingProgress, removeLesson } from '../../core/reading'
import { LessonPicker } from './Topics'

export function SaveLesson({ id }: { id: string }) {
  const { profile, update } = useApp()
  const saved = !!profile.readingList?.includes(id)
  const title = lessonMap.get(id)?.title
  if (!title) return null
  return (
    <button
      className="text save-lesson"
      aria-pressed={saved}
      title={
        saved ? 'Remove ' + title + ' from your reading list' : 'Save ' + title + ' to your reading list'
      }
      onClick={() => update((p) => (saved ? removeLesson(p, id) : addLessons(p, [id])))}
    >
      {saved ? <Check size={16} /> : <Plus size={16} />}
      {saved ? 'On reading list' : 'Save lesson'}
    </button>
  )
}

export function ReadingList({
  place,
  currentLesson,
}: {
  place: 'home' | 'practice' | 'reader'
  currentLesson?: string
}) {
  const { profile, update, learn, temporary } = useApp()
  const [view, show] = useState<'pick' | 'list'>()
  const { list, completed, next } = readingProgress(profile)
  const count = list.length
  const close = () => show(undefined)
  function open(id: string) {
    close()
    learn(id)
  }

  const add = (
    <button className="text add-lessons" onClick={() => show('pick')}>
      <Plus size={17} />
      Add lessons
    </button>
  )
  const manage = (
    <button className="text manage-list" onClick={() => show('list')}>
      {place === 'practice' ? (
        <>
          <Books size={16} />
          Reading list · {count}
        </>
      ) : (
        'View list'
      )}
    </button>
  )

  return (
    <>
      {place === 'home' ? (
        <section className={'reading-shelf' + (count ? ' has-lessons' : '')} aria-label="Reading list">
          <div className="row spread shelf-head">
            <div className="row shelf-label">
              <Books size={20} />
              <h2>Reading list</h2>
              <small aria-live="polite">
                {count ? completed + ' of ' + count + ' read' : 'Keep lessons here for later.'}
              </small>
            </div>
            <div className="row shelf-commands">
              {count > 0 && manage}
              {add}
            </div>
          </div>
          {count > 0 && (
            <div className="shelf-cards">
              {(next
                ? [
                    next,
                    ...list.filter((l) => l !== next && !profile.read.includes(l.id)),
                    ...list.filter((l) => profile.read.includes(l.id)),
                  ]
                : list
              )
                .slice(0, 3)
                .map((l) => (
                  <button key={l.id} onClick={() => open(l.id)}>
                    <SubjectIcon area={l.area} />
                    <span className="grow">
                      <small>
                        {l === next
                          ? (profile.lastLesson === l.id ? 'Continue' : 'Up next') + ' · '
                          : profile.read.includes(l.id)
                            ? 'Read · '
                            : ''}
                        {l.area}
                      </small>
                      <strong>{l.title}</strong>
                    </span>
                    <Right size={15} />
                  </button>
                ))}
            </div>
          )}
        </section>
      ) : place === 'reader' ? (
        <div className="row reader-list-buttons">
          {count > 0 && manage}
          {add}
        </div>
      ) : count ? (
        manage
      ) : (
        add
      )}
      {view === 'pick' && (
        <LessonPicker
          forList
          currentLesson={currentLesson}
          initial={[]}
          subjects={areas}
          close={close}
          apply={(ids) => {
            update((p) => addLessons(p, ids))
            close()
          }}
        />
      )}
      {view === 'list' && (
        <Modal title="Reading list" onClose={close}>
          <div className="list-detail">
            <div className="row spread">
              <p aria-live="polite">
                {count ? completed + ' of ' + count + ' read' : 'Add a lesson to get started.'}
              </p>
              {add}
            </div>
            <ol aria-label="Reading order">
              {list.map((l, i) => (
                <li key={l.id} className="row">
                  <span className="list-position">{i + 1}</span>
                  <button className="row open-listed grow" onClick={() => open(l.id)}>
                    <SubjectIcon area={l.area} />
                    <span className="grow">
                      <strong>{l.title}</strong>
                      <small>
                        {l.area}
                        {profile.read.includes(l.id) ? ' · Read' : next === l ? ' · Up next' : ''}
                      </small>
                    </span>
                  </button>
                  <div className="row list-edit">
                    <button
                      disabled={i === 0}
                      aria-label={'Move ' + l.title + ' up'}
                      title="Move up"
                      onClick={() => update((p) => moveLesson(p, l.id, -1))}
                    >
                      <MoveUp size={16} />
                    </button>
                    <button
                      disabled={i === count - 1}
                      aria-label={'Move ' + l.title + ' down'}
                      title="Move down"
                      onClick={() => update((p) => moveLesson(p, l.id, 1))}
                    >
                      <MoveDown size={16} />
                    </button>
                    <button
                      aria-label={'Remove ' + l.title}
                      title="Remove from reading list"
                      onClick={() => update((p) => removeLesson(p, l.id))}
                    >
                      <X size={17} />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            <div className="row spread list-footer">
              <small>
                {temporary ? 'Export progress to keep these changes.' : 'Changes save automatically.'}
              </small>
              <button className="primary" onClick={close}>
                {place === 'practice' ? 'Back to question' : 'Done'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
