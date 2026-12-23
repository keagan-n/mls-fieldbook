import { useEffect, useEffectEvent } from 'react'

type MenuCommand =
  'Study' | 'Library' | 'Exams' | 'Progress' | 'export' | 'preferences' | 'resume' | 'guide' | 'updates'

export type UpdateIssue = 'check' | 'location' | 'download' | 'backup' | 'install' | 'interrupted'
type ReleaseInfo = { version: string; notes: string[]; size: number }
export type UpdateState = { current: string } & (
  | { phase: 'idle' | 'checking' | 'current' | 'updated' }
  | { phase: 'error'; error: UpdateIssue }
  | ({ phase: 'available' | 'installing' } & ReleaseInfo)
  | ({ phase: 'downloading'; percent: number } & ReleaseInfo)
)

declare global {
  interface Window {
    fieldbookDesktop?: {
      updates?: {
        status: () => Promise<UpdateState>
        check: () => Promise<UpdateState>
        install: (expected: string) => Promise<UpdateState>
        cancel: () => Promise<UpdateState>
        backups: () => Promise<boolean>
        releases: () => Promise<void>
        subscribe: (handler: (state: UpdateState) => void) => () => void
      }
      onCommand: (handler: (command: MenuCommand) => void) => () => void
    }
  }
}

// Only named operations cross the preload bridge. No raw IPC, URLs or paths.
export function useDesktopMenu(handler: (command: MenuCommand) => void) {
  const onCommand = useEffectEvent(handler)
  useEffect(() => window.fieldbookDesktop?.onCommand((command) => onCommand(command)), [])
}
