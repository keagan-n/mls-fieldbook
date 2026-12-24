import { useEffect, useLayoutEffect, useId, useRef, type ReactNode } from 'react'
import { areas, type Reference } from '../core/library'
import { icons, X, Bookmark, Search } from './Icons'

export function Brand({ home }: { home?: () => void }) {
  const content = (
    <>
      <span className="mark" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </span>
      MLS Fieldbook
    </>
  )
  return home ? (
    <button className="brand" onClick={home}>
      {content}
    </button>
  ) : (
    <span className="brand row">{content}</span>
  )
}
export function SubjectIcon({ area }: { area: string }) {
  const n = areas.indexOf(area),
    Icon = icons[n]
  return (
    <span className={'symbol s' + n}>
      <Icon size={22} />
    </span>
  )
}
export function DataTable({ rows, label }: { rows: string[][]; label: string }) {
  return (
    <div className="scroll-table" role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead>
          <tr>
            {rows[0].map((cell, i) => (
              <th scope="col" key={i}>
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(1).map((cells, i) => (
            <tr key={i}>
              {cells.map((cell, j) =>
                j ? (
                  <td key={j}>{cell}</td>
                ) : (
                  <th scope="row" key={j}>
                    {cell}
                  </th>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
export function Sources({ links }: { links: Reference[] }) {
  return (
    <div className="links">
      {links.map((title, i) => (
        <span key={i}>{title}</span>
      ))}
    </div>
  )
}
export function Modal({
  title,
  children,
  onClose,
  locked = false,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  locked?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        if (!locked) onClose()
      }}
      onClick={(e) => {
        if (!locked && e.target === ref.current) {
          const r = ref.current.getBoundingClientRect()
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
            onClose()
        }
      }}
    >
      {!locked && (
        <button className="close" aria-label="Close" onClick={onClose}>
          <X size={19} />
        </button>
      )}
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>
  )
}
export function SearchBox({
  query,
  set,
  placeholder,
}: {
  query: string
  set: (s: string) => void
  placeholder: string
}) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])
  return (
    <div className="search">
      <Search size={18} />
      <input
        type="search"
        ref={input}
        aria-label={placeholder}
        value={query}
        placeholder={placeholder}
        onChange={(e) => set(e.target.value)}
      />
      {query ? (
        <button
          type="button"
          className="clear-search"
          aria-label="Clear search"
          onClick={() => {
            set('')
            input.current?.focus()
          }}
        >
          <X size={16} />
        </button>
      ) : (
        <kbd>{navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}</kbd>
      )}
    </div>
  )
}
export function SaveCase({ saved, toggle }: { saved: boolean; toggle: () => void }) {
  return (
    <button aria-pressed={saved} onClick={toggle}>
      <Bookmark size={17} fill={saved ? 'currentColor' : 'none'} />
      {saved ? 'Saved' : 'Save case'}
    </button>
  )
}
