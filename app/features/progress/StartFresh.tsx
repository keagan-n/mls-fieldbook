import { useState } from 'react'
import { Modal } from '../../components/Common'
import { Again } from '../../components/Icons'
import { useApp, type SaveIssue } from '../../shell/context'

export function SaveProblem({ issue }: { issue: SaveIssue }) {
  const { reopenProfile } = useApp()
  const changed = issue === 'conflict'
  return (
    <div className="save-problem" role="alert">
      <strong>
        {changed
          ? 'Saved progress changed'
          : issue === 'unreadable'
            ? 'Storage was unavailable'
            : 'Couldn’t confirm the save'}
      </strong>
      {issue === 'unverified' ? (
        <p>
          Check free space and storage access, then try again. This window still shows your previous
          progress.
        </p>
      ) : (
        <>
          <p>
            Fieldbook protected the saved copy. Reopening it discards any unsaved work in this window.
            You can then try again.
          </p>
          <button type="button" className="secondary" onClick={reopenProfile}>
            Reopen saved progress
          </button>
        </>
      )}
    </div>
  )
}

export function StartFresh({ disabled = false }: { disabled?: boolean }) {
  const { startFresh } = useApp()
  const [open, show] = useState(false)
  const [issue, setIssue] = useState<SaveIssue>()
  function close() {
    show(false)
    setIssue(undefined)
  }
  return (
    <>
      <button
        type="button"
        className="text no start-fresh"
        disabled={disabled}
        onClick={() => show(true)}
      >
        <Again size={16} aria-hidden />
        Start fresh
      </button>
      {open && (
        <Modal title="Reset progress on this device?" onClose={close}>
          <p>
            This permanently clears your answers, notes, saved cases, reading list, lesson history, study
            plan and any unfinished session.
          </p>
          <p>Your study library and backup files stay on this device. No export is required.</p>
          {issue && <SaveProblem issue={issue} />}
          <div className="row dialog-actions">
            <button onClick={close}>Cancel</button>
            {(!issue || issue === 'unverified') && (
              <button className="reset-confirm" onClick={() => setIssue(startFresh())}>
                {issue ? 'Retry reset' : 'Reset progress'}
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}
