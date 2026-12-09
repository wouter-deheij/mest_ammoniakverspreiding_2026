import type { PuddleConfig } from '../core/models/vloer'
import { puddleLifetime_h } from '../core/models/vloer'
import { Field } from './Field'

interface Props {
  value: PuddleConfig
  onChange: (p: PuddleConfig) => void
  /** In de keten volgt het ureumgehalte uit de excretie */
  ureaFromExcretion?: number
}

/** Invoer voor het urineplasmodel (Monteny 2000; Snoek 2016). */
export function PuddlePanel({ value: p, onChange, ureaFromExcretion }: Props) {
  const set = (k: keyof PuddleConfig) => (v: number) => onChange({ ...p, [k]: Number.isFinite(v) ? v : 0 })
  return (
    <>
      <div className="row2">
        <Field label="Vloer per dier" unit="m²" value={p.floorArea_m2_per_animal} onChange={set('floorArea_m2_per_animal')} step={0.25} />
        <Field label="Urineringen" unit="per dier/dag" value={p.urinations_per_animal_day} onChange={set('urinations_per_animal_day')} step={1} />
      </div>
      <div className="row2">
        <Field label="Oppervlak plas" unit="m²" value={p.puddleArea_m2} onChange={set('puddleArea_m2')} step={0.1} />
        <Field label="Laagdikte" unit="mm" value={p.puddleDepth_mm} onChange={set('puddleDepth_mm')} step={0.05} />
      </div>
      {ureaFromExcretion === undefined ? (
        <div className="row2">
          <Field label="Ureum-N urine" unit="g N/L" value={p.ureaN_gN_per_L} onChange={set('ureaN_gN_per_L')} step={0.25} />
          <Field label="Urine" unit="L/dier/dag" value={p.urineVolume_L_per_animal_day} onChange={set('urineVolume_L_per_animal_day')} step={1} />
        </div>
      ) : (
        <>
          <Field label="Urine" unit="L/dier/dag" value={p.urineVolume_L_per_animal_day} onChange={set('urineVolume_L_per_animal_day')} step={1} />
          <p className="small muted">Ureum-N in de urine volgt uit de excretie: {ureaFromExcretion.toFixed(2)} g N/L.</p>
        </>
      )}
      <div className="row2">
        <Field label="Urease S_m (bij T_ref)" unit="g N/L/s" value={p.Sm_gN_per_L_s} onChange={set('Sm_gN_per_L_s')} step={0.0005} />
        <Field label="E_a urease" unit="kJ/mol" value={p.Ea_J_per_mol / 1000} onChange={(v) => set('Ea_J_per_mol')(v * 1000)} step={5} />
      </div>
      <Field label="Mestschuif / spoelen elke" unit="uur, 0 = uit" value={p.scrapeInterval_h} onChange={(v) => set('scrapeInterval_h')(Math.max(v || 0, 0))} step={1} />
      <p className="small muted">Gemiddelde levensduur van een plas: {puddleLifetime_h(p).toFixed(1)} uur.</p>
    </>
  )
}
