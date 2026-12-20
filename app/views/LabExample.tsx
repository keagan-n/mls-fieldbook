import { useState } from 'react'
import { DataTable } from '../components/Common'
import { Again } from '../components/Icons'

function Slider({
  name,
  value,
  min,
  max,
  step = 1,
  unit,
  change,
}: {
  name: string
  value: number
  min: number
  max: number
  step?: number
  unit: string
  change: (n: number) => void
}) {
  return (
    <div className="measure">
      <label htmlFor={name}>{name}</label>
      <input
        type="range"
        id={name}
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={value + ' ' + unit}
        onChange={(e) => change(Number(e.target.value))}
      />
      <output>
        {value} {unit}
      </output>
    </div>
  )
}

function Compensation() {
  const [bicarbonate, setBicarbonate] = useState(14)
  const [pressure, setPressure] = useState(29)
  const expected = 1.5 * bicarbonate + 8
  const low = expected - 2,
    high = expected + 2
  return (
    <figure className="control lab-example">
      <figcaption>Predict respiratory compensation</figcaption>
      <p>
        Assume a primary metabolic acidosis. Move the bicarbonate value, then try matching the expected
        arterial CO₂ pressure.
      </p>
      <Slider
        name="Bicarbonate"
        min={8}
        max={20}
        value={bicarbonate}
        change={setBicarbonate}
        unit="mmol/L"
      />
      <Slider name="PaCO₂" min={10} max={50} value={pressure} change={setPressure} unit="mm Hg" />
      <div className="pressure-band" aria-hidden="true">
        <div className="scale-line">
          <i style={{ left: (low - 10) * 2.5 + '%', width: '10%' }} />
          <b style={{ left: (pressure - 10) * 2.5 + '%' }} />
        </div>
        <div className="row spread">
          {[10, 20, 30, 40, 50].map((n) => (
            <small key={n}>{n}</small>
          ))}
        </div>
      </div>
      <div className="takeaway" aria-live="polite">
        <strong>
          Expected PaCO₂ · {low}–{high} mm Hg
        </strong>
        <p>
          {pressure < low
            ? 'Below the band. Consider an additional respiratory alkalosis in this example.'
            : pressure > high
              ? 'Above the band. Consider an additional respiratory acidosis in this example.'
              : 'Inside the band. The respiratory response fits the expected compensation.'}
        </p>
      </div>
      <small>
        Winter’s formula estimates 1.5 × {bicarbonate} + 8 = {expected} mm Hg, with a margin of ±2 mm Hg.
      </small>
    </figure>
  )
}

function RedCellMath() {
  const [rbc, count] = useState(4.5)
  const [hb, hemoglobin] = useState(13.5)
  const [hct, hematocrit] = useState(40.5)
  const indices = [
    ['MCV', (10 * hct) / rbc, 'fL', '10 × Hct / RBC'],
    ['MCH', (10 * hb) / rbc, 'pg', '10 × Hb / RBC'],
    ['MCHC', (100 * hb) / hct, 'g/dL', '100 × Hb / Hct'],
  ] as const
  return (
    <figure className="control lab-example">
      <figcaption>What changes when the red cell count changes?</figcaption>
      <p>
        Keep hemoglobin and hematocrit fixed. Predict which two indices will fall as the cell count
        rises, then try it.
      </p>
      <Slider name="RBC count" min={3} max={6} step={0.1} value={rbc} change={count} unit="× 10¹²/L" />
      <Slider name="Hemoglobin" min={9} max={17} step={0.1} value={hb} change={hemoglobin} unit="g/dL" />
      <Slider name="Hematocrit" min={28} max={54} step={0.5} value={hct} change={hematocrit} unit="%" />
      <div className="indices" aria-live="polite">
        {indices.map(([key, n, units, rule]) => (
          <div key={key}>
            <small>{key}</small>
            <strong>
              {n.toFixed(1)} {units}
            </strong>
            <small>{rule}</small>
          </div>
        ))}
      </div>
      <p>
        Both MCV and MCH divide by the cell count. MCHC compares hemoglobin with hematocrit and stays
        fixed when only the count changes.
      </p>
      <small>
        These are independent inputs for exploring the equations. Some combinations are physiologically
        implausible.
      </small>
      <button
        className="text"
        onClick={() => {
          count(4.5)
          hemoglobin(13.5)
          hematocrit(40.5)
        }}
      >
        <Again size={15} />
        Reset example
      </button>
    </figure>
  )
}

const antibodies = ['Anti-E', 'Anti-K', 'Both', 'Insufficient evidence']
function AntibodyPanel() {
  const [added, add] = useState(false)
  const [answer, choose] = useState<number>()
  const [example, set] = useState(0)
  const [a, b] = [
    ['2+', '0'],
    ['0', '2+'],
    ['2+', '2+'],
  ][example]
  const correct = added ? example : 3
  return (
    <figure className="control lab-example">
      <figcaption>Which pattern fits?</figcaption>
      <p>
        Assume only anti-E and anti-K are possible and each reacts whenever its antigen is present. What
        can this simplified panel tell you?
      </p>
      <DataTable
        label="Example antibody panel"
        rows={[
          ['Cell', 'E', 'K', 'Reaction'],
          ['1', '+', '+', '2+'],
          ['2', '−', '−', '0'],
          ['3', '+', '+', '2+'],
          ...(added
            ? [
                ['4', '+', '−', a],
                ['5', '−', '+', b],
              ]
            : []),
        ]}
      />
      <div className="chips">
        {antibodies.map((v, i) => (
          <button key={v} aria-pressed={i === answer} onClick={() => choose(i)}>
            {v}
          </button>
        ))}
      </div>
      {answer !== undefined && (
        <div className="takeaway" role="status">
          <strong>{answer === correct ? 'Correct' : 'Look at the antigen columns'}</strong>
          <p>
            {!added
              ? 'E and K move together across all three cells. These reactions fit either antibody or both.'
              : example === 2
                ? 'Cells 4 and 5 both react. Each has only one of the two antigens. In this model both antibodies are needed.'
                : example === 0
                  ? 'Cell 4 has E without K and reacts. Cell 5 has K without E and does not react. That fits anti-E alone in this model.'
                  : 'Cell 5 has K without E and reacts. Cell 4 has E without K and does not react. That fits anti-K alone in this model.'}
          </p>
        </div>
      )}
      {!added ? (
        <button
          className="secondary"
          onClick={() => {
            add(true)
            choose(undefined)
          }}
        >
          Reveal two more cells
        </button>
      ) : (
        <button
          className="text"
          onClick={() => {
            set((example + 1) % 3)
            choose(undefined)
            add(false)
          }}
        >
          <Again size={16} />
          Try another pattern
        </button>
      )}
      <small>
        Logic exercise only. Actual identification needs additional supporting evidence and exclusion of
        other specificities.
      </small>
    </figure>
  )
}

export function LabExample({ topic }: { topic: string }) {
  if (topic === 'chem-acid') return <Compensation />
  if (topic === 'heme-indices') return <RedCellMath />
  if (topic === 'blood-panels') return <AntibodyPanel />
  return null
}
