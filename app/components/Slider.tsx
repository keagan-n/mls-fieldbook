export function Slider({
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
