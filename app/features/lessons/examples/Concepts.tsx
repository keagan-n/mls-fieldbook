import { useState } from 'react'
import { Slider } from '../../../components/Slider'
import { Again } from '../../../components/Icons'
import { remaining, saturation } from '../../../core/models'

function Curve({
  ticks,
  marker,
  value,
  reference,
  name,
  axis,
}: {
  ticks: number[]
  marker: number
  value: (x: number) => number
  reference?: (x: number) => number
  name: string
  axis: string
}) {
  const max = ticks[ticks.length - 1]
  const x = (n: number) => 56 + (522 * n) / max
  const y = (n: number) => 186 - 1.64 * n
  const curve = (f: (n: number) => number) =>
    Array.from({ length: 151 }, (_, i) => {
      const v = (max * i) / 150
      return x(v).toFixed(2) + ',' + y(f(v)).toFixed(2)
    }).join(' ')
  const point = value(marker)
  const alignLeft = marker > 0.8 * max || (reference && marker > 0.15 * max && point <= 86)
  return (
    <svg className="model-curve" role="img" viewBox="0 0 602 245" aria-label={name}>
      {[0, 25, 50, 75, 100].map((n) => (
        <g key={n}>
          <line x1={x(0)} x2={x(max)} y1={y(n)} y2={y(n)} stroke="#e9e6f4" strokeWidth="1.5" />
          <text x={x(0) - 10} y={y(n) + 5} textAnchor="end">
            {n}%
          </text>
        </g>
      ))}
      {ticks.map((n) => (
        <text key={n} x={x(n)} y={y(0) + 23} textAnchor="middle">
          {n}
        </text>
      ))}
      <text x={x(max / 2)} y="236" textAnchor="middle">
        {axis}
      </text>
      {reference && (
        <polyline
          points={curve(reference)}
          fill="none"
          stroke="#817d99"
          strokeWidth="2.5"
          strokeDasharray="7 5"
        />
      )}
      <polyline
        points={curve(value)}
        fill="none"
        stroke="#6640cf"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d={'M' + x(0) + ' ' + y(point) + 'H' + x(marker) + 'V' + y(0)}
        stroke="#087b69"
        strokeWidth="1.8"
        strokeDasharray="4 4"
        fill="none"
      />
      <circle cx={x(marker)} cy={y(point)} r="7" fill="#087b69" stroke="white" strokeWidth="2.5" />
      <text
        x={x(marker) + (alignLeft ? -13 : 13)}
        y={y(point) + (point > 86 ? 23 : -12)}
        textAnchor={alignLeft ? 'end' : 'start'}
        stroke="white"
        strokeWidth="5"
        strokeLinejoin="round"
        paintOrder="stroke"
        fill="#075d51"
        fontWeight="700"
      >
        {Math.round(point)}%
      </text>
    </svg>
  )
}

export function Affinity() {
  const [midpoint, setMidpoint] = useState(32)
  const [pressure, setPressure] = useState(32)
  const point = Math.round(saturation(pressure, midpoint))
  const reference = Math.round(saturation(pressure, 26))
  const shift =
    midpoint > 26
      ? 'Right shift · lower affinity'
      : midpoint < 26
        ? 'Left shift · higher affinity'
        : 'Reference curve'
  return (
    <figure className="control lab-example concept-plot">
      <figcaption>At the same oxygen pressure, what changes?</figcaption>
      <p>
        Predict how raising P₅₀ will affect saturation. The dashed curve keeps P₅₀ at 26 mm Hg. The solid
        curve follows your selection.
      </p>
      <Curve
        ticks={[0, 20, 40, 60, 80, 100]}
        marker={pressure}
        value={(p) => saturation(p, midpoint)}
        reference={(p) => saturation(p, 26)}
        axis="Oxygen pressure (mm Hg)"
        name={
          'Oxygen saturation model. ' +
          point +
          '% at ' +
          pressure +
          ' mm Hg compared with ' +
          reference +
          '% on the reference curve.'
        }
      />
      <Slider name="P₅₀" min={18} max={38} value={midpoint} change={setMidpoint} unit="mm Hg" />
      <Slider name="Oxygen PO₂" min={10} max={95} value={pressure} change={setPressure} unit="mm Hg" />
      <div className="takeaway" aria-live="polite">
        <strong>{shift}</strong>
        <p>
          At {pressure} mm Hg, the model gives {point}% saturation. The reference gives {reference}%. Set
          PO₂ equal to P₅₀ to find the halfway point.
        </p>
      </div>
      <small>
        This simplified Hill curve uses a constant exponent of 2.7. It illustrates the relationship,
        especially in the middle range. Clinical interpretation requires additional measurements.
      </small>
      <button
        className="text"
        onClick={() => {
          setMidpoint(26)
          setPressure(26)
        }}
      >
        <Again size={15} />
        Show the reference midpoint
      </button>
    </figure>
  )
}

