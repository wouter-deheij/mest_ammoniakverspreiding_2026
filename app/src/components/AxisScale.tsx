export type AxisScale = 'lin' | 'logy' | 'loglog'

export const SCALE_LABELS: Record<AxisScale, string> = {
  lin: 'Lineair',
  logy: 'Logaritmisch (y)',
  loglog: 'Dubbel logaritmisch (x en y)',
}

/** Plotly-astypes voor de gekozen schaal */
export const axisTypes = (s: AxisScale) => ({
  x: s === 'loglog' ? ('log' as const) : ('linear' as const),
  y: s === 'lin' ? ('linear' as const) : ('log' as const),
})

/** Keuzelijst voor de asschaal van grafieken */
export function AxisScaleSelect({ value, onChange, label = 'Assen grafieken' }: { value: AxisScale; onChange: (s: AxisScale) => void; label?: string }) {
  return (
    <label className="field"><span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as AxisScale)}>
        {(Object.keys(SCALE_LABELS) as AxisScale[]).map((k) => <option key={k} value={k}>{SCALE_LABELS[k]}</option>)}
      </select>
    </label>
  )
}
