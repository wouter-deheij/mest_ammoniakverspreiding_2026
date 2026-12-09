interface Props {
  label: string
  unit?: string
  value: number
  onChange: (v: number) => void
  step?: number
  min?: number
  max?: number
}

/** Numeriek invoerveld met label en eenheid. */
export function Field({ label, unit, value, onChange, step = 0.1, min, max }: Props) {
  return (
    <label className="field">
      <span>
        {label} {unit && <em>[{unit}]</em>}
      </span>
      <input
        type="number"
        value={Number.isFinite(value) ? value : ''}
        step={step}
        min={min}
        max={max}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </label>
  )
}