export function Exchange() {
  const [volumes, setVolumes] = useState(1)
  const rest = Math.round(remaining(volumes))
  return (
    <figure className="control lab-example concept-plot">
      <figcaption>Does removing twice the volume remove twice the target?</figcaption>
      <p>
        Start with 100 units spread evenly through one compartment. Predict what will remain after one
        volume, then move the slider to two.
      </p>
      <Curve
        ticks={[0, 0.5, 1, 1.5, 2, 2.5, 3]}
        marker={volumes}
        value={remaining}
        axis="Plasma volumes exchanged"
        name={'Model of target remaining after ' + volumes + ' volumes. ' + rest + '% remains.'}
      />
      <Slider
        name="Exchanged"
        value={volumes}
        min={0}
        max={3}
        step={0.1}
        unit={volumes === 1 ? 'volume' : 'volumes'}
        change={setVolumes}
      />
      <div aria-live="polite" className="takeaway">
        <strong>
          {rest}% remains · {100 - rest}% removed
        </strong>
        <p>
          Each additional volume removes the same fraction of what remains. The first volume removes
          about 63 of the original 100 units. The next removes about 23 more.
        </p>
      </div>
      <small>
        Remaining fraction = exp(−volumes). This model assumes instant mixing, constant volume,
        target-free replacement and no production or redistribution. Use it only for the calculation
        exercise.
      </small>
    </figure>
  )
}

const bandCases = [
  {
    acid: ['A'],
    answer: 1,
    explanation:
      'D and G can share the A position on the acid plate. One band may contain several components. These positions alone cannot distinguish D from G.',
  },
  {
    acid: ['A', 'S'],
    answer: 0,
    explanation:
      'A distinct S position on the second plate supports S among these candidates. A compatible pattern still needs confirmation before assigning a genotype.',
  },
]
function BandPlate({ label, bands }: { label: string; bands: string[] }) {
  return (
    <div
      className="band-plate"
      role="img"
      aria-label={label + '. Positions detected at ' + bands.join(' and ') + '.'}
    >
      <strong>{label}</strong>
      <div className="band-zones" aria-hidden="true">
        {['A', 'S', 'C'].map((name) => (
          <div key={name}>
            <span>{name}</span>
            <i className={bands.includes(name) ? 'detected' : ''} />
          </div>
        ))}
      </div>
    </div>
  )
}

export function BandPatterns() {
  const [index, change] = useState(0)
  const [pick, choose] = useState<number>()
  const example = bandCases[index]
  return (
    <figure className="control lab-example band-example">
      <figcaption>Compare two separation patterns</figcaption>
      <p>
        The alkaline S region could contain S, D or G. Use the second result to narrow that list. Dark
        bars mark detected positions.
      </p>
      <div className="plates">
        <BandPlate label="Alkaline" bands={['A', 'S']} />
        <BandPlate label="Acid" bands={example.acid} />
      </div>
      <small>
        These are labeled reference regions, arranged for comparison. Spacing and band intensity carry no
        information.
      </small>
      <p>Which possibility best fits both patterns?</p>
      <div className="chips" role="group" aria-label="Possible components">
        {['S', 'D or G', 'C'].map((name, i) => (
          <button key={name} aria-pressed={pick === i} onClick={() => choose(i)}>
            {name}
          </button>
        ))}
      </div>
      {pick !== undefined && (
        <>
          <div className="takeaway" aria-live="polite">
            <strong>{pick === example.answer ? 'Correct' : 'Check the acid result'}</strong>
            <p>{example.explanation}</p>
          </div>
          <button
            className="text"
            onClick={() => {
              choose(undefined)
              change(1 - index)
            }}
          >
            <Again size={15} />
            Try the other pattern
          </button>
        </>
      )}
    </figure>
  )
}
