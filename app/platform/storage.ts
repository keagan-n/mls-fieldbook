import { emptyProfile, type Profile } from '../core/profile'
import { missingLibrary, parseProfile, type Recovery } from '../core/validateProfile'

const key = 'mls-fieldbook.profile.v1'
export const fileName = 'MLS-Fieldbook-progress.json'

export function loadProfile() {
  let raw: string | null | undefined
  let recovery: Recovery | undefined
  try {
    raw = localStorage.getItem(key)
    return { raw, profile: raw === null ? emptyProfile() : parseProfile(raw), warning: '', recovery }
  } catch {
    try {
      if (raw) recovery = missingLibrary(raw)
    } catch {
      // A damaged snapshot must never be treated as a missing library.
    }
    return {
      raw,
      recovery,
      profile: emptyProfile(),
      warning: 'Previous progress could not be read. Automatic saving is off to protect the original.',
    }
  }
}

export function unchanged(expected: string | null | undefined) {
  return expected !== undefined && localStorage.getItem(key) === expected
}

export class ProfileChanged extends Error {}

export function persist(profile: Profile, expected: string | null | undefined) {
  if (expected === undefined) throw Error('Storage was unavailable')
  if (!unchanged(expected)) throw new ProfileChanged('Saved progress changed')
  const next = JSON.stringify(profile)
  if (next !== expected) {
    localStorage.setItem(key, next)
    // Confirm the write before advancing the snapshot or replacing the workspace.
    const stored = localStorage.getItem(key)
    if (stored !== next) {
      if (stored !== expected) throw new ProfileChanged('Saved progress changed')
      throw Error('Could not verify the saved profile')
    }
  }
  return next
}

// Only offer the preload the exact bytes we checked. A recovery snapshot never
// becomes the editable profile, and a timed attempt must be committed first.
export function updateSnapshot(profile: Profile, recovery?: Recovery) {
  try {
    const raw = recovery?.raw ?? JSON.stringify(profile)
    if (!unchanged(raw) || new Blob([raw]).size > 6_000_000) return
    if (recovery) {
      const checked = missingLibrary(raw)
      if (!checked || checked.deadline !== undefined) return
    } else {
      const session = parseProfile(raw).session
      if (session?.deadline !== undefined && session.phase !== 'done') return
    }
    return raw
  } catch {
    return
  }
}
export function download(profile: Profile | string) {
  const raw = typeof profile === 'string' ? profile : JSON.stringify(profile)
  const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  try {
    link.click()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }
}
