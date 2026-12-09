import type { AreaDeposition, AreaShape } from '../core/models/area'
import { areaOf_ha } from '../core/models/area'
import { MW, molN_to_kgN } from '../core/units'
import { Metric } from '../features/KelderPage'
import { depBoth, sig } from './deposition'
import { Field } from './Field'

/** Invoer voor het gebied: rechthoek of cirkel; kan ook op de kaart getekend worden. */
export function AreaInputs({ value: a, onChange, xLabel = 'Middelpunt x (oost)', yLabel = 'Middelpunt y (noord)' }: {
  value: AreaShape; onChange: (a: AreaShape) => void; xLabel?: string; yLabel?: string
}) {
  const set = (k: keyof AreaShape) => (v: number) => onChange({ ...a, [k]: Number.isFinite(v) ? v : 0 })
  const circle = a.kind === 'circle'
  return (
    <>
      <label className="field"><span>Vorm</span>
        <select value={circle ? 'circle' : 'rect'} onChange={(e) => {
          const k = e.target.value as 'rect' | 'circle'
          onChange(k === 'circle'
            ? { ...a, kind: 'circle', radius_m: a.radius_m ?? Math.max(a.width_m, a.height_m) / 2 }
            : { ...a, kind: 'rect', width_m: a.width_m || 2 * (a.radius_m ?? 200), height_m: a.height_m || 2 * (a.radius_m ?? 200) })
        }}>
          <option value="rect">Vierkant / rechthoek</option>
          <option value="circle">Cirkel</option>
        </select>
      </label>
      <div className="row2">
        <Field label={xLabel} unit="m" value={a.cx_m} onChange={set('cx_m')} step={50} />
        <Field label={yLabel} unit="m" value={a.cy_m} onChange={set('cy_m')} step={50} />
      </div>
      {circle ? (
        <Field label="Straal" unit="m" value={a.radius_m ?? 0} onChange={(v) => set('radius_m')(Math.max(v || 1, 1))} step={50} />
      ) : (
        <div className="row2">
          <Field label="Breedte" unit="m" value={a.width_m} onChange={(v) => set('width_m')(Math.max(v || 1, 1))} step={50} />
          <Field label="Hoogte" unit="m" value={a.height_m} onChange={(v) => set('height_m')(Math.max(v || 1, 1))} step={50} />
        </div>
      )}
      <button className="link" onClick={() => onChange({ ...a, kind: 'circle', cx_m: 0, cy_m: 0, radius_m: a.radius_m ?? 500 })}>
        Cirkel rond de stal
      </button>
      <p className="small muted">
        Oppervlak {sig(areaOf_ha(a))} ha. Tip: teken een vierkant of cirkel op de kaart met de knoppen rechtsboven in de kaart
        (rechthoek/cirkel tekenen); slepen of vergroten kan ook.
      </p>
    </>
  )
}

/** Resultaten voor het gebied: bijdrage stal en (als er achtergrond is) de totale depositie. */
export function AreaMetrics({ stal, total }: { stal: AreaDeposition; total?: AreaDeposition }) {
  const totalTile = (d: AreaDeposition, title: string) => (
    <Metric label={`${title}: totaal in gebied`} value={`${sig(d.total_kgN_yr)} kg N`}
      unit={`per jaar · ${sig(d.total_kgNH3_yr)} kg NH₃ · ${sig(d.total_molN_yr)} mol N`} />
  )
  const meanTile = (d: AreaDeposition, title: string) => (
    <Metric label={`${title}: gemiddeld`} value={depBoth(d.mean_molN_ha_yr)} unit="per ha per jaar" />
  )
  const E = stal.emission_molN_yr
  return (
    <div className="metrics">
      <Metric label="Oppervlak" value={`${sig(stal.area_ha)} ha`} unit={`${sig(stal.area_ha * 10_000)} m²`} />
      {E !== undefined && (
        <Metric label="Emissie stal: totaal per jaar" value={`${sig((molN_to_kgN(E) * MW.NH3) / MW.N)} kg NH₃`}
          unit={`per jaar · ${sig(molN_to_kgN(E))} kg N · ${sig(E)} mol N`} />
      )}
      {totalTile(stal, 'Bijdrage stal')}
      {stal.fractionOfEmission !== undefined && (
        <Metric label="Depositie stal in gebied / emissie stal" value={`${(100 * stal.fractionOfEmission).toFixed(2)} %`}
          unit={`${sig(stal.total_kgN_yr)} kg N van ${sig(molN_to_kgN(E ?? NaN))} kg N per jaar slaat in het gebied neer`} />
      )}
      {meanTile(stal, 'Bijdrage stal')}
      <Metric label="Bijdrage stal: maximum" value={depBoth(stal.max_molN_ha_yr)} unit="per ha per jaar" />
      {total && <>{totalTile(total, 'Stal + achtergrond')}{meanTile(total, 'Stal + achtergrond')}</>}
      {total && E !== undefined && (() => {
        // N-balans van het gebied: wat er (uit stal en achtergrond) neerslaat tegen wat de stal uitstoot
        const net_kgN = total.total_kgN_yr - molN_to_kgN(E)
        return (
          <Metric label="Depositie stal + achtergrond in gebied / emissie stal" value={`${(100 * total.total_molN_yr / E).toFixed(1)} %`}
            unit={`${sig(total.total_kgN_yr)} kg N neer tegen ${sig(molN_to_kgN(E))} kg N uit · netto ${net_kgN >= 0 ? 'opname' : 'verlies'} ${sig(Math.abs(net_kgN))} kg N per jaar`} />
        )
      })()}
    </div>
  )
}

