import { CLIMATE_OFF, type ClimateSpec, type VentMode } from '../core/models/climate'
import { CALIBRATED } from '../core/models/calibrated'
import { Field } from './Field'

/** Invoer stalklimaat (buiten → stal, ventilatie, keldermest). */
export function ClimatePanel({ value, onChange }: { value?: ClimateSpec; onChange: (c: ClimateSpec) => void }) {
  const c = value ?? { ...CLIMATE_OFF, pitTau_d: CALIBRATED.pitTau_d }
  const set = (p: Partial<ClimateSpec>) => onChange({ ...c, ...p })
  const num = (k: keyof ClimateSpec) => (v: number) => set({ [k]: Number.isFinite(v) ? v : 0 } as Partial<ClimateSpec>)
  return (
    <>
      <label className="field"><span>Stalklimaat</span>
        <select value={c.mode} onChange={(e) => set({ mode: e.target.value as VentMode })}>
          <option value="uit">Uit: T in de reeks = staltemperatuur</option>
          <option value="natuurlijk">Natuurlijke ventilatie (T in de reeks = buiten)</option>
          <option value="mechanisch">Mechanische ventilatie met streeftemperatuur (T = buiten)</option>
        </select>
      </label>
      {c.mode !== 'uit' && (
        <>
          <Field label="Voelbare warmte" unit="W per dier" value={c.sensibleHeat_W} onChange={num('sensibleHeat_W')} step={10} />
          <div className="row3">
            <Field label="Q min" unit="m³/h/dier" value={c.Qmin_m3_h} onChange={num('Qmin_m3_h')} step={10} />
            <Field label="Q max" unit="m³/h/dier" value={c.Qmax_m3_h} onChange={num('Qmax_m3_h')} step={10} />
            {c.mode === 'mechanisch'
              ? <Field label="Streef-T" unit="°C" value={c.T_set_C} onChange={num('T_set_C')} step={1} />
              : <Field label="Q max vanaf" unit="°C buiten" value={c.T_high_C} onChange={num('T_high_C')} step={1} />}
          </div>
          <div className="row3">
            <Field label="τ keldermest" unit="dagen" value={c.pitTau_d} onChange={num('pitTau_d')} step={5} />
            <Field label="Gewicht bodem" unit="0–1" value={c.groundWeight} onChange={(v) => set({ groundWeight: Math.min(Math.max(v || 0, 0), 1) })} step={0.1} />
            <Field label="T bodem" unit="°C" value={c.groundT_C} onChange={num('groundT_C')} step={0.5} />
          </div>
          <p className="small muted">
            Staltemperatuur = buiten + q/(ρ·c_p·Q). {c.mode === 'natuurlijk'
              ? `Q loopt op van Q min (≤ ${c.T_low_C} °C) tot Q max (≥ ${c.T_high_C} °C).`
              : 'Q volgt uit de streeftemperatuur (begrensd); bij kou wordt bijverwarmd.'}
            {' '}De keldermest volgt de stal vertraagd (τ gekalibreerd: {CALIBRATED.pitTau_d} d).
          </p>
        </>
      )}
    </>
  )
}
