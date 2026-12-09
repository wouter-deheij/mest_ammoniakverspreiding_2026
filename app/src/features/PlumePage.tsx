import { useMemo, useState } from 'react'
import { Field } from '../components/Field'
import { Plot } from '../components/Plot'
import { AxisScaleSelect, axisTypes, type AxisScale } from '../components/AxisScale'
import { heatmapLegacy, lineDataLegacy, type PlumeModelType, type PlumeParams, type Stability } from '../core/legacy/plume'
import { kg_per_year_to_g_per_s } from '../core/units'
import { Metric } from './KelderPage'

const MODELS: Record<PlumeModelType, string> = {
  classic: 'Klassiek (zonder reflectie)',
  reflected: 'Met grondreflectie',
  deposition: 'Met reflectie en depositie',
}

export function PlumePage() {
  const [model, setModel] = useState<PlumeModelType>('reflected')
  const [stab, setStab] = useState<Stability>('D')
  const [nCows, setNCows] = useState(120)
  const [efKgYr, setEfKgYr] = useState(12)
  const [u, setU] = useState(5)
  const [H, setH] = useState(2)
  const [zMap, setZMap] = useState(1)
  const [scale, setScale] = useState<AxisScale>('logy')
  const ax = axisTypes(scale)
  const [ra, setRa] = useState(116)

  const p: PlumeParams = useMemo(() => ({
    n_cows: nCows, emission_per_cow: kg_per_year_to_g_per_s(efKgYr), wind_speed: u, source_height: H,
    stability_class: stab, y_position: 0, z_position: zMap, r_a: ra, r_b: 0, r_c: 0,
  }), [nCows, efKgYr, u, H, stab, zMap, ra])

  const line = useMemo(() => lineDataLegacy(model, p, [50, 2000], [0, 1, 3], 300), [model, p])
  const map = useMemo(() => heatmapLegacy(model, p, 'xy', [10, 1000], [0, 200], [-200, 200], 150), [model, p])
  const c100 = line.byHeight[1][line.x.findIndex((x) => x >= 100)]

  return (
    <div className="page">
      <aside className="inputs">
        <label className="field"><span>Model</span>
          <select value={model} onChange={(e) => setModel(e.target.value as PlumeModelType)}>
            {Object.entries(MODELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="field"><span>Stabiliteitsklasse (Pasquill)</span>
          <select value={stab} onChange={(e) => setStab(e.target.value as Stability)}>
            {['A', 'B', 'C', 'D', 'E', 'F'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <Field label="Aantal koeien" value={nCows} onChange={setNCows} step={1} />
        <Field label="Emissie per koe" unit="kg NH₃/jaar" value={efKgYr} onChange={setEfKgYr} step={0.5} />
        <Field label="Windsnelheid" unit="m/s" value={u} onChange={setU} step={0.5} min={0.1} />
        <Field label="Bronhoogte" unit="m" value={H} onChange={setH} step={0.5} />
        <Field label="Hoogte kaart" unit="m" value={zMap} onChange={setZMap} step={0.5} />
        {model === 'deposition' && <Field label="R_a" unit="s/m" value={ra} onChange={setRa} step={1} />}
        <AxisScaleSelect value={scale} onChange={setScale} />
      </aside>
      <section className="results">
        <div className="metrics">
          <Metric label="Bronsterkte" value={(nCows * kg_per_year_to_g_per_s(efKgYr)).toFixed(4)} unit="g/s" />
          <Metric label="Concentratie op 100 m (z = 1 m)" value={c100?.toFixed(1) ?? '–'} unit="µg/m³" />
        </div>
        {model === 'deposition' && (
          <p className="note">Let op: de depositieterm exp(−v_d·x/u) is dimensioneel onjuist (evaluatie §3.7); in model 2026 vervangen door depositie die NH₃ aan de pluim onttrekt (massabehoud).</p>
        )}
        <Plot
          data={[0, 1, 3].map((z) => ({ x: line.x, y: line.byHeight[z], name: `z = ${z} m`, mode: 'lines' as const }))}
          layout={{ title: { text: 'Concentratie langs de pluimas' }, xaxis: { title: { text: 'afstand benedenwinds [m]' }, type: ax.x }, yaxis: { title: { text: 'µg NH₃/m³' }, type: ax.y } }}
        />
        <Plot
          data={[{ type: 'heatmap', x: map.x, y: map.v, z: map.c, colorscale: 'YlOrRd', zmax: 50, colorbar: { title: { text: 'µg/m³' } } }]}
          layout={{ title: { text: `Bovenaanzicht op ${zMap} m hoogte (wind langs x-as)` }, xaxis: { title: { text: 'x [m]' } }, yaxis: { title: { text: 'y [m]' }, scaleanchor: 'x' } }}
          style={{ height: 420 }}
        />
      </section>
    </div>
  )
}
