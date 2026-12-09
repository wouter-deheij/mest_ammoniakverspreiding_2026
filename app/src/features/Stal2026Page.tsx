import { useCallback, useMemo, useState } from 'react'
import { useAnimalSync, useFarm } from '../state/farm'
import { ScenarioBar } from '../components/ScenarioBar'
import { AnimalPanel, RavCompare, ravTechniquesFor } from '../components/AnimalPanel'
import { applyRavSystem, type RavMode } from '../core/models/ravTechniques'
import { ANIMALS, animalById, animalSeasonalT, applyAnimalToStal, ravFactor, type AnimalProfile } from '../core/models/animals'
import { ClimatePanel } from '../components/ClimatePanel'
import { toast } from '../components/Toast'
import { usePageState } from '../hooks/usePageState'
import { Field } from '../components/Field'
import { bandTraces, McControls } from '../components/McControls'
import { Plot } from '../components/Plot'
import type { PlotParams } from 'react-plotly.js'
import { ExportBar } from '../components/ExportBar'
import { CumulativePlot, cumsum } from '../components/CumulativePlot'
import { buildSeries, defaultSeriesSpec, SeriesPanel, type SeriesSpec } from '../components/SeriesPanel'
import { PuddlePanel } from '../components/PuddlePanel'
import { GrazingPanel } from '../components/GrazingPanel'
import { floorFraction, type GrazingSpec } from '../core/models/grazing'
import { climateOn, dayConfig, seriesClimate, seriesConditions, STAL_DEFAULTS_2026, stalFromSeries, type StalConfig, type SurfaceSpec } from '../core/models/stal'
import { stalMorris, stalSensParams } from '../core/models/stalSensitivity'
import { DIURNAL_DEFAULTS, stalDiurnal, type DiurnalSpec } from '../core/models/diurnal'
import { PUDDLE_DEFAULTS, simulatePuddles } from '../core/models/vloer'
import type { ParamDist } from '../core/montecarlo'
import { useWorkerTask } from '../hooks/useWorkerTask'
import { Metric } from './KelderPage'
import wlrData from '../data/wlr1286_metingen.json'


const MC_PARAMS_VAST = [
  { key: 'floorArea', label: 'Nat vloeroppervlak', unit: 'm²/dier', step: 0.1 },
  { key: 'floorTAN', label: 'TAN vloer', unit: 'g N/kg', step: 0.25 },
  { key: 'floorPH', label: 'pH vloer', step: 0.05 },
  { key: 'floorAir', label: 'Luchtsnelheid vloer', unit: 'm/s', step: 0.05 },
]
// de vijf invoervariabelen met de grootste invloed volgens Snoek (2016, H2) plus luchtsnelheid
const MC_PARAMS_PLAS = [
  { key: 'depth', label: 'Laagdikte plas', unit: 'mm', step: 0.05 },
  { key: 'urea', label: 'Ureum-N urine', unit: 'g N/L', step: 0.25 },
  { key: 'area', label: 'Oppervlak plas', unit: 'm²', step: 0.1 },
  { key: 'floorPH', label: 'pH vloer', step: 0.05 },
  { key: 'floorAir', label: 'Luchtsnelheid vloer', unit: 'm/s', step: 0.05 },
]

const INITIAL_STAL = applyAnimalToStal(STAL_DEFAULTS_2026, animalById('melkkoe')!)

/** Monte Carlo-verdelingen van de urineplasparameters rond de waarden van de configuratie */
function puddleDists(c: StalConfig): Record<string, ParamDist> {
  const p = c.puddle ?? PUDDLE_DEFAULTS
  return {
    depth: { mean: p.puddleDepth_mm, std: 0.3 * p.puddleDepth_mm, lower: 0.2 * p.puddleDepth_mm, upper: 3 * p.puddleDepth_mm },
    urea: { mean: p.ureaN_gN_per_L, std: 0.2 * p.ureaN_gN_per_L, lower: 0.2 * p.ureaN_gN_per_L },
    area: { mean: p.puddleArea_m2, std: 0.25 * p.puddleArea_m2, lower: 0.35 * p.puddleArea_m2, upper: 2.2 * p.puddleArea_m2 },
  }
}

