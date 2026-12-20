import { useEffect, useEffectEvent } from 'react'

type MenuCommand =
  'Study' | 'Library' | 'Exams' | 'Progress' | 'export' | 'preferences' | 'resume' | 'guide'

declare global {
  interface Window {
    fieldbookDesktop?: {
      onCommand: (handler: (command: MenuCommand) => void) => () => void
    }
  }
}

// The production renderer subscribes to menu actions only. It receives no
// Electron handles and cannot invoke privileged commands through this API.
export function useDesktopMenu(handler: (command: MenuCommand) => void) {
  const onCommand = useEffectEvent(handler)
  useEffect(() => window.fieldbookDesktop?.onCommand((command) => onCommand(command)), [])
}
