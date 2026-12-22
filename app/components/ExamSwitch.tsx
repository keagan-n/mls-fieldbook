import { type Credential } from '../core/library'

export function ExamSwitch({ value, set }: { value: Credential; set: (v: Credential) => void }) {
  return (
    <div className="exam-tabs" role="group" aria-label="Credential">
      {(['ASCP', 'AMT'] as const).map((c) => (
        <button key={c} type="button" aria-pressed={value === c} onClick={() => set(c)}>
          {c} MLS
        </button>
      ))}
    </div>
  )
}
