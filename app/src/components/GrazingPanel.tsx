import type { GrazingSpec } from '../core/models/grazing'
import { GRAZING_DEFAULTS, GRAZING_FLOOR_EFFECT, PASTURE_EF_TAN } from '../core/models/grazing'
import { Field } from './Field'

/** Invoer voor weiden (deel van de dag buiten in de weideperiode). */
export function GrazingPanel({ value, onChange }: { value?: GrazingSpec; onChange: (g: GrazingSpec) => void }) {
  const g = value ?? GRAZING_DEFAULTS
  const set = (p: Partial<GrazingSpec>) => onChange({ ...g, ...p })
  const days = g.startDay <= g.endDay ? g.endDay - g.startDay + 1 : 365 - g.startDay + 1 + g.endDay
  return (
    <>
      <label className="field check">
        <input type="checkbox" checked={g.on} onChange={(e) => set({ on: e.target.checked })} />
        <span>Weiden</span>
      </label>
      {g.on && (
        <>
          <div className="row3">
            <Field label="Van dag" value={g.startDay} onChange={(v) => set({ startDay: Math.round(v) || 1 })} step={10} />
            <Field label="Tot dag" value={g.endDay} onChange={(v) => set({ endDay: Math.round(v) || 1 })} step={10} />
            <Field label="Uren/dag" value={g.hoursPerDay} onChange={(v) => set({ hoursPerDay: Math.min(Math.max(v || 0, 0), 24) })} step={1} />
          </div>
          <div className="row2">
            <Field label="Effect op vloeremissie stal" unit="0–1" value={g.floorEffect ?? GRAZING_FLOOR_EFFECT}
              onChange={(v) => set({ floorEffect: Math.min(Math.max(v || 0, 0), 1) })} step={0.1} />
            <Field label="Emissie in de wei" unit="% van TAN" value={+(100 * (g.pastureEF_TAN ?? PASTURE_EF_TAN)).toFixed(2)}
              onChange={(v) => set({ pastureEF_TAN: Math.min(Math.max(v || 0, 0), 100) / 100 })} step={0.5} />
          </div>
          <p className="small muted">
            {days} weidedagen × {g.hoursPerDay} h = {Math.round(days * g.hoursPerDay)} uur buiten per jaar (gangbaar 1000–2000 van de 8760 uur;
            's nachts binnen). {(100 * (days / 365) * (g.hoursPerDay / 24)).toFixed(1)} % van de excretie valt in de wei en gaat niet naar de kelder.
            De vloeremissie in de stal daalt nauwelijks (effect 0 = gelijk, 1 = evenredig met de tijd buiten; WLR 1286 wijst op ~0):
            het natte vloeroppervlak blijft vrijwel even groot.
          </p>
        </>
      )}
    </>
  )
}
