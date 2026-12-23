import { Modal } from '../../components/Common'
import { endLessonPractice, lessonPracticeExit } from '../../core/adaptive'
import { useApp } from '../../shell/context'

export function EndLessonDialog({ cancel, exit }: { cancel: () => void; exit: () => void }) {
  const { profile, update, temporary } = useApp()
  const s = profile.session
  if (!s) return null
  const lessonExit = lessonPracticeExit(s)
  if (!lessonExit) return null
  const item = s.items[s.index]
  function endLesson() {
    const at = Date.now()
    update((prev) => endLessonPractice(prev, at))
    exit()
  }
  return (
    <Modal title="End lesson practice?" onClose={cancel}>
      {s.phase === 'answer' && item.pick !== undefined && (
        <p>Your unchecked choice will be discarded.</p>
      )}
      <p>
        {temporary
          ? 'Your checked answers stay in this session. Export progress before closing the app to keep them.'
          : 'Your checked answers stay in your history. Your reading list, notes and study selections stay the same.'}
      </p>
      <p>
        {lessonExit === 'pause'
          ? 'You can resume your earlier practice from Study with a new question.'
          : 'You’ll return to Study with no practice session in progress.'}
      </p>
      <div className="row">
        <button onClick={cancel}>Keep practicing</button>
        <button className="primary" onClick={endLesson}>
          End lesson practice
        </button>
      </div>
    </Modal>
  )
}
