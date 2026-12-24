import { useRef, useState } from 'react'
import { type Profile } from '../../core/profile'
import { useApp, type SaveIssue } from '../../shell/context'
import { Modal } from '../../components/Common'
import { Save, Upload } from '../../components/Icons'
import { Busy } from '../../components/Status'
import { download } from '../../platform/storage'
import { SaveProblem, StartFresh } from './StartFresh'
import { missingLibrary, parseProfile } from '../../core/validateProfile'

export function Backup() {
  const { profile, restore, temporary } = useApp()
  const input = useRef<HTMLInputElement>(null)
  const [incoming, read] = useState<Profile>()
  const [error, setError] = useState('')
  const [issue, setIssue] = useState<SaveIssue>()
  const [pending, setPending] = useState<'read' | 'folder'>()
  async function showBackups() {
    if (pending) return
    setError('')
    setPending('folder')
    try {
      const opened = await window.fieldbookDesktop?.updates?.backups()
      if (!opened)
        setError(
          'No update folder opened. Your first automatic backup is saved when you install an update here.',
        )
    } catch {
      setError('Couldn’t open the backup folder. Check file access and try again.')
    } finally {
      setPending(undefined)
    }
  }
  async function load(file?: File) {
    if (!file || pending) return
    let raw = ''
    setPending('read')
    setError('')
    setIssue(undefined)
    try {
      if (file.size > 6_000_000) {
        setError('This file exceeds the 6 MB progress limit. Use Import library for a .mlsbooks file.')
        return
      }
      raw = await file.text()
      read(parseProfile(raw))
    } catch {
      let needsLibrary = false
      try {
        needsLibrary = !!missingLibrary(raw)
      } catch {
        /* invalid JSON */
      }
      setError(
        needsLibrary
          ? 'This backup uses local questions. Import the matching study library first, then restore this backup.'
          : 'This file could not be verified. Choose a Fieldbook progress backup (.json). Your progress is unchanged.',
      )
    } finally {
      if (input.current) input.current.value = ''
      setPending(undefined)
    }
  }
  function exportProgress() {
    setError('')
    try {
      download(profile)
    } catch {
      setError('Couldn’t start the export. Check download permissions and try again.')
    }
  }
  return (
    <section className="backup profile-data" aria-label="Your data">
      <h2>Your data</h2>
      <p>
        {temporary ? 'Changes in this window are temporary.' : 'Progress and notes stay on this device.'}{' '}
        Keep your backup private.
      </p>
      <div className="row data-actions" aria-busy={!!pending}>
        <button className="secondary" onClick={exportProgress} disabled={!!pending}>
          <Save size={16} />
          Export progress
        </button>
        <button className="secondary" onClick={() => input.current?.click()} disabled={!!pending}>
          {pending === 'read' ? (
            <Busy>Reading backup…</Busy>
          ) : (
            <>
              <Upload size={16} />
              Restore backup
            </>
          )}
        </button>
        {window.fieldbookDesktop?.updates && (
          <button className="text" onClick={showBackups} disabled={!!pending}>
            {pending === 'folder' ? <Busy>Opening folder…</Busy> : 'Open update backups'}
          </button>
        )}
      </div>
      <input
        hidden
        type="file"
        accept="application/json,.json"
        ref={input}
        onChange={(e) => load(e.target.files?.[0])}
      />
      {error && (
        <p role="alert" className="data-error">
          {error}
        </p>
      )}
      {!temporary && (
        <div className="row reset-row">
          <div className="grow">
            <strong>Reset progress</strong>
            <small>Clear study history and notes. Keep your library and backups.</small>
          </div>
          <StartFresh disabled={!!pending} />
        </div>
      )}
      {incoming && (
        <Modal title="Restore progress?" onClose={() => read(undefined)}>
          <p>
            This replaces your current progress, notes and any unfinished session. Your study library
            stays on this device.
          </p>
          <p>
            <strong>
              {profile.log.length} {profile.log.length === 1 ? 'answer' : 'answers'} now
            </strong>{' '}
            · {incoming.log.length} in this backup
          </p>
          {issue && <SaveProblem issue={issue} />}
          <div className="row dialog-actions">
            <button onClick={() => read(undefined)}>Cancel</button>
            {(!issue || issue === 'unverified') && (
              <button className="primary" onClick={() => setIssue(restore(incoming))}>
                Restore backup
              </button>
            )}
          </div>
        </Modal>
      )}
    </section>
  )
}
