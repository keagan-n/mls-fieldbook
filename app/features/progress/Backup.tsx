import { useRef, useState } from 'react'
import { type Profile } from '../../core/profile'
import { useApp } from '../../shell/context'
import { Modal } from '../../components/Common'
import { Save, Upload } from '../../components/Icons'
import { download } from '../../platform/storage'
import { StartFresh } from './StartFresh'
import { missingLibrary, parseProfile } from '../../core/validateProfile'

export function Backup() {
  const { profile, restore, temporary } = useApp()
  const input = useRef<HTMLInputElement>(null)
  const [incoming, read] = useState<Profile>(),
    [error, setError] = useState('')
  async function showBackups() {
    const opened = await window.fieldbookDesktop?.updates?.backups().catch(() => false)
    setError(
      opened
        ? ''
        : 'No update folder opened. Your first automatic backup is saved when you install an update here.',
    )
  }
  async function load(file?: File) {
    if (!file) return
    let raw = ''
    try {
      if (file.size > 6_000_000) throw Error()
      raw = await file.text()
      const p = parseProfile(raw)
      read(p)
      setError('')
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
    }
    if (input.current) input.current.value = ''
  }
  return (
    <div className="backup">
      <h2>Your data</h2>
      <p>
        {temporary ? 'Changes in this window are temporary.' : 'Progress and notes stay on this device.'}{' '}
        Keep your backup private.
      </p>
      <div className="row">
        <button className="secondary" onClick={() => download(profile)}>
          <Save size={16} />
          Export progress
        </button>
        <button onClick={() => input.current?.click()}>
          <Upload size={16} />
          Restore backup
        </button>
        {window.fieldbookDesktop?.updates && (
          <button className="text" onClick={showBackups}>
            Open update backups
          </button>
        )}
        {!temporary && <StartFresh />}
      </div>
      <input
        hidden
        type="file"
        accept="application/json,.json"
        ref={input}
        onChange={(e) => load(e.target.files?.[0])}
      />
      {error && <p role="alert">{error}</p>}
      {incoming && (
        <Modal title="Restore progress?" onClose={() => read(undefined)}>
          <p>
            This replaces the current {profile.log.length} answers, notes and any active session with the
            backup containing {incoming.log.length} answers. Export the current profile first if you want
            to keep it.
          </p>
          <div className="row">
            <button onClick={() => read(undefined)}>Cancel</button>
            <button
              className="primary"
              onClick={() => {
                restore(incoming)
                read(undefined)
              }}
            >
              Restore backup
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
