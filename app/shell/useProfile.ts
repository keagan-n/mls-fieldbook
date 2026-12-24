import { useEffect, useRef, useState } from 'react'
import { loadProfile, persist, ProfileChanged } from '../platform/storage'
import { emptyProfile, type Profile } from '../core/profile'
import type { SaveIssue } from './context'

export type ProfileChange = 'reset' | 'restored' | 'reopened'

export function useProfile(onReplace: (reason: ProfileChange) => void) {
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
  function replace(data: Profile, reason: 'reset' | 'restored'): SaveIssue | undefined {
    if (last.current === undefined) return 'unreadable'
    try {
      persist(data, last.current)
    } catch (error) {
      if (error instanceof ProfileChanged) return 'conflict'
      return 'unverified'
    }
    // The old workspace must never write an old session over a confirmed replacement.
    last.current = undefined
    onReplace(reason)
    return undefined
  }
  return {
    profile,
    update,
    warning,
    recovery: initial.recovery,
    restore: (data: Profile) => replace(data, 'restored'),
    startFresh: () => replace(emptyProfile(), 'reset'),
    reopenProfile: () => onReplace('reopened'),
  }
}
