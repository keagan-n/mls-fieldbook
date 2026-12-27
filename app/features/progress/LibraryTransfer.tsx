import { useEffect, useState, type FormEvent } from 'react'
import { Busy } from '../../components/Status'
import { Modal } from '../../components/Common'
import { Save, Upload } from '../../components/Icons'
import { studyBank, libraryLessons, lessonMap, lessons } from '../../core/library'
import { prepareLocalLibrary, reviewReplacement } from '../../core/localLibrary'
import { parseProfile, type Recovery } from '../../core/validateProfile'
import { unchanged } from '../../platform/storage'
import { useApp } from '../../shell/context'

type Result = {
  error?: boolean
  space?: boolean
  requiredBytes?: number
  incomplete?: boolean
  cancelled?: boolean
  ok?: boolean
  raw?: string
  count?: number
  images?: number
  imageDigests?: Record<string, string>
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
  const [preview, setPreview] = useState<Result & { checked: string; eligible: number }>()
  const [activated, setActivated] = useState(false)
  const [operation, setOperation] = useState('')
  const busy = !!operation
  const [notice, setNotice] = useState('')
  const timed = !!profile.session?.deadline && profile.session.phase !== 'done'
  useEffect(() => {
    let current = true
    if (transfer)
      void transfer.status().then(
        (value) => {
          if (current) setStatus(value ?? { error: true })
        },
        () => {
          if (current) setStatus({ error: true })
        },
      )
    return () => {
      current = false
    }
  }, [])
  if (!transfer) {
    if (recovery) return <p>Reopen Fieldbook with the library you used to study, then try again.</p>
    return !studyBank.length ? (
      <p id="study-library" tabIndex={-1}>
        Open the desktop app with your study library to check its availability.
      </p>
    ) : null
  }
  if (temporary && !recovery) return null
  const api = transfer
  const chapters = libraryLessons.filter((l) => lessonMap.has(l.id)).length
  const illustrated = lessons.reduce((n, l) => n + (l.images?.flat().length ?? 0), 0)
  const visual = studyBank.filter((q) => q.images?.length).length
  const saving = mode === 'export'
  function summary(data: Result) {
    return [
      data.count + (data.count === 1 ? ' question' : ' questions'),
      data.images + (data.images === 1 ? ' image' : ' images'),
      data.books + (data.books === 1 ? ' original PDF' : ' original PDFs'),
    ].join(' · ')
  }
  function close() {
    if (preview) void api.cancel().catch(() => {})
    setPreview(undefined)
    setError('')
    setMode(undefined)
  }
  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || timed || activated) return
    const form = event.currentTarget
    setError('')
    setOperation(
      preview ? 'Switching libraries…' : saving ? 'Exporting library…' : 'Checking library file…',
    )
    try {
      if (preview) {
        if (!unchanged(preview.checked)) {
          await api.cancel()
          setPreview(undefined)
          setError('Your progress changed. Reopen Fieldbook and try again.')
          return
        }
        const result = await api.activate()
        if (!result.ok) {
          setError(
            result.space
              ? 'Free up disk space and try again.'
              : 'The library was verified, but Fieldbook could not select it. Check write permissions and try again.',
          )
          return
        }
        setActivated(true)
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
      if (result.incomplete) {
        setError('This download is incomplete. Wait for the finished .mlsbooks file.')
        return
      }
      if (result.space) {
        setError(
          result.requiredBytes
            ? 'Allow at least ' +
                Math.ceil(result.requiredBytes / 1_000_000) +
                ' MB of free space on this device and try again.'
            : 'Free up disk space and try again.',
        )
        return
      }
      if (result.error) throw Error()
      if (saving) {
        if (!result.ok) throw Error()
        setNotice('Encrypted library exported. ' + summary(result))
        close()
      } else {
        if (!result.raw) throw Error()
        setOperation('Matching textbook questions…')
        const { records, swaps } = prepareLocalLibrary(result.raw, true)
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
        const eligible = await reviewReplacement(records, swaps, result.imageDigests)
        if (eligible === null) {
          await api.cancel()
          setError(
            'This file would remove a practice question or has an unmatched image. Choose a complete, compatible library. Your current library is unchanged.',
          )
          return
        }
        setPreview({
          checked,
          eligible,
          count: result.count,
          images: result.images,
          books: result.books,
        })
      }
    } catch {
      if (preview) {
        setError(
          'Fieldbook could not confirm the switch. Quit and reopen Fieldbook, then check Study library before importing again.',
        )
        return
      }
      if (!saving) await api.cancel().catch(() => {})
      setPreview(undefined)
      setError(
        saving
          ? 'Export failed. Use a new filename in a writable folder and check access to the library.'
          : 'Import failed. Use the complete .mlsbooks file and its password. Check file access and library compatibility. Your library is unchanged.',
      )
    } finally {
      setOperation('')
    }
  }
  return (
    <section className="backup transfer-section">
      {!recovery && (
        <h2 id="study-library" tabIndex={-1}>
          Study library
        </h2>
      )}
      <p>
        {!status ? (
          <Busy>Checking study library…</Busy>
        ) : recovery ? (
          'Import the matching .mlsbooks file to reconnect your saved answers.'
        ) : status?.locked || status?.error ? (
          'The local library could not be opened. Check your system permissions or import a compatible backup.'
        ) : status?.count ? (
          status.count +
          ' stored · ' +
          studyBank.filter((q) => q.local).length +
          ' available for practice · ' +
          (chapters ? chapters + (chapters === 1 ? ' library lesson · ' : ' library lessons · ') : '') +
          (illustrated ? illustrated + ' lesson figures · ' : '') +
          (visual ? visual + ' image questions · ' : '') +
          (status.books
            ? status.books + (status.books === 1 ? ' original PDF · ' : ' original PDFs · ')
            : '') +
          (status.encrypted ? 'Encrypted on this device' : 'Unencrypted on this device')
        ) : (
          'Use the included questions or import an encrypted .mlsbooks file to switch to library questions only.'
        )}
      </p>
      {(status?.locked || status?.error) && !recovery && !timed && (
        <button className="text" onClick={() => window.location.reload()}>
          Retry opening library
        </button>
      )}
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
          locked={busy || activated}
        >
          {activated ? (
            <p role="status">
              <Busy>Opening your new library…</Busy> If this window stays open, quit and reopen Fieldbook
              to finish.
            </p>
          ) : (
            <form className="transfer-form" onSubmit={apply} aria-busy={busy}>
              {preview ? (
                <>
                  <strong role="status">{summary(preview)}</strong>
                  <p>
                    {preview.eligible} practice{' '}
                    {preview.eligible === 1 ? 'question matches' : 'questions match'} the textbook
                    review. Fieldbook checks the images again when it reopens. Clinical review is
                    pending.
                  </p>
                  {!preview.eligible && (
                    <p role="alert">This library has no available practice questions.</p>
                  )}
                  <p>
                    After reload, only questions from this library will appear. Included lessons stay
                    available as readings. Your progress and previous library stay on this device.
                    Fieldbook remembers your selection for this computer account.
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
                        Only include materials you have permission to transfer. Exporting leaves the
                        source files unchanged.
                      </small>
                    </>
                  )}
                </>
              )}
              {error && (
                <p role="alert" className="data-error">
                  {error}
                </p>
              )}
              <div className="row">
                <button disabled={busy} type="button" onClick={close}>
                  Cancel
                </button>
                <button className="primary" type="submit" disabled={busy || timed}>
                  {busy ? (
                    <Busy>{operation}</Busy>
                  ) : preview ? (
                    'Use library and reload'
                  ) : saving ? (
                    'Choose save location'
                  ) : (
                    'Choose library file'
                  )}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </section>
  )
}
