import { useEffect, useRef, useState } from 'react'
import type { UpdateIssue, UpdateState } from '../../platform/desktop'
import type { Recovery } from '../../core/validateProfile'
import { updateSnapshot } from '../../platform/storage'
import type { Profile } from '../../core/profile'
import { Busy } from '../../components/Status'
import { Modal } from '../../components/Common'
import { Checked, External, Save, Again, X } from '../../components/Icons'
import './updates.css'

const problems: Record<UpdateIssue, string> = {
  check: 'Couldn’t verify the latest release on GitHub. Check your connection and try again.',
  download:
    'The download was interrupted or could not be verified. Check your connection and available disk space, then try again.',
  location:
    'Fieldbook needs a writable install location. On a Mac, move MLS Fieldbook to your Applications folder. On Windows, run the installer for this account.',
  backup:
    'Fieldbook couldn’t save a backup. Check available disk space and try again. Your progress is unchanged.',
  install:
    'The installer couldn’t start. Check disk space and permissions or download the latest release from GitHub.',
  interrupted:
    'The last update didn’t finish. Your current version is still installed. Try again or get the latest release from GitHub.',
}
const titles = {
  idle: 'Checking for updates',
  checking: 'Checking for updates',
  current: 'You’re up to date',
  updated: 'Update complete',
  available: 'Update available',
  downloading: 'Downloading update',
  installing: 'Preparing to restart',
  error: 'Update unavailable',
}
export function useDesktopUpdates(profile: Profile, blocked: string, recovery?: Recovery) {
  const api = window.fieldbookDesktop?.updates
  const [state, setState] = useState<UpdateState>()
  const [open, show] = useState(false)
  const [dismissed, hide] = useState<string>()
  const notice = state?.phase === 'available' ? state.version : state?.phase
  const [starting, start] = useState(false)
  const [cancelling, cancel] = useState(false)
  // A push from the desktop supersedes older in-flight status requests.
  const revision = useRef(0)
  const [message, tell] = useState('')
  useEffect(() => {
    if (!api) return
    let active = true
    const id = revision.current
    const unsubscribe = api.subscribe((next) => {
      if (!active) return
      revision.current++
      if (next.phase !== 'downloading') cancel(false)
      setState(next)
    })
    api
      .status()
      .then((value) => {
        if (active && id === revision.current) setState(value)
      })
      .catch(() => {
        if (active && id === revision.current) setState({ phase: 'error', current: '', error: 'check' })
      })
    return () => {
      active = false
      unsubscribe()
    }
  }, [api])
  function dismiss() {
    show(false)
    hide(notice)
    tell('')
  }
  async function check() {
    if (!api) return
    tell('')
    show(true)
    if (
      starting ||
      state?.phase === 'checking' ||
      state?.phase === 'installing' ||
      state?.phase === 'downloading'
    )
      return
    const id = ++revision.current
    const current = state?.current ?? ''
    setState({ phase: 'checking', current })
    try {
      const next = await api.check()
      if (id === revision.current) setState(next)
    } catch {
      if (id === revision.current) setState({ phase: 'error', current, error: 'check' })
    }
  }
  async function cancelDownload() {
    if (!api || cancelling) return
    cancel(true)
    tell('')
    try {
      const next = await api.cancel()
      if (next.phase !== 'downloading') {
        cancel(false)
        setState(next)
      }
    } catch {
      cancel(false)
      tell('Couldn’t cancel. Check the download status.')
    }
  }
  async function install() {
    if (!api || state?.phase !== 'available' || starting || blocked) return
    show(true)
    const snapshot = updateSnapshot(profile, recovery)
    if (!snapshot) {
      tell(
        'Your saved progress changed or could not be verified. Close other copies of Fieldbook and reopen the app before updating.',
      )
      return
    }
    start(true)
    tell('')
    try {
      await api.install(snapshot)
    } catch {
      tell('Couldn’t start the update. Close this window and check again.')
    } finally {
      start(false)
    }
  }
  const phase = state?.phase
  const unavailable = blocked || message
  const banner =
    state &&
    dismissed !== notice &&
    !blocked &&
    (state.phase === 'available' ? (
      <aside className="update-strip row" aria-label="Update available">
        <Save size={19} />
        <div className="grow row">
          <strong>MLS Fieldbook {state.version} is available</strong>
          <button className="text" onClick={() => show(true)}>
            What’s new
          </button>
        </div>
        <button onClick={dismiss}>Later</button>
        <button className="secondary" onClick={install}>
          Update and restart
        </button>
      </aside>
    ) : state.phase === 'updated' ? (
      <aside className="update-strip row" role="status">
        <Checked size={19} />
        <strong className="grow">Updated to MLS Fieldbook {state.current}</strong>
        <button aria-label="Dismiss" onClick={dismiss}>
          <X size={17} />
        </button>
      </aside>
    ) : state.phase === 'error' && state.error === 'interrupted' ? (
      <aside className="update-strip row" role="status">
        <strong className="grow">The last update didn’t finish.</strong>
        <button onClick={dismiss}>Later</button>
        <button className="secondary" onClick={check}>
          Check again
        </button>
      </aside>
    ) : null)
  const busy = starting || phase === 'downloading' || phase === 'installing'
  const dialog = open && state && api && (
    <Modal title={titles[state.phase]} onClose={dismiss} locked={busy}>
      <div className="update-details">
        {state.phase === 'available' ? (
          <>
            <div className="update-version row">
              <strong>Version {state.version}</strong>
              <span>{Math.ceil(state.size / 1_000_000)} MB</span>
            </div>
            <ul>
              {state.notes.map((note, i) => (
                <li key={i}>{note}</li>
              ))}
            </ul>
            {unavailable ? (
              <p role="status">{unavailable}</p>
            ) : (
              <p className="update-hint">
                Fieldbook will back up your progress on this device before restarting.
              </p>
            )}
            <div className="row update-actions">
              <button disabled={starting} onClick={dismiss}>
                Later
              </button>
              <button className="primary" disabled={!!unavailable || starting} onClick={install}>
                {starting ? (
                  <Busy>Preparing update…</Busy>
                ) : (
                  <>
                    <Again size={17} />
                    Update and restart
                  </>
                )}
              </button>
            </div>
          </>
        ) : state.phase === 'downloading' ? (
          <>
            <p className="row spread">
              Version {state.version}
              <strong>{state.percent}%</strong>
            </p>
            <progress max={100} value={state.percent} aria-label="Download progress" />
            <div className="row update-actions">
              <button disabled={cancelling} onClick={cancelDownload}>
                {cancelling ? <Busy>Cancelling…</Busy> : 'Cancel download'}
              </button>
            </div>
            {message && <p role="alert">{message}</p>}
          </>
        ) : state.phase === 'installing' ? (
          <Busy>
            Saving a backup and preparing version {state.version}. Fieldbook will reopen automatically.
          </Busy>
        ) : state.phase === 'error' ? (
          <>
            <p role="alert">{message || problems[state.error]}</p>
            <div className="row update-actions">
              <button
                onClick={() =>
                  void api
                    .releases()
                    .catch(() => tell('Open the MLS Fieldbook releases page on GitHub.'))
                }
              >
                GitHub releases <External size={15} />
              </button>
              <button className="primary" onClick={check}>
                Try again
              </button>
            </div>
          </>
        ) : state.phase === 'current' || state.phase === 'updated' ? (
          <>
            <p role="status">
              You’re using MLS Fieldbook {state.current}. Fieldbook checks for updates automatically.
            </p>
            <div className="row update-actions">
              <button className="primary" onClick={dismiss}>
                Done
              </button>
            </div>
          </>
        ) : (
          <Busy>Looking for a new release on GitHub…</Busy>
        )}
      </div>
    </Modal>
  )
  const footer = api && (
    <button className="text update-link" onClick={check}>
      {state?.current && 'v' + state.current + ' · '}Check for updates
    </button>
  )
  return { check, banner, footer, dialog }
}
