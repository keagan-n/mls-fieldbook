import { useEffect, useState } from 'react'
import { loadProfile, persist } from '../platform/storage'
import type { Profile } from '../core/profile'

export function useProfile(onRestore: () => void) {
  const [initial] = useState(loadProfile)
  const [profile, update] = useState(initial.profile),
    [warning, warn] = useState(initial.warning)
  useEffect(() => {
    if (warning) return
    try {
      persist(profile)
    } catch {
      warn('Progress cannot be saved automatically. Export a backup from Progress before closing.')
    }
  }, [profile, warning])
  function restore(data: Profile) {
    try {
      persist(data)
      update(data)
      warn('')
      onRestore()
    } catch {
      warn('The backup could not be saved. Current progress is unchanged.')
    }
  }
  return { profile, update, warning, restore }
}
