import { useLayoutEffect, useRef, type ReactNode } from 'react'
import Loader from 'lucide-react/icons/loader-circle'
import { Checked, X } from './Icons'

export function Busy({ children }: { children: ReactNode }) {
  return (
    <span aria-live="polite" aria-atomic="true" className="busy-label">
      <Loader size={18} aria-hidden />
      {children}
    </span>
  )
}

export function Notice({
  title,
  children,
  onClose,
}: {
  title: string
  children: ReactNode
  onClose: () => void
}) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    ref.current?.focus({ preventScroll: true })
  }, [])
  return (
    <section ref={ref} className="profile-notice row" tabIndex={-1} aria-label={title}>
      <Checked size={21} aria-hidden />
      <div className="grow" role="status">
        <strong>{title}</strong>
        <span>{children}</span>
      </div>
      <button aria-label="Dismiss confirmation" onClick={onClose}>
        <X size={18} />
      </button>
    </section>
  )
}
