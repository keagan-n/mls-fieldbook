import { secondsPerCase, type Credential } from '../../core/library'
import { useApp } from '../../shell/context'
import { Modal } from '../../components/Common'

export function Guide({ close, initial }: { close: () => void; initial?: Credential }) {
  const { profile } = useApp()
  const target = initial ?? profile.plan?.target ?? 'ASCP'
  return (
    <Modal title="Timed practice" onClose={close}>
      <p>
        Study gives feedback after each answer. For a timer, open Library, choose Custom practice and
        select Timed practice.
      </p>
      <p>
        Fieldbook allows {secondsPerCase(target)} seconds per question with your {target} setting. The
        clock keeps running after you leave. After submission, review your answers, explanations and
        textbook pages.
      </p>
      <p>Practice scores don’t predict certification results.</p>
    </Modal>
  )
}
