import { useEffect, useState, type FormEvent } from 'react'
import { Modal } from '../../components/Common'
import { Save, Upload } from '../../components/Icons'
import { prepareLocalLibrary } from '../../core/localLibrary'
import { parseProfile, type Recovery } from '../../core/validateProfile'
import { unchanged } from '../../platform/storage'
import { useApp } from '../../shell/context'

type Result = {
  error?: boolean
  space?: boolean
  cancelled?: boolean
  ok?: boolean
  raw?: string
  count?: number
  images?: number
  books?: number
  encrypted?: boolean
  legacy?: boolean
  locked?: boolean
}
type Transfer = {
  status: () => Promise<Result>
  inspect: (password: string) => Promise<Result>
  save: (password: string, includeBooks: boolean) => Promise<Result>
  cancel: () => Promise<Result>
  activate: () => Promise<Result>
}
const transfer = (window as Window & { fieldbookTransfer?: Transfer }).fieldbookTransfer
export function LibraryTransfer({ recovery }: { recovery?: Recovery } = {}) {
  const { profile, temporary } = useApp()
  const [status, setStatus] = useState<Result>()
  const [mode, setMode] = useState<'import' | 'export'>()
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<Result & { checked: string }>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const timed = !!profile.session?.deadline && profile.session.phase !== 'done'
  useEffect(() => {
    if (transfer)
      void transfer
        .status()
        .then(setStatus)
        .catch(() => setStatus({ error: true }))
  }, [])
  if (!transfer)
    return recovery ? <p>Reopen Fieldbook with the library you used to study, then try again.</p> : null
  if (temporary && !recovery) return null
  const api = transfer
  const saving = mode === 'export'
  function summary(data: Result) {
    return [
      data.count + (data.count === 1 ? ' question' : ' questions'),
      data.images + (data.images === 1 ? ' image' : ' images'),
      data.books + (data.books === 1 ? ' original PDF' : ' original PDFs'),
    ].join(' · ')
  }
  function close() {
    if (preview) void api.cancel()
    setPreview(undefined)
    setError('')
    setMode(undefined)
  }
  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || timed) return
    const form = event.currentTarget
    setError('')
    setBusy(true)
    try {
      if (preview) {
        if (!unchanged(preview.checked)) {
          await api.cancel()
          setPreview(undefined)
          setError('Your progress changed. Reopen Fieldbook and try again.')
          return
        }
        if (!(await api.activate()).ok) throw Error()
        window.location.reload()
        return
      }
      const data = new FormData(form)
      const password = String(data.get('password') ?? '')
      if (password.length < 12 || password.length > 512 || !password.trim()) {
        setError('Use a password with 12 to 512 characters.')
        return
      }
      if (saving && password !== data.get('confirm')) {
        setError('The passwords do not match.')
        return
      }
      const result = await (saving ? api.save(password, data.has('books')) : api.inspect(password))
      if (result.cancelled) return
      form.reset()
      if (result.space) {
        setError('Free up disk space and try again.')
        return
      }
      if (result.error) throw Error()
      if (saving) {
        if (!result.ok) throw Error()
        setNotice('Encrypted library exported. ' + summary(result))
        close()
      } else {
        if (!result.raw) throw Error()
        const { records } = prepareLocalLibrary(result.raw, true)
        const checked = recovery?.raw ?? JSON.stringify(profile)
        try {
          parseProfile(checked, records)
        } catch {
          await api.cancel()
          setError(
            'This library is missing questions used in your progress. Choose the original library or a compatible newer copy.',
          )
          return
        }
        setPreview({ checked, count: result.count, images: result.images, books: result.books })
      }
    } catch {
      if (!saving) await api.cancel().catch(() => {})
      setPreview(undefined)
      setError(
        saving
          ? 'Export failed. Use a new filename in a writable folder and check access to the library.'
          : 'Import failed. Check the password, library version and device permissions. Existing questions must keep their IDs. Your library is unchanged.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="backup transfer-section">
      {!recovery && <h2>Study library</h2>}
      <p>
        {recovery
          ? 'Import the matching .mlsbooks file to reconnect your saved answers.'
          : status?.locked || status?.error
            ? 'The local library could not be opened. Check your system permissions or import a compatible backup.'
            : status?.count
              ? status.count +
                ' local questions · ' +
                (status.encrypted ? 'Encrypted on this device' : 'Unencrypted on this device')
              : 'You can study with the included materials or import an encrypted .mlsbooks file.'}
      </p>
      {timed ? (
        <p>Finish your timed session before changing libraries.</p>
      ) : (
        <div className="row">
          <button
            className={recovery ? 'primary' : 'secondary'}
            onClick={() => {
              setNotice('')
              setMode('import')
            }}
          >
            <Upload size={16} />
            Import library
          </button>
          {!recovery && !!status?.count && (
            <button
              onClick={() => {
                setNotice('')
                setMode('export')
              }}
            >
              <Save size={16} />
              Export library
            </button>
          )}
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      {mode && (
        <Modal
          title={
            preview
              ? 'Use this library?'
              : saving
                ? 'Export encrypted library'
                : 'Import encrypted library'
          }
          onClose={close}
          locked={busy}
        >
          <form className="transfer-form" onSubmit={apply}>
            {preview ? (
              <>
                <strong>{summary(preview)}</strong>
                <p>
                  Fieldbook will reload with this library and remember it for your computer account. Your
                  progress stays separate. The previous library remains on this device.
                </p>
              </>
            ) : (
              <>
                <p>
                  {saving
                    ? 'Choose a password for a new .mlsbooks file. Keep it separately. It cannot be reset. Progress and notes are excluded.'
                    : 'Enter the file password, then choose a trusted .mlsbooks file. After import, your computer remembers the key. Your operating system may ask for permission.'}
                </p>
                <label>
                  {' '}
                  {saving ? 'New password' : 'Library password'}
                  <input
                    name="password"
                    required
                    minLength={12}
                    maxLength={512}
                    type="password"
                    autoComplete="off"
                    disabled={busy}
                  />
                </label>
                {saving && (
                  <>
                    <small>Use at least 12 characters.</small>
                    <label>
                      Confirm password
                      <input
                        name="confirm"
                        type="password"
                        required
                        maxLength={512}
                        autoComplete="off"
                        disabled={busy}
                      />
                    </label>
                    {(!!status?.books || status?.legacy) && (
                      <label className="row">
                        <input type="checkbox" name="books" disabled={busy} />
                        Include all PDFs in the library
                        {status?.legacy ? ', including the previous encrypted collection' : ''}
                      </label>
                    )}
                    <small>
                      Only include materials you have permission to transfer. Exporting leaves the source
                      files unchanged.
                    </small>
                  </>
                )}
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="row">
              <button disabled={busy} type="button" onClick={close}>
                Cancel
              </button>
              <button className="primary" type="submit" disabled={busy || timed}>
                {busy
                  ? 'Please wait…'
                  : preview
                    ? 'Use library and reload'
                    : saving
                      ? 'Choose save location'
                      : 'Choose library file'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}