export function Stal2026Page() {
  // gedeeld bedrijf (T2): diersoort, Rav-systeem en aantal dierplaatsen gelijk op alle tabbladen
  const shared = useFarm()
  const sf = shared.farm
  const setShared = shared.setFarm
  const [cLocal, setCLocal] = useState<StalConfig>(INITIAL_STAL)
  const c = useMemo<StalConfig>(() => ({ ...cLocal, n_animals: sf.nAnimals }), [cLocal, sf.nAnimals])
  const setC = useCallback((n: StalConfig) => { setCLocal(n); setShared({ nAnimals: n.n_animals }) }, [setShared])
  const [spec, setSpec] = useState<SeriesSpec>(defaultSeriesSpec({ seasonal: { ...animalSeasonalT(animalById('melkkoe')!), tan_start: 2.5, tan_end: 2.5, pH_mean: 7.6, pH_trend: 0 }, noise: { tan: 0.2, pH: 0.05, T_C: 1.5, rho: 0.7, seed: 42 }, startDay: 244, endDay: 423 }))
  const [mcOn, setMcOn] = useState(false)
  const [mcN, setMcN] = useState(300)
  const [dists, setDists] = useState<Record<string, ParamDist>>({
    floorArea: { mean: 1.5, std: 0.3, lower: 0.1 },
    floorTAN: { mean: 5, std: 1, lower: 0.1 },
    floorPH: { mean: 8.5, std: 0.2, lower: 7, upper: 9.5 },
    floorAir: { mean: 0.3, std: 0.1, lower: 0.02 },
    ...puddleDists(INITIAL_STAL),
  })
  const [detailDay, setDetailDay] = useState(200)
  const [diurnal, setDiurnal] = useState<DiurnalSpec>(DIURNAL_DEFAULTS)
  const [sensOn, setSensOn] = useState(false)
  const [sensR, setSensR] = useState(20)
  const [grazing, setGrazing] = useState<GrazingSpec | undefined>(undefined)
  const [appliedAnimal, setAppliedAnimal] = useState('melkkoe')
  const animalId = sf.animalId
  const setAnimalId = (id: string) => { setShared({ animalId: id }); setAppliedAnimal(id) }
  const ravCode = sf.ravCode
  const setRavCode = (code: string) => setShared({ ravCode: code })
  const ravMode = sf.ravMode
  const setRavMode = (m: RavMode) => setShared({ ravMode: m })
  const ravRef = ravFactor(ravCode) ?? 13
  const chooseAnimal = (a: AnimalProfile) => {
    setShared({ animalId: a.id, ravCode: a.ravTraditional, nAnimals: a.n })
    toast(`Profiel: ${a.label} (${a.n} dierplaatsen)`, 'success')
  }
  // profiel toepassen als de diersoort hier of op een ander tabblad verandert
  useAnimalSync(sf.animalId, appliedAnimal, setAppliedAnimal, (a) => {
    const nc = { ...applyAnimalToStal(c, a), n_animals: sf.nAnimals }
    setC(nc)
    setDists({ ...dists, ...puddleDists(nc) })
    setSpec({ ...spec, seasonal: { ...spec.seasonal, ...animalSeasonalT(a), tan_start: a.pitTAN_gN_kg, tan_end: a.pitTAN_gN_kg, pH_mean: a.pitPH } })
    if (!a.grazing) setGrazing(undefined)
  })
  const scen = usePageState({ animalId: [animalId, setAnimalId], ravCode: [ravCode, setRavCode], ravMode: [ravMode, setRavMode], c: [c, setC], spec: [spec, setSpec], mcOn: [mcOn, setMcOn], mcN: [mcN, setMcN], dists: [dists, setDists], detailDay: [detailDay, setDetailDay], diurnal: [diurnal, setDiurnal], sensOn: [sensOn, setSensOn], sensR: [sensR, setSensR], grazing: [grazing, setGrazing] } as const)
  const plas = c.floorModel === 'urineplas'
  const puddle = c.puddle ?? PUDDLE_DEFAULTS

  const set = (k: 'n_animals' | 'ventilation_m3_per_h_per_animal' | 'background_ug_per_m3' | 'slatExchange_m3_per_h_per_m2') =>
    (v: number) => setC({ ...c, [k]: v })
  const setS = (s: 'floor' | 'pit', k: keyof SurfaceSpec) => (v: number) => setC({ ...c, [s]: { ...c[s], [k]: v } })

  const built = useMemo(() => buildSeries(spec), [spec])
  const series = built.series
  // gekozen Rav-systeem mechanistisch toegepast (cm); c blijft de invoer van het traditionele systeem
  const ravTs = useMemo(() => ravTechniquesFor(animalId, ravCode, ravMode), [animalId, ravCode, ravMode])
  const cm = useMemo(() => (ravTs.length ? applyRavSystem({ stal: c }, animalById(animalId) ?? ANIMALS[0], ravTs).stal : c), [c, ravTs, animalId])
  const res = useMemo(() => (series ? stalFromSeries(cm, series, grazing) : []), [cm, series, grazing])
  const tradYear = useMemo(() => {
    if (!series || !ravTs.length) return undefined
    const r0 = stalFromSeries(c, series, grazing)
    return r0.length ? (r0.reduce((s, d) => s + d.E_total_gNH3_per_day, 0) / 1000 / c.n_animals) * (365 / r0.length) : undefined
  }, [c, series, grazing, ravTs])
  const nDays = res.length
  const total_kg = res.reduce((s, d) => s + d.E_total_gNH3_per_day, 0) / 1000
  const perAnimalYear = nDays ? (total_kg / c.n_animals) * (365 / nDays) : NaN
  const floorShare = nDays ? (100 * res.reduce((s, d) => s + d.E_floor_gNH3_per_day, 0)) / res.reduce((s, d) => s + d.E_floor_gNH3_per_day + d.E_pit_gNH3_per_day, 0) : NaN
  const meanPpm = nDays ? res.reduce((s, d) => s + d.C_barn_ppm, 0) / nDays : NaN

  // Monte Carlo in een Web Worker (UI blijft vloeiend)
  const mcArgs = useMemo(
    () => (mcOn && series ? { c: cm, series, grazing, dists, n: mcN, seed: spec.noise.seed } : null),
    [mcOn, mcN, dists, cm, series, spec.noise.seed, grazing],
  )
  const mcTask = useWorkerTask('stalMc', mcArgs)
  const mc = mcOn ? mcTask.data : null

  // plasdetail op één dag
  const di = res.length ? Math.min(Math.max(res.findIndex((d) => d.day >= detailDay), 0), res.length - 1) : -1
  const det = di >= 0 ? res[di] : null
  const sim = useMemo(
    () => (det?.puddle
      ? simulatePuddles({ ...(cm.puddle ?? puddle), urinations_per_animal_day: (cm.puddle ?? puddle).urinations_per_animal_day * floorFraction(det.day, grazing) }, det.puddle, c.n_animals, 48, 10, 3, det.C_barn_mol_per_m3)
      : null),
    [det, puddle, cm.puddle, c.n_animals, grazing],
  )

  // dagritme op dezelfde dag
  const diu = useMemo(() => {
    if (!det || !series || di < 0) return null
    try {
      return stalDiurnal(dayConfig(cm, seriesConditions(cm, series, di, grazing)), diurnal)
    } catch {
      return null
    }
  }, [det, series, di, cm, grazing, diurnal])
  // gevoeligheid (Morris) rond de condities van de detaildag
  const sens = useMemo(() => {
    if (!sensOn || !series || di < 0) return null
    try {
      const base = dayConfig(cm, seriesConditions(cm, series, di, grazing))
      const r = stalMorris(base, { r: Math.max(2, Math.round(sensR)), seed: 1 })
      const units = Object.fromEntries(stalSensParams(base).map((p) => [p.key, p.unit]))
      return { ...r, effects: [...r.effects].sort((a, b) => b.muStar - a.muStar), units }
    } catch {
      return null
    }
  }, [sensOn, sensR, series, di, cm, grazing])
  const setD = (k: keyof DiurnalSpec) => (v: number) => setDiurnal({ ...diurnal, [k]: Number.isFinite(v) ? v : 0 })

  const days = res.map((d) => d.day)
  // S2: meetdagen WLR 1286 (melkvee, 11 roostervloerstallen, 2018–2020) op dezelfde kalenderdag in de gekozen periode
  const wlr = useMemo(() => {
    if (animalId !== 'melkkoe' || !res.length) return []
    const doy = (iso: string) => Math.round((Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(+iso.slice(0, 4), 0, 1)) / 86_400_000) + 1
    const out: { loc: string; date: string; grazing_h: number; T_out: number; day: number; measured: number; model: number }[] = []
    for (const m of wlrData as { loc: string; date: string; T_out: number; grazing_h: number; E: number }[]) {
      const d = Math.min(doy(m.date), 365)
      const i = res.findIndex((r) => ((Math.round(r.day) - 1) % 365 + 365) % 365 + 1 === d)
      if (i < 0) continue
      out.push({ loc: m.loc, date: m.date, grazing_h: m.grazing_h, T_out: m.T_out, day: res[i].day, measured: m.E, model: (res[i].E_total_gNH3_per_day / 1000 / c.n_animals) * 365 })
    }
    return out
  }, [animalId, res, c.n_animals])
  const clim = useMemo(() => (series ? seriesClimate(cm, series) : null), [cm, series])
  const mcDaily = mc && {
    p2_5: mc.bands.p2_5.slice(0, -1), p16: mc.bands.p16.slice(0, -1), p50: mc.bands.p50.slice(0, -1),
    p84: mc.bands.p84.slice(0, -1), p97_5: mc.bands.p97_5.slice(0, -1),
  }
  const mcYear = mc && mc.outputs.map((o) => o[o.length - 1])
  const last = (a: number[]) => a[a.length - 1]

  return (
    <div className="page">
      <aside className="inputs">
        <ScenarioBar page="stal" state={scen.state} defaults={scen.defaults} onLoad={scen.load} />
        <h3>Dier en stal</h3>
        <AnimalPanel animalId={animalId} ravCode={ravCode} onAnimal={chooseAnimal} onRav={setRavCode} ravMode={ravMode} onRavMode={setRavMode} />
        <h3>Invoerreeks (kelder: TAN, pH; T = {climateOn(c) ? 'buitentemperatuur' : 'staltemperatuur'})</h3>
        <SeriesPanel value={spec} onChange={setSpec} />
        <h3>Stal en stalklimaat</h3>
        <Field label="Aantal dierplaatsen" value={c.n_animals} onChange={set('n_animals')} step={1} />
        <ClimatePanel value={c.climate} onChange={(cl) => setC({ ...c, climate: cl })} />
        {!climateOn(c) && <Field label="Ventilatie" unit="m³/h per dier" value={c.ventilation_m3_per_h_per_animal} onChange={set('ventilation_m3_per_h_per_animal')} step={50} />}
        <Field label="NH₃ buitenlucht" unit="µg/m³" value={c.background_ug_per_m3} onChange={set('background_ug_per_m3')} step={1} />
        <GrazingPanel value={grazing} onChange={setGrazing} />
        <h3>Vloer (urine/mest)</h3>
        <label className="field"><span>Vloermodel</span>
          <select value={c.floorModel ?? 'vast'} onChange={(e) => setC({ ...c, floorModel: e.target.value as 'vast' | 'urineplas', puddle })}>
            <option value="urineplas">Dynamische urineplassen (Monteny/Snoek)</option>
            <option value="vast">Vast nat oppervlak met vaste TAN</option>
          </select>
        </label>
        {!plas && (
          <>
            <Field label="Effectief nat oppervlak" unit="m²/dier" value={c.floor.area_m2_per_animal} onChange={setS('floor', 'area_m2_per_animal')} />
            <Field label="TAN" unit="g N/kg" value={c.floor.tan_gN_per_kg} onChange={setS('floor', 'tan_gN_per_kg')} step={0.5} />
          </>
        )}
        <Field label="pH (verschil t.o.v. kelder volgt hieruit)" value={c.floor.pH} onChange={setS('floor', 'pH')} />
        <Field label="Luchtsnelheid" unit="m/s" value={c.floor.airVelocity_m_s} onChange={setS('floor', 'airVelocity_m_s')} step={0.05} />
        {plas && <PuddlePanel value={puddle} onChange={(p) => setC({ ...c, puddle: p })} />}
        <h3>Mestkelder</h3>
        <Field label="Mestoppervlak" unit="m²/dier" value={c.pit.area_m2_per_animal} onChange={setS('pit', 'area_m2_per_animal')} />
        <Field label="Referentie-pH kelder" value={c.pit.pH} onChange={setS('pit', 'pH')} />
        <Field label="Luchtsnelheid kelder" unit="m/s" value={c.pit.airVelocity_m_s} onChange={setS('pit', 'airVelocity_m_s')} step={0.01} />
        <Field label="Uitwisseling via roosters (basis)" unit="m³/h per m²" value={c.slatExchange_m3_per_h_per_m2} onChange={set('slatExchange_m3_per_h_per_m2')} step={1} />
      {climateOn(c) && (
        <Field label="Toename per °C kelder warmer dan buiten" unit="1/°C" value={c.slatExchangeSlope_per_K ?? 0}
          onChange={(v) => setC({ ...c, slatExchangeSlope_per_K: Math.max(v || 0, 0) })} step={0.05} />
      )}
        <h3>Onzekerheid</h3>
        <McControls enabled={mcOn} setEnabled={setMcOn} n={mcN} setN={setMcN} params={plas ? MC_PARAMS_PLAS : MC_PARAMS_VAST} dists={dists}
          setDist={(k, d) => setDists({ ...dists, [k]: d })} />
        {mcOn && (
          <p className="small muted">
            {mcTask.busy ? `Bezig met ${mcN} simulaties op de achtergrond…` : mcTask.data ? `${mcTask.data.n} simulaties in ${(mcTask.ms / 1000).toFixed(1)} s (Web Worker).` : ''}
            {mcTask.error && <span className="error"> {mcTask.error}</span>}
          </p>
        )}
      </aside>

      <section className="results">
        {!series ? <p className="error">{built.error}</p> : (
          <>
            <ExportBar
              name="stal-dagwaarden"
              title="StalEmissies 2026 — stal (vloer + kelder)"
              columns={() => [
                { name: 'dag', values: days },
                { name: 'E_vloer_kgNH3_dag', values: res.map((d) => d.E_floor_gNH3_per_day / 1000) },
                { name: 'E_kelder_kgNH3_dag', values: res.map((d) => d.E_pit_gNH3_per_day / 1000) },
                { name: 'E_cumulatief_kgNH3', values: cumsum(res.map((d) => d.E_total_gNH3_per_day / 1000)) },
                { name: 'stallucht_ppm', values: res.map((d) => d.C_barn_ppm) },
                { name: climateOn(c) ? 'T_buiten_C' : 'T_C', values: series.T_C },
                ...(clim ? [
                  { name: 'T_stal_C', values: clim.T_in_C },
                  { name: 'T_keldermest_C', values: clim.T_pit_C },
                  { name: 'ventilatie_m3_h_dier', values: clim.Q_m3_h },
                ] : []),
                { name: 'pH_kelder', values: series.pH },
                { name: 'TAN_kelder_gN_kg', values: series.tan_gN_per_kg },
                ...(mcDaily ? [
                  { name: 'MC_p2_5_kgNH3_dag', values: mcDaily.p2_5 },
                  { name: 'MC_p50_kgNH3_dag', values: mcDaily.p50 },
                  { name: 'MC_p97_5_kgNH3_dag', values: mcDaily.p97_5 },
                ] : []),
              ]}
              summary={[
                ['Emissie', `${perAnimalYear.toFixed(perAnimalYear < 1 ? 3 : 1)} kg NH₃/dierplaats/jaar`], ['Diersoort', animalById(animalId)?.label ?? animalId], ['Rav-stalsysteem', ravCode], ['Effect emissiearme vloer', ravMode === 'praktijk' ? 'praktijk (WLR 1286)' : 'Rav-ontwerp'],
                ['Aantal dieren', String(c.n_animals)],
                ['Vloermodel', plas ? 'dynamische urineplassen' : 'vast nat oppervlak'],
                ['pH vloer / luchtsnelheid', `${c.floor.pH} / ${c.floor.airVelocity_m_s} m/s`],
                ['Ventilatie', `${c.ventilation_m3_per_h_per_animal} m³/h per dier`],
              ]}
            />
            <div className="metrics">
              <Metric label={`Emissie (${nDays} dagen, geschaald naar jaar)`} value={perAnimalYear.toFixed(perAnimalYear < 1 ? 3 : 1)} unit="kg NH₃/dierplaats/jaar" />
              <Metric label="Totaal over de periode" value={total_kg.toFixed(0)} unit="kg NH₃" />
              <Metric label="Vloer / kelder" value={`${floorShare.toFixed(0)} / ${(100 - floorShare).toFixed(0)} %`} unit={`${(res.reduce((q, d) => q + d.E_floor_gNH3_per_day, 0) / 1000).toFixed(0)} / ${(res.reduce((q, d) => q + d.E_pit_gNH3_per_day, 0) / 1000).toFixed(0)} kg NH₃`} />
              <Metric label="Per dierplaats per dag" value={(1000 * total_kg / c.n_animals / Math.max(nDays, 1)).toFixed(1)} unit="g NH₃/dierplaats/dag" />
              {wlr.length > 0 && (() => {
                const mean = (a: number[]) => a.reduce((q, x) => q + x, 0) / a.length
                const mo = mean(wlr.map((w) => w.model))
                const me = mean(wlr.map((w) => w.measured))
                const rmse = Math.sqrt(mean(wlr.map((w) => (w.model - w.measured) ** 2)))
                return <Metric label={`Toetsing WLR 1286 (${wlr.length} meetdagen)`} value={`${mo.toFixed(1)} / ${me.toFixed(1)}`} unit={`kg NH₃/dp/jaar, model / gemeten op dezelfde kalenderdagen · RMSE ${rmse.toFixed(1)}`} />
              })()}
              <Metric label="Gem. stallucht" value={meanPpm.toFixed(2)} unit={`ppm NH₃ · max ${Math.max(...res.map((d) => d.C_barn_ppm)).toFixed(2)}`} />
              {series && (() => {
                // S1: stalklimaat over de periode
                const mean = (a: number[]) => a.reduce((q, x) => q + x, 0) / a.length
                const Tout = series.T_C.slice(0, nDays)
                return (
                  <>
                    <Metric label="Buitentemperatuur" value={`${mean(Tout).toFixed(1)} °C`} unit={`min ${Math.min(...Tout).toFixed(1)} · max ${Math.max(...Tout).toFixed(1)} °C`} />
                    {clim ? (
                      <>
                        <Metric label="Staltemperatuur" value={`${mean(clim.T_in_C).toFixed(1)} °C`} unit={`min ${Math.min(...clim.T_in_C).toFixed(1)} · max ${Math.max(...clim.T_in_C).toFixed(1)} °C`} />
                        <Metric label="Keldermesttemperatuur" value={`${mean(clim.T_pit_C).toFixed(1)} °C`} unit={`min ${Math.min(...clim.T_pit_C).toFixed(1)} · max ${Math.max(...clim.T_pit_C).toFixed(1)} °C`} />
                        <Metric label="Ventilatie" value={`${mean(clim.Q_m3_h).toFixed(0)} m³/h`} unit={`per dierplaats · min ${Math.min(...clim.Q_m3_h).toFixed(0)} · max ${Math.max(...clim.Q_m3_h).toFixed(0)}`} />
                      </>
                    ) : (
                      <Metric label="Ventilatie" value={`${c.ventilation_m3_per_h_per_animal} m³/h`} unit="per dierplaats, vast (stalklimaat uit)" />
                    )}
                  </>
                )
              })()}
              {det?.puddle && (
                <Metric label={`Vervluchtigd van urine-N op de vloer (dag ${det.day})`} value={(100 * det.puddle.fractionVolatilised0).toFixed(0)} unit="% (zonder tegendruk)" />
              )}
              {mcYear && (
                <Metric label="MC 95 %-interval" value={`${[...mcYear].sort((a, b) => a - b)[Math.floor(0.025 * mcYear.length)].toFixed(1)} – ${[...mcYear].sort((a, b) => a - b)[Math.floor(0.975 * (mcYear.length - 1))].toFixed(1)}`} unit="kg NH₃/dier/jaar" />
              )}
            </div>
            <RavCompare animalId={animalId} ravCode={ravCode} model_kg={perAnimalYear} trad_kg={tradYear} mode={ravMode} />
            <p className="note">
              Laagdikte, E_a urease, kelder-oppervlakte-pH en roosteruitwisseling zijn gekalibreerd op melkvee (WLR 1286/744), de diersoortfactor op Rav (tabblad Kalibratie). De stippellijn
              in de MC-verdeling is de Rav-factor van het gekozen stalsysteem.
              {wlr.length > 0 && <> Toetsing WLR 1286: metingen in 11 ligboxenstallen met roostervloer (A 1.100, 2018–2020), geplaatst op dezelfde kalenderdag; het model rekent met het weer van deze pagina, niet met het weer van de meetdag (dat gebeurt op het tabblad Kalibratie).{ravCode !== animalById('melkkoe')!.ravTraditional ? ` Let op: het gekozen systeem is ${ravCode}, de meetstallen zijn A 1.100.` : ''}</>}
            </p>
            <Plot
              data={[...(mcDaily ? bandTraces(days, mcDaily, 'Totaal', 'rgb(0,212,170)') : [
                { x: days, y: res.map((d) => d.E_floor_gNH3_per_day / 1000), name: 'Vloer', stackgroup: 'e', mode: 'lines' },
                { x: days, y: res.map((d) => d.E_pit_gNH3_per_day / 1000), name: 'Kelder', stackgroup: 'e', mode: 'lines' },
              ] as Record<string, unknown>[]), ...(wlr.length ? [{
                x: wlr.map((w) => w.day), y: wlr.map((w) => (w.measured * c.n_animals) / 365), name: 'Gemeten (WLR 1286)', mode: 'markers', type: 'scatter',
                text: wlr.map((w) => `${w.loc} ${w.date}, ${w.T_out} °C${w.grazing_h ? `, ${w.grazing_h} h weiden` : ''}<br>gemeten ${w.measured} · model ${w.model.toFixed(1)} kg NH₃/dp/jaar`),
                hovertemplate: '%{text}<extra></extra>',
                marker: { color: '#ff6b35', size: 7, symbol: wlr.map((w) => (w.grazing_h > 0 ? 'circle-open' : 'circle')), line: { color: '#ff6b35', width: 1.5 } },
              }] : [])] as PlotParams['data']}
              layout={{ title: { text: (mcDaily ? `Dagemissie met onzekerheid (${mcN} simulaties)` : 'Dagemissie per bron') + (wlr.length ? '<br><sub>punten: WLR 1286 op dezelfde kalenderdag (open = weidedag), omgerekend naar dit aantal dieren</sub>' : '') }, xaxis: { title: { text: 'dag' } }, yaxis: { title: { text: 'kg NH₃/dag (stal)' } } }}
            />
            <CumulativePlot
              x={days}
              stack
              nAnimals={c.n_animals}
              series={[
                { name: 'Vloer', y: cumsum(res.map((d) => d.E_floor_gNH3_per_day / 1000)) },
                { name: 'Kelder', y: cumsum(res.map((d) => d.E_pit_gNH3_per_day / 1000)) },
              ]}
            />
            {clim && series && (
              <Plot
                data={[
                  { x: days, y: series.T_C, name: 'Buiten', mode: 'lines', line: { color: '#7a8a9e', width: 1 } },
                  { x: days, y: clim.T_in_C, name: 'Stal', mode: 'lines', line: { color: '#ff6b35' } },
                  { x: days, y: clim.T_pit_C, name: 'Keldermest', mode: 'lines', line: { color: '#a78bfa' } },
                  { x: days, y: clim.Q_m3_h, name: 'Ventilatie', mode: 'lines', yaxis: 'y2', line: { color: '#4facfe', dash: 'dot' } },
                ]}
                layout={{
                  title: { text: `Stalklimaat (${c.climate?.mode === 'mechanisch' ? 'mechanisch' : 'natuurlijk'} geventileerd)<br><sub>gemiddeld stal ${(clim.T_in_C.reduce((a, b) => a + b, 0) / clim.T_in_C.length).toFixed(1)} °C, ventilatie ${(clim.Q_m3_h.reduce((a, b) => a + b, 0) / clim.Q_m3_h.length).toFixed(0)} m³/h/dier</sub>` },
                  xaxis: { title: { text: 'dag' } }, yaxis: { title: { text: '°C' } }, yaxis2: { title: { text: 'm³/h per dier' }, overlaying: 'y', side: 'right', rangemode: 'tozero' },
                }}
                style={{ height: 300 }}
              />
            )}
            {mcYear && (
              <Plot
                data={[{ type: 'histogram', x: mcYear, nbinsx: 40, marker: { color: 'rgb(0,212,170)' }, name: 'Simulaties' }]}
                layout={{
                  title: { text: 'Verdeling jaaremissie per dier' }, xaxis: { title: { text: 'kg NH₃/dier/jaar' } }, yaxis: { title: { text: 'aantal' } },
                  shapes: [{ type: 'line', x0: ravRef, x1: ravRef, yref: 'paper', y0: 0, y1: 1, line: { dash: 'dot', color: '#f59e0b' } }],
                }}
                style={{ height: 300 }}
              />
            )}
            {det?.puddle && sim && (
              <>
                <h3>Urineplassen in detail</h3>
                <div className="row2">
                  <Field label="Dag" value={detailDay} onChange={setDetailDay} step={10} />
                  <p className="small muted">
                    Op dag {det.day}: stal {det.C_barn_ppm.toFixed(2)} ppm, levensduur plas {det.puddle.lifetime_h.toFixed(1)} h,
                    {' '}{sim.nLocations} plekken op de vloer, {(c.n_animals * puddle.urinations_per_animal_day).toFixed(0)} urineringen per dag.
                  </p>
                </div>
                <Plot
                  data={[
                    { x: det.puddle.profile.age_h, y: det.puddle.profile.urea_gN_per_L, name: 'Ureum-N (g N/L)', mode: 'lines' },
                    { x: det.puddle.profile.age_h, y: det.puddle.profile.tan_gN_per_L, name: 'TAN (g N/L)', mode: 'lines' },
                    { x: det.puddle.profile.age_h, y: det.puddle.profile.cumFraction.map((f) => 100 * f), name: 'Cumulatief vervluchtigd (%)', mode: 'lines', yaxis: 'y2', line: { dash: 'dot', color: '#7a8a9e' } },
                  ]}
                  layout={{
                    title: { text: 'Eén urineplas na urinering (zonder bedekking, zonder tegendruk)' },
                    xaxis: { title: { text: 'leeftijd plas [h]' }, range: [0, Math.min(48, 4 * det.puddle.lifetime_h)] },
                    yaxis: { title: { text: 'g N/L' } }, yaxis2: { overlaying: 'y', side: 'right', title: { text: '%' }, range: [0, 100] },
                    shapes: [{ type: 'line', x0: det.puddle.lifetime_h, x1: det.puddle.lifetime_h, yref: 'paper', y0: 0, y1: 1, line: { dash: 'dash', color: '#f59e0b' } }],
                    annotations: [{ x: det.puddle.lifetime_h, yref: 'paper', y: 1, text: 'gem. levensduur', showarrow: false, xanchor: 'left', font: { size: 10 } }],
                    legend: { orientation: 'h', y: -0.25 },
                  }}
                  style={{ height: 340 }}
                />
                <Plot
                  data={[
                    { x: sim.t_h, y: sim.E_gNH3_per_h.map((e) => e / 1000), name: 'Simulatie (Poisson-urineringen)', mode: 'lines' },
                    { x: [0, 48], y: [det.E_floor_gNH3_per_day / 24 / 1000, det.E_floor_gNH3_per_day / 24 / 1000], name: 'Verwachting', mode: 'lines', line: { dash: 'dash' } },
                  ]}
                  layout={{
                    title: { text: `Vloeremissie van individuele plassen over 48 uur (dag ${det.day})` },
                    xaxis: { title: { text: 'uur' } }, yaxis: { title: { text: 'kg NH₃/h (stal)' }, rangemode: 'tozero' },
                    legend: { orientation: 'h', y: -0.25 },
                  }}
                  style={{ height: 300 }}
                />
              </>
            )}
            {det && diu && (
              <>
                <h3>Dagritme (uur voor uur, dag {det.day})</h3>
                <div className="row2">
                  <Field label="Amplitude temperatuur" unit="°C" value={diurnal.T_amplitude_C} onChange={setD('T_amplitude_C')} step={0.5} />
                  <Field label="Piek temperatuur" unit="uur" value={diurnal.T_peak_h} onChange={setD('T_peak_h')} step={1} />
                </div>
                <div className="row2">
                  <Field label="Amplitude ventilatie" unit="± fractie" value={diurnal.vent_amplitude_rel} onChange={(v) => setD('vent_amplitude_rel')(Math.min(Math.max(v, 0), 0.95))} step={0.05} />
                  <Field label="Activiteit dag / nacht" unit="-" value={diurnal.dayNightActivity} onChange={(v) => setD('dayNightActivity')(Math.max(v, 0))} step={0.25} />
                </div>
                <div className="row2">
                  <label className="field"><span>Melktijden (uur, komma-gescheiden)</span>
                    <input defaultValue={diurnal.milkingStart_h.join(', ')} onBlur={(e) => setDiurnal({ ...diurnal, milkingStart_h: e.target.value.split(/[,; ]+/).map(Number).filter((x) => Number.isFinite(x) && e.target.value.trim() !== '') })} />
                  </label>
                  <Field label="Duur melken" unit="uur" value={diurnal.milkingDuration_h} onChange={(v) => setD('milkingDuration_h')(Math.max(v, 0))} step={0.5} />
                </div>
                <label className="field check">
                  <input type="checkbox" checked={diurnal.airVelocityFromT} onChange={(e) => setDiurnal({ ...diurnal, airVelocityFromT: e.target.checked })} />
                  <span>Luchtsnelheid boven de vloer uit de temperatuur (Monteny 2000: v = 0,05 + 0,0125·(T − 5))</span>
                </label>
                <div className="metrics">
                  <Metric label="Dagtotaal uit uurwaarden" value={(diu.E_total_g_day / 1000).toFixed(2)} unit="kg NH₃/dag (stal)" />
                  <Metric label="Daggemiddelde berekening" value={(det.E_total_gNH3_per_day / 1000).toFixed(2)} unit="kg NH₃/dag (stal)" />
                  <Metric label="Piek / dal" value={(() => { const e = diu.E_floor_g_h.map((f, i) => f + diu.E_pit_g_h[i]); return (Math.max(...e) / Math.min(...e)).toFixed(2) })()} unit="verhouding hoogste / laagste uur" />
                </div>
                <Plot
                  data={[
                    { x: diu.hours, y: diu.E_floor_g_h.map((e) => e / 1000), name: 'Vloer', type: 'bar' },
                    { x: diu.hours, y: diu.E_pit_g_h.map((e) => e / 1000), name: 'Kelder', type: 'bar' },
                    { x: diu.hours, y: diu.hourly.map((h) => h.C_barn_ppm), name: 'Stallucht (ppm)', mode: 'lines+markers', yaxis: 'y2', line: { color: '#7a8a9e' } },
                  ]}
                  layout={{
                    barmode: 'stack',
                    title: { text: 'Emissie per uur' },
                    xaxis: { title: { text: 'uur van de dag' }, dtick: 2, range: [0, 24] },
                    yaxis: { title: { text: 'kg NH₃/h (stal)' }, rangemode: 'tozero' },
                    yaxis2: { overlaying: 'y', side: 'right', title: { text: 'ppm' }, rangemode: 'tozero' },
                    legend: { orientation: 'h', y: -0.25 },
                  }}
                  style={{ height: 320 }}
                />
                <Plot
                  data={[
                    { x: diu.hours, y: diu.T_C, name: 'Luchttemperatuur (°C)', mode: 'lines' },
                    { x: diu.hours, y: diu.urinationFactor, name: 'Urineringen (relatief)', mode: 'lines', line: { shape: 'hv' }, yaxis: 'y2' },
                    { x: diu.hours, y: diu.urinationFactorEff, name: 'Effectief voor de vloer (relatief)', mode: 'lines', yaxis: 'y2', line: { dash: 'dot' } },
                    { x: diu.hours, y: diu.ventFactor, name: 'Ventilatie (relatief)', mode: 'lines', yaxis: 'y2', line: { dash: 'dash' } },
                  ]}
                  layout={{
                    title: { text: 'Dagritme van de invoer' },
                    xaxis: { title: { text: 'uur van de dag' }, dtick: 2, range: [0, 24] },
                    yaxis: { title: { text: '°C' } }, yaxis2: { overlaying: 'y', side: 'right', title: { text: 'relatief (gemiddeld 1)' }, rangemode: 'tozero' },
                    legend: { orientation: 'h', y: -0.25 },
                  }}
                  style={{ height: 300 }}
                />
                <p className="small muted">
                  Elk uur is quasi-stationair doorgerekend. Een plas gaat ~{det.puddle?.lifetime_h.toFixed(0) ?? 10} uur mee, dus de vloer
                  reageert op het urineringstempo van de voorgaande uren (effectief tempo, exponentieel gewogen). De kelder volgt
                  het dagritme niet. Tijdens het melken urineren de koeien niet in de stal.
                </p>
              </>
            )}
            {det && (
              <>
                <h3>Gevoeligheidsanalyse (Morris)</h3>
                <div className="row2">
                  <label className="field check">
                    <input type="checkbox" checked={sensOn} onChange={(e) => setSensOn(e.target.checked)} />
                    <span>Bereken rond de condities van dag {det.day}</span>
                  </label>
                  <Field label="Trajecten r" value={sensR} onChange={(v) => setSensR(Math.min(Math.max(v || 2, 2), 200))} step={10} />
                </div>
                {sens && (
                  <>
                    <Plot
                      data={[
                        { y: sens.effects.map((e) => e.label), x: sens.effects.map((e) => e.muStar), name: 'μ* (belang)', type: 'bar', orientation: 'h' },
                        { y: sens.effects.map((e) => e.label), x: sens.effects.map((e) => e.sigma), name: 'σ (niet-lineair / interactie)', type: 'bar', orientation: 'h' },
                      ]}
                      layout={{
                        title: { text: 'Effect op de stalemissie over de hele parameterrange' },
                        barmode: 'group',
                        xaxis: { title: { text: 'kg NH₃/dier/jaar' }, rangemode: 'tozero' },
                        yaxis: { autorange: 'reversed', automargin: true },
                        margin: { l: 200 },
                        legend: { orientation: 'h', y: -0.2 },
                      }}
                      style={{ height: 120 + 28 * sens.effects.length }}
                    />
                    <table className="table">
                      <thead><tr><th>Parameter</th><th>Range</th><th>μ</th><th>μ*</th><th>σ</th></tr></thead>
                      <tbody>
                        {sens.effects.map((e) => (
                          <tr key={e.key}>
                            <td>{e.label}</td>
                            <td>{e.low.toPrecision(3)} – {e.high.toPrecision(3)} {sens.units[e.key]}</td>
                            <td>{e.mu.toFixed(2)}</td><td>{e.muStar.toFixed(2)}</td><td>{e.sigma.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="small muted">
                      Morris (1991), μ* volgens Campolongo (2007); {sens.nEvaluations} modelevaluaties, 4 niveaus. μ* = gemiddelde absolute
                      verandering van de emissie (kg NH₃/dier/jaar) als de parameter over zijn hele range gaat; μ &lt; 0 betekent dat de
                      emissie daalt. σ groot ten opzichte van μ* wijst op niet-lineariteit of interactie. De ranges liggen rond de huidige
                      instelling (temperatuur ±7 °C, pH ±0,4, overige ±30–60 %). Alleen de stal; de kelder-TAN is hier vast.
                    </p>
                  </>
                )}
              </>
            )}
            <Plot
              data={[
                { x: days, y: series.T_C, name: 'Temperatuur (°C)', mode: 'lines' },
                { x: days, y: series.pH, name: 'pH kelder', mode: 'lines', yaxis: 'y2' },
                { x: days, y: series.tan_gN_per_kg, name: 'TAN kelder (g N/kg)', mode: 'lines', yaxis: 'y2', line: { dash: 'dot' } },
              ]}
              layout={{ title: { text: 'Invoerreeks' }, xaxis: { title: { text: 'dag' } }, yaxis: { title: { text: '°C' } }, yaxis2: { overlaying: 'y', side: 'right', title: { text: 'pH / g N/kg' } } }}
              style={{ height: 280 }}
            />
            <p className="small muted">Laatste dag: {last(days)}, stallucht {last(res.map((d) => d.C_barn_ppm)).toFixed(2)} ppm.</p>
          </>
        )}
      </section>
    </div>
  )
}
