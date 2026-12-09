import type { ParamDist } from '../core/montecarlo'
import { Field } from './Field'

export interface McParamUi {
  key: string
  label: string
  unit?: string
  step?: number
}

interface Props {
  enabled: boolean
  setEnabled: (v: boolean) => void
  n: number
  setN: (v: number) => void
  params: McParamUi[]
  dists: Record<string, ParamDist>
  setDist: (key: string, d: ParamDist) => void
}

/** Monte Carlo-instellingen: aan/uit, aantal simulaties, gemiddelde ± σ per parameter. */
export function McControls({ enabled, setEnabled, n, setN, params, dists, setDist }: Props) {
  return (
    <>
      <label className="field check">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        <span>Monte Carlo-onzekerheidsanalyse</span>
      </label>
      {enabled && (
        <>
          <Field label="Aantal simulaties" value={n} onChange={(v) => setN(Math.min(Math.max(Math.round(v || 10), 10), 5000))} step={50} />
          {params.map((p) => (
            <div className="row2" key={p.key}>
              <Field label={`${p.label} gem.`} unit={p.unit} value={dists[p.key].mean} step={p.step}
                onChange={(v) => setDist(p.key, { ...dists[p.key], mean: v })} />
              <Field label="± σ" value={dists[p.key].std} step={p.step}
                onChange={(v) => setDist(p.key, { ...dists[p.key], std: Math.max(v, 0) })} />
            </div>
          ))}
        </>
      )}
    </>
  )
}

/** Plotly-traces voor ±2σ en ±1σ banden + mediaan. */
export function bandTraces(x: number[], b: { p2_5: number[]; p16: number[]; p50: number[]; p84: number[]; p97_5: number[] }, name: string, color: string) {
  const rgba = (a: number) => color.replace('rgb(', 'rgba(').replace(')', `,${a})`)
  return [
    { x, y: b.p97_5, mode: 'lines' as const, line: { width: 0 }, showlegend: false, hoverinfo: 'skip' as const },
    { x, y: b.p2_5, mode: 'lines' as const, line: { width: 0 }, fill: 'tonexty' as const, fillcolor: rgba(0.15), name: `${name} 95 %` },
    { x, y: b.p84, mode: 'lines' as const, line: { width: 0 }, showlegend: false, hoverinfo: 'skip' as const },
    { x, y: b.p16, mode: 'lines' as const, line: { width: 0 }, fill: 'tonexty' as const, fillcolor: rgba(0.3), name: `${name} 68 %` },
    { x, y: b.p50, mode: 'lines' as const, line: { color, width: 2 }, name: `${name} mediaan` },
  ]
}
