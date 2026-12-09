import { COMPENSATION_DEFAULTS, GAMMA_PRESETS, gammaSOf, isCanopy, stomatalChi_ug_m3, WET_DEFAULTS, WET_INTERCEPT_MOLN, WET_PRESETS, WET_SLOPE_MOLN_PER_UG, wetDeposition_molN_ha_yr, wetPlumeVelocity_m_s, type CompensationSpec, type WetDepositionSpec } from '../core/models/deposition'
import { depBoth, sig } from './deposition'
import { Field } from './Field'

interface Props {
  on: boolean
  setOn: (v: boolean) => void
  value: number
  setValue: (v: number) => void
  /** Compensatiepunt van de vegetatie (optioneel) */
  compensation?: CompensationSpec
  setCompensation?: (c: CompensationSpec) => void
  /** Natte depositie uit de achtergrond (optioneel) */
  wet?: WetDepositionSpec
  setWet?: (w: WetDepositionSpec) => void
}

/** Achtergrondconcentratie: waarde, of hij in grafieken meetelt, en het compensatiepunt. */
export function BackgroundControl({ on, setOn, value, setValue, compensation, setCompensation, wet, setWet }: Props) {
  const comp = compensation ?? COMPENSATION_DEFAULTS
  const setC = (p: Partial<CompensationSpec>) => setCompensation?.({ ...comp, ...p })
  const w = wet ?? { ...WET_DEFAULTS, on: false }
  const setW = (p: Partial<WetDepositionSpec>) => setWet?.({ ...w, ...p })
  return (
    <>
      <Field label="Achtergrondconcentratie" unit="µg NH₃/m³" value={value} onChange={(v) => setValue(Math.max(v || 0, 0))} step={1} />
      <label className="field check">
        <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />
        <span>Achtergrond meenemen in kaarten en concentratie</span>
      </label>
      {setCompensation && (
        <>
          <label className="field"><span>Uitwisseling met de vegetatie</span>
            <select value={isCanopy(comp) ? 'canopy' : 'vast'} onChange={(e) => setC(e.target.value === 'vast'
              ? { mode: 'vast', chi_ug_m3: comp.chi_ug_m3 ?? 5 }
              : { mode: 'canopy', gammaMode: comp.gammaMode ?? 'wk2010', Rs_s_m: comp.Rs_s_m ?? COMPENSATION_DEFAULTS.Rs_s_m })}>
              <option value="canopy">Canopymodel: huidmondjes en extern blad (standaard)</option>
              <option value="vast">Effectief compensatiepunt (oude rekenwijze, empirisch)</option>
            </select>
          </label>
          {isCanopy(comp) && (
            <Field label="R_s huidmondjes overdag (klasse A–C)" unit="s/m" value={comp.Rs_s_m ?? COMPENSATION_DEFAULTS.Rs_s_m!} onChange={(v) => setC({ Rs_s_m: Math.max(v || 0, 1) })} step={10} />
          )}
          <label className="field check">
            <input type="checkbox" checked={comp.on} onChange={(e) => setC({ on: e.target.checked })} />
            <span>Compensatiepunt {isCanopy(comp) ? 'van de huidmondjes' : 'vegetatie'}</span>
          </label>
          {comp.on && (isCanopy(comp) ? (
            <>
              <label className="field"><span>Γ_s (apoplast)</span>
                <select value={comp.gammaMode ?? 'vast'} onChange={(e) => setC({ gammaMode: e.target.value as 'wk2010' | 'vast' })}>
                  <option value="wk2010">Uit de achtergrondconcentratie (DEPAC)</option>
                  <option value="vast">Vaste waarde (Massad et al. 2010)</option>
                </select>
              </label>
              {(comp.gammaMode ?? 'vast') === 'vast' && (
                <label className="field"><span>Vegetatie</span>
                  <select value={GAMMA_PRESETS.find((g) => g.gammaS === comp.gammaS)?.gammaS ?? ''} onChange={(e) => e.target.value && setC({ gammaS: Number(e.target.value) })}>
                    <option value="">eigen waarde</option>
                    {GAMMA_PRESETS.map((g) => <option key={g.gammaS} value={g.gammaS}>{g.label}</option>)}
                  </select>
                </label>
              )}
              <div className="row2">
                {(comp.gammaMode ?? 'vast') === 'vast' && <Field label="Γ_s" value={comp.gammaS} onChange={(v) => setC({ gammaS: Math.max(v || 0, 0) })} step={50} />}
                <Field label="T blad overdag" unit="°C" value={comp.T_C} onChange={(v) => setC({ T_C: v })} step={1} />
              </div>
              <p className="small muted">
                Γ_s = {sig(gammaSOf(comp, value), 3)}, χ_s = {sig(stomatalChi_ug_m3(comp, value))} µg/m³ bij {sig(value)} µg/m³. Canopymodel (Sutton 1998; Nemitz 2001; DEPAC):
                de huidmondjes (R_s, compensatiepunt χ_s) staan parallel aan het externe blad en de bodem (R_c-invoer, geen compensatiepunt).
                Dat geeft F = v_d·(C − χ_eff) met R_c = R_s ‖ R_ns en χ_eff = (R_c/R_s)·χ_s; overdag (A–C) zijn de huidmondjes open, in D half,
                's nachts (E–F) dicht. De bijdrage van de stal blijft v_d·C_stal. Standaard: Γ_s = 362·C·4,7·e^(−0,071·T) (Wichink Kruit 2010),
                T blad 20 °C en R_s 100 s/m in de zonnige uren; afgestemd op droog 10–12 kg N/ha/jaar bij 9 µg/m³ met v_d ≈ 1 cm/s.
              </p>
            </>
          ) : (
            <>
              <Field label="χ_c" unit="µg NH₃/m³" value={comp.chi_ug_m3 ?? 5} onChange={(v) => setC({ chi_ug_m3: Math.max(v || 0, 0) })} step={0.5} />
              <p className="small muted">Oude rekenwijze: één effectief χ_c op de totale R_c, zonder huidmondjespad: v_d·(C_achtergrond − χ_c). Empirisch afgesteld; fysisch niet consistent omdat een gemeten v_d de uitwisseling met de vegetatie al bevat.</p>
            </>
          ))}
          {!comp.on && isCanopy(comp) && <p className="small muted">Zonder compensatiepunt (χ_s = 0) blijven de huidmondjes meetellen in v_d; de droge achtergronddepositie is dan een bovengrens.</p>}
        </>
      )}
      {setWet && (
        <>
          <label className="field check">
            <input type="checkbox" checked={w.on} onChange={(e) => setW({ on: e.target.checked })} />
            <span>Natte depositie (neerslag) uit de achtergrond</span>
          </label>
          {w.on && (
            <>
              <label className="field"><span>Natte depositie</span>
                <select value={w.mode ?? 'vast'} onChange={(e) => setW({ ...WET_DEFAULTS, ...w, mode: e.target.value as 'vast' | 'concentratie' })}>
                  <option value="concentratie">Uit de NH₃-concentratie (gemeten relatie)</option>
                  <option value="vast">Vaste waarde</option>
                </select>
              </label>
              {w.mode === 'concentratie' ? (
                <>
                  <div className="row2">
                    <Field label="Intercept" unit="mol N/ha/jaar" value={w.intercept_molN_ha_yr ?? WET_INTERCEPT_MOLN} onChange={(v) => setW({ intercept_molN_ha_yr: Math.max(v || 0, 0) })} step={5} />
                    <Field label="Helling" unit="mol N/ha/jaar per µg/m³" value={w.slope_molN_ha_yr_per_ug_m3 ?? WET_SLOPE_MOLN_PER_UG} onChange={(v) => setW({ slope_molN_ha_yr_per_ug_m3: Math.max(v || 0, 0) })} step={0.5} />
                  </div>
                  <label className="field check">
                    <input type="checkbox" checked={!!w.includePlume} onChange={(e) => setW({ includePlume: e.target.checked })} />
                    <span>Ook voor de concentratie van de eigen stal (extrapolatie)</span>
                  </label>
                </>
              ) : (
                <>
                  <Field label="Natte NHₓ-depositie" unit="mol N/ha/jaar" value={w.molN_ha_yr} onChange={(v) => setW({ molN_ha_yr: Math.max(v || 0, 0) })} step={25} />
                  <div className="seg" role="group" aria-label="Natte depositie voorbeelden" style={{ flexShrink: 0, alignSelf: 'flex-start' }}>
                    {WET_PRESETS.map((p) => (
                      <button key={p.molN_ha_yr} type="button" className={w.molN_ha_yr === p.molN_ha_yr ? 'active' : ''} onClick={() => setW({ molN_ha_yr: p.molN_ha_yr })}>{p.label}</button>
                    ))}
                  </div>
                </>
              )}
              <Field label="Verdamping na depositie (hypothese)" unit="%" value={Math.round(100 * w.evaporation)} onChange={(v) => setW({ evaporation: Math.min(Math.max(v || 0, 0), 100) / 100 })} step={5} />
              <p className="small muted">
                Nat bij {sig(value)} µg/m³: {depBoth(wetDeposition_molN_ha_yr(w, value))} /ha/jaar.{' '}
                {w.mode === 'concentratie'
                  ? <>Relatie 245 + 11,1·C mol N/ha/jaar (bandbreedte ≈ −45/+30): gemeten natte depositie tegen gemeten NH₃-concentratie op de stations 131, 444 en 929 (F4I-rapport deel 2, fig. 5.8). {w.includePlume ? `Voor de stal werkt de helling als natte depositiesnelheid ≈ ${sig(100 * wetPlumeVelocity_m_s(w), 2)} cm/s op C_stal; dat is een extrapolatie van een regionale relatie naar de hoge concentraties bij de bron.` : 'Alleen voor de achtergrond; de bijdrage van de stal blijft droog.'}</>
                  : <>OPS-2022: NL-gemiddeld 297 mol (≈ 4,2 kg N), per km² 123–559 mol; meetstations 2022: 226–389 mol (F4I-rapport deel 2, hfst. 5).</>}
                {' '}Verdamping: F4I-hypothese (25–45 % van de neerslag verdampt weer); niet aangetoond, standaard 0 %.
              </p>
            </>
          )}
        </>
      )}
    </>
  )
}

export const BG_NOTE =
  'Met achtergrond: concentratie = bijdrage stal + achtergrond, depositie = bijdrage stal + v_d·(C_achtergrond − χ_eff) + natte depositie ' +
  '(χ_eff uit het canopymodel: huidmondjes overdag open). Zonder compensatiepunt is de droge achtergronddepositie een bovengrens. ' +
  'NOₓ-depositie (droog en nat) valt buiten het model.'
