import { useMemo, useState } from 'react'
import { Field } from '../components/Field'
import { Plot } from '../components/Plot'
import {
  KELDER_DEFAULTS_LEGACY, constantEnv, kelderParamsFromDefaults, runFedBatchLegacy, type KelderAnimal, type KelderDefaults,
} from '../core/legacy/kelder'
import { linspace } from '../core/numeric'
import { gNH3_to_gN } from '../core/units'

const ANIMALS: Record<KelderAnimal, string> = { melkvee: 'Melkvee', varkens: 'Varkens', kalveren: 'Kalveren' }

export function KelderPage() {
  const [animal, setAnimal] = useState<KelderAnimal>('melkvee')
  const [d, setD] = useState<KelderDefaults>(KELDER_DEFAULTS_LEGACY.melkvee)
  const [days, setDays] = useState(180)
  const set = (k: keyof KelderDefaults) => (v: number) => setD({ ...d, [k]: v })

  const r = useMemo(() => {
    const env = constantEnv(Math.max(1, days), d.ph_default, d.temp_default)
    return runFedBatchLegacy(kelderParamsFromDefaults(animal, d), env, [0, days], linspace(0, days, days + 1), {
      volume: 0.1, tan: 0, urea: 0, organic_n: 0,
    })
  }, [animal, d, days])

  const last = r.time.length - 1
  const nIn_kg = (d.aantal_dieren * d.dagelijkse_productie * (d.tan_input + d.ureum_input + d.organic_n_input) * days) / 1000
  const nKelder_kg = r.success ? (r.total_tan[last] + r.total_urea[last] + r.total_organic_n[last]) / 1000 : NaN
  const emNH3_kg = r.success ? r.cumulative_emissions[last] / 1000 : NaN

  return (
    <div className="page">
      <aside className="inputs">
        <label className="field">
          <span>Diersoort</span>
          <select value={animal} onChange={(e) => { const a = e.target.value as KelderAnimal; setAnimal(a); setD(KELDER_DEFAULTS_LEGACY[a]) }}>
            {Object.entries(ANIMALS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <Field label="Aantal dieren" value={d.aantal_dieren} onChange={set('aantal_dieren')} step={1} />
        <Field label="Mestproductie" unit="kg/dier/dag" value={d.dagelijkse_productie} onChange={set('dagelijkse_productie')} />
        <Field label="TAN in verse mest" unit="g N/kg" value={d.tan_input} onChange={set('tan_input')} step={0.05} />
        <Field label="Ureum in verse mest" unit="g N/kg" value={d.ureum_input} onChange={set('ureum_input')} step={0.05} />
        <Field label="Organische N" unit="g N/kg" value={d.organic_n_input} onChange={set('organic_n_input')} step={0.05} />
        <Field label="pH" value={d.ph_default} onChange={set('ph_default')} />
        <Field label="Temperatuur" unit="°C" value={d.temp_default} onChange={set('temp_default')} step={0.5} />
        <Field label="Emissiefactor" unit="g NH₃/dier/dag" value={d.emission_factor} onChange={set('emission_factor')} step={1} />
        <Field label="Simulatieduur" unit="dagen" value={days} onChange={(v) => setDays(Math.max(1, Math.round(v || 1)))} step={10} />
      </aside>

      <section className="results">
        {!r.success ? <p className="error">Simulatie mislukt: {r.message}</p> : (
          <>
            <div className="metrics">
              <Metric label="Eindvolume" value={(r.volume[last] / 1000).toFixed(0)} unit="m³" />
              <Metric label="TAN eind" value={r.tan_concentration[last].toFixed(2)} unit="g N/kg" />
              <Metric label="Cumulatieve emissie" value={emNH3_kg.toFixed(0)} unit="kg NH₃" />
              <Metric label="N-balans: in − kelder" value={(nIn_kg - nKelder_kg).toFixed(0)} unit="kg N" />
            </div>
            <p className="note">
              N-balanscontrole: het model haalt {(nIn_kg - nKelder_kg).toFixed(0)} kg N uit de kelder, terwijl de emissie
              {' '}{emNH3_kg.toFixed(0)} kg NH₃ = {gNH3_to_gN(emNH3_kg).toFixed(0)} kg N is. Het verschil (×17/14) is de eenheidsfout
              uit de evaluatie (§3.4). De emissie is bovendien constant en hangt niet af van TAN, pH of temperatuur.
            </p>
            <Plot
              data={[
                { x: r.time, y: r.tan_concentration, name: 'TAN', mode: 'lines' },
                { x: r.time, y: r.urea_concentration, name: 'Ureum', mode: 'lines' },
                { x: r.time, y: r.organic_n_concentration, name: 'Organische N', mode: 'lines' },
              ]}
              layout={{ title: { text: 'Concentraties in de kelder' }, xaxis: { title: { text: 'dag' } }, yaxis: { title: { text: 'g N/kg' } } }}
            />
            <Plot
              data={[
                { x: r.time, y: r.total_tan.map((v) => v / 1000), name: 'TAN', mode: 'lines' },
                { x: r.time, y: r.total_organic_n.map((v) => v / 1000), name: 'Organische N', mode: 'lines' },
                { x: r.time, y: r.cumulative_emissions.map((v) => v / 1000), name: 'Cum. emissie (kg NH₃)', mode: 'lines', line: { dash: 'dash' } },
              ]}
              layout={{ title: { text: 'Totale hoeveelheden' }, xaxis: { title: { text: 'dag' } }, yaxis: { title: { text: 'kg' } } }}
            />
          </>
        )}
      </section>
    </div>
  )
}

export function Metric({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="metric">
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
      {unit && <div className="metric-unit">{unit}</div>}
    </div>
  )
}
