import { molN_to_kgN } from '../core/units'
import { axisTypes, type AxisScale } from './AxisScale'

/** Getal met 2–3 significante cijfers, zonder overbodige nullen; vanaf 1000 afgerond op hele getallen */
export const sig = (v: number, n = 3) => (!Number.isFinite(v) ? '–' : Math.abs(v) >= 10 ** n ? String(Math.round(v)) : String(+v.toPrecision(n)))

/** "34,6 mol N (0,48 kg N)/ha/jaar" */
export const depBoth = (mol: number) => `${sig(mol)} mol N · ${sig(molN_to_kgN(mol))} kg N`

/**
 * Lijngrafiek voor depositie met twee gekoppelde y-assen: links mol N/ha/jaar, rechts kg N/ha/jaar.
 * De rechteras is een gespiegelde as (zelfde lijnen, andere schaal), ingesteld via expliciete bereiken.
 */
export function depositionPlot(
  x: number[],
  series: { name: string; y: number[]; color?: string; dash?: string }[],
  title: string,
  scale: AxisScale = 'logy',
) {
  const log = scale !== 'lin'
  const all = series.flatMap((s) => s.y).filter((v) => Number.isFinite(v) && (!log || v > 0))
  const lo = Math.min(...all)
  const hi = Math.max(...all)
  const f = molN_to_kgN(1)
  let rMol: [number, number]
  let rKg: [number, number]
  if (log) {
    const pad = 0.05 * Math.max(Math.log10(hi / lo), 0.1)
    rMol = [Math.log10(lo) - pad, Math.log10(hi) + pad]
    rKg = [rMol[0] + Math.log10(f), rMol[1] + Math.log10(f)]
  } else {
    rMol = [0, hi * 1.05]
    rKg = [0, hi * 1.05 * f]
  }
  const type = log ? ('log' as const) : ('linear' as const)
  // over meerdere decaden alleen decaden labelen (anders toont Plotly losse cijfers als 2, 5)
  const dtick = log && rMol[1] - rMol[0] > 1.5 ? 1 : undefined
  return {
    data: [
      ...series.map((s) => ({
        x, y: s.y, name: s.name, mode: 'lines' as const, line: { color: s.color, dash: s.dash },
        customdata: s.y.map(molN_to_kgN),
        hovertemplate: `%{x:.0f} m: %{y:.3g} mol N · %{customdata:.3g} kg N /ha/jaar<extra>${s.name}</extra>`,
      })),
      // onzichtbare trace om de kg-as te activeren
      { x: [x[0]], y: [log ? 10 ** rKg[0] : 0], yaxis: 'y2', mode: 'markers' as const, marker: { opacity: 0 }, showlegend: false, hoverinfo: 'skip' as const },
    ],
    layout: {
      title: { text: title },
      xaxis: { title: { text: 'afstand [m]' }, type: axisTypes(scale).x },
      yaxis: { title: { text: 'mol N/ha/jaar' }, type, range: rMol, autorange: false, dtick },
      yaxis2: { title: { text: 'kg N/ha/jaar' }, type, range: rKg, autorange: false, dtick, overlaying: 'y' as const, side: 'right' as const, showgrid: false },
      margin: { r: 80 },
      legend: { orientation: 'h' as const, y: -0.25 },
    },
  }
}

/**
 * Reeksen voor een depositiegrafiek: bijdrage stal, stal + achtergrond en het achtergrondniveau.
 * Bij achtergrond 0 alleen de bijdrage van de stal.
 */
export function depositionSeries(stal_molN_ha_yr: number[], bg_molN_ha_yr: number, color = '#00d4aa', label = 'Bijdrage stal') {
  if (bg_molN_ha_yr === 0) return [{ name: label, y: stal_molN_ha_yr, color }]
  return [
    { name: label, y: stal_molN_ha_yr, color },
    { name: 'Stal + achtergrond', y: stal_molN_ha_yr.map((v) => v + bg_molN_ha_yr), color: '#4facfe' },
    { name: `Achtergrond (${sig(bg_molN_ha_yr)} mol N)`, y: stal_molN_ha_yr.map(() => bg_molN_ha_yr), color: '#7a8a9e', dash: 'dot' },
  ]
}
