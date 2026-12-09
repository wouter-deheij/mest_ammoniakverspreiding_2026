import { MW } from '../core/units'
import { Plot } from './Plot'

/** Cumulatieve som van dagwaarden (elke waarde geldt voor één dag) */
export const cumsum = (a: number[]) => {
  let s = 0
  return a.map((v) => (s += v))
}

export interface CumSeries {
  name: string
  /** Cumulatief [kg NH3] */
  y: number[]
  color?: string
  dash?: 'dot' | 'dash'
}

/**
 * Cumulatieve emissie over de periode: kg NH₃ (links) en kg N (rechts), met het eindtotaal en
 * het totaal per dier in de titel.
 */
export function CumulativePlot({ x, series, nAnimals, title = 'Cumulatieve emissie', stack = false }: {
  x: number[]; series: CumSeries[]; nAnimals?: number; title?: string; stack?: boolean
}) {
  const finals = series.map((s) => s.y[s.y.length - 1] ?? 0)
  // gestapeld: som van de reeksen; anders het totaal van de eerste reeks
  const total = stack ? finals.reduce((a, b) => a + b, 0) : (finals[0] ?? 0)
  const top = (stack ? total : Math.max(...series.flatMap((s) => s.y), 0)) * 1.05 || 1
  const days = x.length > 1 ? x[x.length - 1] - x[0] + (stack ? 1 : 0) : 0
  const per = nAnimals ? ` · ${(total / nAnimals).toFixed(2)} kg NH₃/dier` : ''
  return (
    <Plot
      data={[
        ...series.map((s) => ({
          x, y: s.y, name: s.name, mode: 'lines' as const,
          ...(stack ? { stackgroup: 'cum' } : {}),
          line: { color: s.color, dash: s.dash },
        })),
        // onzichtbaar spoor zodat de kg N-as zichtbaar is
        { x: [x[0]], y: [0], yaxis: 'y2', mode: 'markers' as const, marker: { opacity: 0 }, showlegend: false, hoverinfo: 'skip' as const },
      ]}
      layout={{
        title: { text: `${title}<br><span style="font-size:12px">${total.toFixed(total < 100 ? 1 : 0)} kg NH₃ = ${((total * MW.N) / MW.NH3).toFixed(total < 100 ? 1 : 0)} kg N over ${days.toFixed(0)} dagen${per}</span>` },
        xaxis: { title: { text: 'dag' } },
        yaxis: { title: { text: 'kg NH₃ (cumulatief)' }, range: [0, top] },
        yaxis2: { title: { text: 'kg N' }, overlaying: 'y', side: 'right', range: [0, (top * MW.N) / MW.NH3], showgrid: false },
        legend: { orientation: 'h', y: -0.25 },
        margin: { r: 70 },
      }}
      style={{ height: 320 }}
    />
  )
}
