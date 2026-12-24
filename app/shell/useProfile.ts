import { useEffect, useRef, useState } from 'react'
import { loadProfile, persist } from '../platform/storage'
import { emptyProfile, type Profile } from '../core/profile'

export function useProfile(onRestore: () => void, onReset: () => void) {
  const [initial] = useState(loadProfile)
  const last = useRef(initial.raw)
  const [profile, update] = useState(initial.profile),
    [warning, warn] = useState(initial.warning)
  useEffect(() => {
    if (warning) return
    try {
      last.current = persist(profile, last.current)
    } catch {
      warn(
        'Automatic saving is paused. Check available space or close other copies of Fieldbook. Changes in this window are temporary.',
      )
    }
  }, [profile, warning])
  function restore(data: Profile) {
    try {
      last.current = persist(data, last.current)
      update(data)
      warn('')
      onRestore()
    } catch {
      warn('The backup could not be saved. Current progress is unchanged.')
    }
  }
  function startFresh() {
    try {
      last.current = persist(emptyProfile(), last.current)
    } catch {
      return false
    }
    onReset()
    return true
  }
  return { profile, update, warning, restore, startFresh, recovery: initial.recovery }
}
