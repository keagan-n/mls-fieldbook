import { emptyProfile, type Profile } from '../core/profile'
import { parseProfile } from '../core/validateProfile'

const key = 'mls-fieldbook.profile.v1'
export const fileName = 'MLS-Fieldbook-progress.json'

export function loadProfile() {
  try {
    const raw = localStorage.getItem(key)
    return { profile: raw === null ? emptyProfile() : parseProfile(raw), warning: '' }
  } catch {
    return {
      profile: emptyProfile(),
      warning:
        'Previous progress could not be read. Automatic saving is off to protect the original. Back up this session from Progress.',
    }
  }
}
export function persist(profile: Profile) {
  localStorage.setItem(key, JSON.stringify(profile))
}
// Confirm the exact bytes read by the isolated preload match the last
// rendered state and can be imported through Progress after a restart.
export function readyForUpdate(profile: Profile) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw || raw !== JSON.stringify(profile) || new Blob([raw]).size > 6_000_000) return false
    parseProfile(raw)
    return true
  } catch {
    return false
  }
}
export function download(profile: Profile) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(profile)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
