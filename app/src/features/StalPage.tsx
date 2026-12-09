import { useMemo, useState } from 'react'
import { Field } from '../components/Field'
import { Plot } from '../components/Plot'
import { henryNH3_cc } from '../core/chemistry'
import {
  STAL_DEFAULTS_LEGACY, dailyEmissionFromTanLegacy, stalParamsFromDefaults, type AnimalLegacy, type StalDefaults,
} from '../core/legacy/stal'
import { MW, nh3_mg_per_m3_to_ppm, tan_gN_per_kg_to_mol_per_m3 } from '../core/units'
import { Metric } from './KelderPage'

const ANIMALS: Record<AnimalLegacy, string> = { rundvee: 'Rundvee (melkkoeien)', varkens: 'Varkens', kalveren: 'Kalveren' }

export function StalPage() {
  const [animal, setAnimal] = useState<AnimalLegacy>('rundvee')
  const [d, setD] = useState<StalDefaults>(STAL_DEFAULTS_LEGACY.rundvee)
  const set = (k: keyof StalDefaults) => (v: number) => setD({ ...d, [k]: v })

  const { r, p } = useMemo(() => {
    const p = stalParamsFromDefaults(animal, d)
    return { p, r: dailyEmissionFromTanLegacy(d.TAN_g_per_kg, d.pH, d.temperatuur_C, p, d.EC_mS_per_cm, animal) }
  }, [animal, d])

  const n = r.C_air_mol_per_m3.length - 1
  const cAir_mg = n >= 0 ? r.C_air_mol_per_m3[n] * MW.NH3 * 1000 : NaN
  const cBl_mol = n >= 0 ? r.C_bl_mol_per_m3[n] : NaN
  const cEq_mol = henryNH3_cc(d.temperatuur_C) * r.alpha * tan_gN_per_kg_to_mol_per_m3(d.TAN_g_per_kg)
  const perAnimalYear = (r.emission_g_NH3_per_day * 365) / 1000 / d.aantal_dieren

  return (
    <div className="page">
      <aside className="inputs">
        <label className="field">
          <span>Diersoort</span>
          <select value={animal} onChange={(e) => { const a = e.target.value as AnimalLegacy; setAnimal(a); setD(STAL_DEFAULTS_LEGACY[a]) }}>
            {Object.entries(ANIMALS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <Field label="Aantal dieren" value={d.aantal_dieren} onChange={set('aantal_dieren')} step={1} />
        <Field label="Mestoppervlak" unit="m²/dier" value={d.mestoppervlak_per_dier} onChange={set('mestoppervlak_per_dier')} step={0.01} />
        <Field label="Stalvolume" unit="m³/dier" value={d.stalvolume_per_dier} onChange={set('stalvolume_per_dier')} />
        <Field label="Ventilatie" unit="luchtwisselingen/uur" value={d.ventilatie_lw_per_uur} onChange={set('ventilatie_lw_per_uur')} />
        <Field label="k_L" unit="×10⁻⁵ m/s" value={d.k_L_e5} onChange={set('k_L_e5')} />
        <Field label="k_G" unit="×10⁻⁴ m/s" value={d.k_G_e4} onChange={set('k_G_e4')} />
        <Field label="TAN" unit="g N/kg" value={d.TAN_g_per_kg} onChange={set('TAN_g_per_kg')} />
        <Field label="pH" value={d.pH} onChange={set('pH')} />
        <Field label="Temperatuur" unit="°C" value={d.temperatuur_C} onChange={set('temperatuur_C')} step={1} />
        <Field label="EC" unit="mS/cm" value={d.EC_mS_per_cm} onChange={set('EC_mS_per_cm')} step={1} />
      </aside>

      <section className="results">
        <div className="metrics">
          <Metric label="Emissie" value={r.emission_g_NH3_per_day.toFixed(0)} unit="g NH₃/dag" />
          <Metric label="Per dier" value={perAnimalYear.toFixed(1)} unit="kg NH₃/jaar" />
          <Metric label="NH₃-fractie α" value={(r.alpha * 100).toFixed(2)} unit="%" />
          <Metric label="Stallucht na 24 h" value={nh3_mg_per_m3_to_ppm(cAir_mg, d.temperatuur_C).toFixed(0)} unit="ppm" />
        </div>
        <p className="note">
          Fysische controle: de grenslaag bereikt {cBl_mol.toExponential(2)} mol/m³, terwijl het Henry-evenwicht boven deze mest
          {' '}{cEq_mol.toExponential(2)} mol/m³ is (×{(cBl_mol / cEq_mol).toFixed(0)}). Realistische stallucht is 2–20 ppm.
          Oorzaak: de Henry-term en de lage ventilatie (evaluatie §3.1–3.2). Ventilatie: {(p.Q_vent * 3600 / d.aantal_dieren).toFixed(1)} m³/h per dier.
        </p>
        <Plot
          data={[
            { x: r.t_s.map((t) => t / 3600), y: r.C_bl_mol_per_m3.map((c) => c * MW.NH3 * 1000), name: 'Grenslaag', mode: 'lines' },
            { x: r.t_s.map((t) => t / 3600), y: r.C_air_mol_per_m3.map((c) => c * MW.NH3 * 1000), name: 'Stallucht', mode: 'lines' },
          ]}
          layout={{ title: { text: 'NH₃-concentratie gedurende 24 uur' }, xaxis: { title: { text: 'uur' } }, yaxis: { title: { text: 'mg NH₃/m³' } } }}
        />
      </section>
    </div>
  )
}
