import { useState } from 'react'
import { Modal } from '../../components/Common'
import { useApp } from '../../shell/context'

export function StartFresh() {
  const { startFresh } = useApp()
  const [open, show] = useState(false)
  const [failed, fail] = useState(false)
  function close() {
    show(false)
    fail(false)
  }
  return (
    <>
      <button className="text no" onClick={() => show(true)}>
        Start fresh
      </button>
      {open && (
        <Modal title="Reset progress on this device?" onClose={close}>
          <p>
            This clears your answers, notes, saved cases, reading history, study plan and any unfinished
            session. You can’t undo this in the app.
          </p>
          <p>
            Your study library and existing backup files will stay on this device. No export is required.
          </p>
          {failed && (
            <p role="alert">
              Progress could not be reset. Close other copies of Fieldbook, check device storage and
              reopen the app.
            </p>
          )}
          <div className="row">
            <button onClick={close}>Cancel</button>
            <button
              className="secondary no"
              onClick={() => {
                if (!startFresh()) fail(true)
              }}
            >
              Reset progress
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