/**
 * Samenvatting van de depositie in het gekozen gebied voor de bovenste rij labels: totaal (stal + achtergrond)
 * en de bijdrage van de stal met het aandeel van de emissie.
 */
export function AreaTopMetrics({ shape, stal, total }: { shape: AreaShape; stal: AreaDeposition; total?: AreaDeposition }) {
  const vorm = `${shape.kind === 'circle' ? 'cirkel' : 'rechthoek'}, ${sig(stal.area_ha)} ha`
  const perHa = (d: AreaDeposition) => sig(molN_to_kgN(d.mean_molN_ha_yr))
  return (
    <>
      {total && (
        <Metric label={`Depositie in gebied (${vorm})`} value={`${sig(total.total_kgN_yr)} kg N/jaar`}
          unit={`stal ${sig(stal.total_kgN_yr)} + achtergrond ${sig(total.total_kgN_yr - stal.total_kgN_yr)} kg N · gemiddeld ${perHa(total)} kg N/ha/jaar`} />
      )}
      <Metric label={total ? 'Waarvan stal' : `Depositie stal in gebied (${vorm})`} value={`${sig(stal.total_kgN_yr)} kg N/jaar`}
        unit={`gemiddeld ${perHa(stal)} kg N/ha/jaar${stal.fractionOfEmission !== undefined ? ` · ${(100 * stal.fractionOfEmission).toFixed(1)} % van de stalemissie` : ''}${total ? '' : ' · achtergrond uit'}`} />
    </>
  )
}

/** Plotly-shape voor het gebied (sleepbaar en vergrootbaar op de kaart) */
export const areaShape = (a: AreaShape) => {
  const circle = a.kind === 'circle'
  const hx = circle ? (a.radius_m ?? 0) : a.width_m / 2
  const hy = circle ? (a.radius_m ?? 0) : a.height_m / 2
  return {
    type: circle ? ('circle' as const) : ('rect' as const), xref: 'x' as const, yref: 'y' as const,
    x0: a.cx_m - hx, x1: a.cx_m + hx, y0: a.cy_m - hy, y1: a.cy_m + hy,
    line: { color: '#4facfe', width: 2, dash: 'dash' as const }, editable: true,
  }
}
/** @deprecated */
export const rectShape = areaShape

const fromBox = (kind: 'rect' | 'circle', x0: number, x1: number, y0: number, y1: number, prev: AreaShape): AreaShape => {
  const cx = Math.round((x0 + x1) / 2)
  const cy = Math.round((y0 + y1) / 2)
  const w = Math.max(Math.round(Math.abs(x1 - x0)), 1)
  const h = Math.max(Math.round(Math.abs(y1 - y0)), 1)
  return kind === 'circle'
    ? { ...prev, kind, cx_m: cx, cy_m: cy, radius_m: Math.max(Math.round((w + h) / 4), 1) }
    : { ...prev, kind, cx_m: cx, cy_m: cy, width_m: w, height_m: h }
}

/**
 * Vertaal een Plotly-relayout-event (tekenen of verslepen van een vorm) naar een nieuw gebied.
 * Getekende vormen worden toegevoegd aan layout.shapes; we nemen de laatste. Verslepen geeft
 * sleutels als 'shapes[0].x0'.
 */
export function areaFromRelayout(ev: Readonly<Record<string, unknown>>, prev: AreaShape): AreaShape | null {
  const shapes = ev['shapes'] as { type?: string; x0: number; x1: number; y0: number; y1: number }[] | undefined
  if (Array.isArray(shapes) && shapes.length > 0) {
    const s = shapes[shapes.length - 1]
    if (s.type !== 'rect' && s.type !== 'circle') return null
    return fromBox(s.type, Number(s.x0), Number(s.x1), Number(s.y0), Number(s.y1), prev)
  }
  const keys = Object.keys(ev).filter((k) => /^shapes\[\d+\]\.[xy][01]$/.test(k))
  if (keys.length === 0) return null
  const idx = keys[0].match(/^shapes\[(\d+)\]/)![1]
  const cur = areaShape(prev)
  const g = (k: 'x0' | 'x1' | 'y0' | 'y1') => (ev[`shapes[${idx}].${k}`] as number | undefined) ?? cur[k]
  return fromBox(prev.kind === 'circle' ? 'circle' : 'rect', g('x0'), g('x1'), g('y0'), g('y1'), prev)
}

/** Plotly-config en -layout om op een kaart vormen te kunnen tekenen */
export const drawConfig = { modeBarButtonsToAdd: ['drawrect', 'drawcircle'] as never[] }
export const drawLayout = {
  uirevision: 'kaart',
  newshape: { line: { color: '#4facfe', width: 2, dash: 'dash' as const } },
}
