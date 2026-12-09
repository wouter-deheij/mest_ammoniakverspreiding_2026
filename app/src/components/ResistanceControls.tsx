import { Field } from './Field'
import type { PlumeConfig2026 } from '../core/models/plume'
import { LAND_USE, RC_DEFAULTS, RH_WET_PCT, type LandUse } from '../core/models/resistances'

type Base = Pick<PlumeConfig2026, 'Ra_s_m' | 'Rb_s_m' | 'Rc_s_m' | 'resistances' | 'rcMode' | 'rc'>

/**
 * Depositieweerstanden: Ra en Rb vast of uit wind en stabiliteit (OPS); Rc vast of per landgebruik en
 * luchtvochtigheid (vereenvoudigde DEPAC). `info` toont de gebruikte waarden.
 */
export function ResistanceControls<T extends Base>({ c, setC, info }: { c: T; setC: (c: T) => void; info?: string }) {
  const mode = c.resistances ?? 'vast'
  const rcMode = c.rcMode ?? 'vast'
  const rc = c.rc ?? RC_DEFAULTS
  const set = (k: 'Ra_s_m' | 'Rb_s_m' | 'Rc_s_m') => (v: number) => setC({ ...c, [k]: v })
  const setRc = (p: Partial<typeof rc>) => setC({ ...c, rc: { ...rc, ...p } })
  return (
    <>
      <label className="field"><span>R_a en R_b</span>
        <select value={mode} onChange={(e) => setC({ ...c, resistances: e.target.value as 'vast' | 'stabiliteit' })}>
          <option value="stabiliteit">Uit wind en stabiliteit (OPS)</option>
          <option value="vast">Vast (zelf invullen)</option>
        </select>
      </label>
      {mode === 'vast' && (
        <div className="row2">
          <Field label="R_a" unit="s/m" value={c.Ra_s_m} onChange={set('Ra_s_m')} step={5} />
          <Field label="R_b" unit="s/m" value={c.Rb_s_m} onChange={set('Rb_s_m')} step={5} />
        </div>
      )}
      <label className="field"><span>R_c</span>
        <select value={rcMode} onChange={(e) => setC({ ...c, rcMode: e.target.value as 'vast' | 'depac', rc })}>
          <option value="vast">Vast (zelf invullen)</option>
          <option value="depac">Per landgebruik en luchtvochtigheid (DEPAC)</option>
        </select>
      </label>
      {rcMode === 'vast' ? (
        <Field label="R_c niet-stomataal (extern blad, bodem)" unit="s/m" value={c.Rc_s_m} onChange={set('Rc_s_m')} step={5} />
      ) : (
        <>
          <label className="field"><span>Landgebruik</span>
            <select value={rc.landUse} onChange={(e) => setRc({ landUse: e.target.value as LandUse, sai: undefined })}>
              {(Object.keys(LAND_USE) as LandUse[]).map((k) => <option key={k} value={k}>{LAND_USE[k].label}</option>)}
            </select>
          </label>
          <div className="row2">
            <Field label="Luchtvochtigheid" unit="%" value={rc.RH_pct} onChange={(v) => setRc({ RH_pct: Math.min(Math.max(v, 0), 100) })} step={5} />
            <Field label="Temperatuur" unit="°C" value={rc.T_C ?? 10} onChange={(v) => setRc({ T_C: v })} step={1} />
          </div>
          <div className="seg" role="group" aria-label="Luchtvochtigheid voorbeelden" style={{ flexShrink: 0, alignSelf: 'flex-start' }}>
            {[['Droog', 65], ['Gemiddeld NL', 83], ['Nat', 95]].map(([l, v]) => (
              <button key={l} type="button" className={rc.RH_pct === v ? 'active' : ''} onClick={() => setRc({ RH_pct: v as number })}>{l} ({v} %)</button>
            ))}
          </div>
        </>
      )}
      <p className="small muted" style={{ margin: 0 }}>
        {mode === 'stabiliteit'
          ? 'R_a op 4 m en R_b = 4,7/u* zoals OPS 5.3.1.0 (Sauter et al. 2025): Monin–Obukhovlengte per Pasquill-klasse (Golder 1972), z₀ = 0,1 m; u* en de wind op bronhoogte volgen uit hetzelfde stabiliteitsafhankelijke windprofiel. '
          : 'Vaste R_a en R_b; R_a = 116 s/m hoort alleen bij stabiele nachten (OPS: neutraal 11–27 s/m). '}
        {rcMode === 'depac'
          ? `Niet-stomataal pad volgens DEPAC (RIVM, indicatief): extern bladoppervlak R_w = 2·e^((100−RH)/12)·3,5/SAI (Sutton & Fowler 1993) parallel aan de bodem (R_inc + R_soil; nat vanaf ${RH_WET_PCT} % RH: R_soil 10 s/m); de huidmondjes komen uit het canopymodel (achtergrond). Let op: zonder verzuringsratio en extern compensatiepunt (nieuwere DEPAC) en met één jaargemiddelde RH in de exponent geeft dit voor grasland bij gemiddelde vochtigheid v_d ≈ 2 cm/s, ongeveer twee keer de gemeten ≈ 1 cm/s. `
          : 'Niet-stomataal pad 80 s/m; met de huidmondjes uit het canopymodel (R_s 100 s/m overdag, \'s nachts dicht) geeft dat met R_a/R_b uit de stabiliteit een bruto jaargemiddelde v_d ≈ 0,9 cm/s (KNMI-windrozen 0,83–1,1), binnen de gemeten 0,85–1,2 cm/s boven grasland. Bij de oude rekenwijze (effectief χ_c) is dit de totale R_c. '}
        {info}
      </p>
    </>
  )
}
