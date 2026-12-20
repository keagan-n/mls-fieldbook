import { useRef, useState } from 'react'
import { calculate, clear } from '../core/calculator'
import { Calculator, X } from './Icons'

const keys = [
  'C',
  '±',
  '√',
  '⌫',
  '7',
  '8',
  '9',
  '÷',
  '4',
  '5',
  '6',
  '×',
  '1',
  '2',
  '3',
  '−',
  '0',
  '.',
  '=',
  '+',
]
const controls: Record<string, string> = {
  '/': '÷',
  '*': '×',
  '-': '−',
  Enter: '=',
  Backspace: '⌫',
  Delete: 'C',
}
export function Calc() {
  const [value, set] = useState(clear)
  const pop = useRef<HTMLDivElement>(null)
  const [open, toggle] = useState(false)
  function input(key: string) {
    set((previous) => calculate(previous, key))
  }
  function close() {
    toggle(false)
    pop.current?.querySelector('button')?.focus()
  }
  return (
    <div
      className="calculator"
      ref={pop}
      onKeyDown={(e) => {
        if (!open || e.metaKey || e.altKey || e.ctrlKey) return
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          close()
          return
        }
        if (e.key === 'Enter' && e.target instanceof HTMLButtonElement) return
        const key = controls[e.key] ?? e.key
        if (keys.includes(key)) {
          e.preventDefault()
          input(key)
        }
      }}
    >
      <button className="text" aria-expanded={open} onClick={() => toggle(!open)}>
        <Calculator size={17} /> Calculator
      </button>
      {open && (
        <div
          className="pad"
          onBlur={(e) => {
            if (e.relatedTarget && !pop.current?.contains(e.relatedTarget as Node)) toggle(false)
          }}
        >
          <div className="row spread">
            <small>Calculator</small>
            <button aria-label="Close calculator" onClick={close}>
              <X size={16} />
            </button>
          </div>
          <output
            aria-label="Calculator result"
            tabIndex={0}
            ref={(el) => {
              if (el && !pop.current?.querySelector('.pad')?.contains(document.activeElement))
                el.focus({ preventScroll: true })
            }}
          >
            <small>{value.op ? value.left + ' ' + value.op : ' '}</small>
            {value.display}
          </output>
          <div className="digits">
            {keys.map((k) => (
              <button
                type="button"
                key={k}
                onClick={() => {
                  input(k)
                  pop.current?.querySelector('output')?.focus({ preventScroll: true })
                }}
              >
                {k}
              </button>
            ))}
          </div>
          <small>Calculates left to right.</small>
        </div>
      )}
    </div>
  )
}
