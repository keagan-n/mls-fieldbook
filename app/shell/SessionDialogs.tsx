import { Modal } from '../components/Common'
import { checked } from '../core/study'
import { useApp } from './context'

export type Dialog = 'goal' | 'guide' | 'exam' | 'resume' | 'discard' | 'finish'

export function SessionDialogs({ modal, close }: { modal: Dialog | undefined; close: () => void }) {
  const { profile, update, resume, finish, discard } = useApp()
  const active = profile.session?.phase !== 'done' ? profile.session : undefined
  return (
    <>
      {modal === 'resume' && active && (
        <Modal title="Session in progress" onClose={close}>
          <p>
            {active.stream
              ? 'Finish or resume your practice before starting another set.'
              : 'Resume ' + active.title + ' or discard it before starting another set.'}
          </p>
          <div className="row">
            <button className="primary" onClick={resume}>
              Resume
            </button>
            {active.stream && checked(active) > 0 ? (
              <button onClick={finish}>Finish &amp; review</button>
            ) : (
              <button onClick={discard}>Discard session</button>
            )}
          </div>
        </Modal>
      )}
      {modal === 'finish' && (
        <Modal title="Finish practice?" onClose={close}>
          <p>Your current choice hasn’t been checked. Only checked answers will count.</p>
          <div className="row">
            <button onClick={close}>Go back</button>
            <button className="primary" onClick={finish}>
              Finish practice
            </button>
          </div>
        </Modal>
      )}
      {modal === 'discard' && active && (
        <Modal title="Discard this session?" onClose={close}>
          <p>
            {active.deadline
              ? 'Unsubmitted timed answers will be lost.'
              : 'Your checked answers will stay in your history.'}
          </p>
          <div className="row">
            <button onClick={close}>Cancel</button>
            <button
              className="primary"
              onClick={() => {
                update((v) => ({ ...v, session: undefined }))
                close()
              }}
            >
              Discard session
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
