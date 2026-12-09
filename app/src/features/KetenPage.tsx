import { useCallback, useEffect, useMemo, useState } from 'react'
import { farmCircle, useAnimalSync, useFarm } from '../state/farm'
import { TabLink } from '../state/nav'
import { stationOptions, useWindStats } from '../hooks/useWindRose'
import { AnnualPlume } from '../core/models/meteo'
import { Field } from '../components/Field'
import { Plot } from '../components/Plot'
import { ExportBar } from '../components/ExportBar'
import { CumulativePlot, cumsum } from '../components/CumulativePlot'
import { BackgroundControl } from '../components/Background'
import { PuddlePanel } from '../components/PuddlePanel'
import { applyMeasures, measureApplies, MEASURES } from '../core/models/measures'
import { GrazingPanel } from '../components/GrazingPanel'
import { PUDDLE_DEFAULTS } from '../core/models/vloer'
import { AxisScaleSelect, axisTypes, type AxisScale } from '../components/AxisScale'
import { depositionPlot, depositionSeries } from '../components/deposition'
import { buildSeries, defaultSeriesSpec, SeriesPanel, type SeriesSpec } from '../components/SeriesPanel'
import { CHAIN_DEFAULTS, runChain, type ChainConfig } from '../core/models/chain'
import type { Stability } from '../core/models/plume'
import { linspace } from '../core/numeric'
import { Metric } from './KelderPage'
import { ScenarioBar } from '../components/ScenarioBar'
import { AnimalPanel, RavCompare, ravTechniquesFor } from '../components/AnimalPanel'
import { ANIMALS, animalById, ravFactor, animalSeasonalT, applyAnimalToChain, type AnimalProfile } from '../core/models/animals'
import { applyRavSystem, type RavMode } from '../core/models/ravTechniques'
import { ClimatePanel } from '../components/ClimatePanel'
import { climateOn } from '../core/models/stal'
import { toast } from '../components/Toast'
import { applyManurePlan, APPLICATION_RULES, manurePlan, MANURE_PLAN_DEFAULTS, slurryHeight_m, type ApplicationCount, type ManurePlanSpec } from '../core/models/manure'
import type { DailySeries } from '../core/inputs'
import { APP_METHOD_LABELS, FIELD_DEFAULTS, type AppMethod } from '../core/models/alfam2'
import { runTask, useWorkerTask } from '../hooks/useWorkerTask'
import { houseFraction, PASTURE_EF_TAN } from '../core/models/grazing'
import { compareWithNema, NEMA } from '../core/models/nema'
import { applyStoragePlan, coverReduction, CRUST_DEFAULTS, crustActive, crustMax, defaultStorageArea_m2, STORAGE_COVERS, STORAGE_DEFAULTS, type StorageCover, type StorageSpec } from '../core/models/opslag'
import type { ChainYear } from '../core/tasks'
import type { Scenario } from '../core/scenario'
import { MW, molN_to_kgN } from '../core/units'
import { AreaInputs, AreaMetrics } from '../components/AreaPanel'
import { depositionOverArea, emission_gNH3_s_to_molN_yr, type AreaShape } from '../core/models/area'
import { sig } from '../components/deposition'
import { monthOfDay } from '../core/models/alfam2'
import { addDays, dayOfYear, KNMI_STATIONS, knmiRange } from '../core/weather'

function parseEmptying(s: string) {
  return s.split(/[,;]/).map((p) => p.trim()).filter(Boolean).map((p) => {
    const [d, f] = p.split(':').map((v) => parseFloat(v))
    return { day: d, fraction: Number.isFinite(f) ? f : 1 }
  }).filter((e) => Number.isFinite(e.day))
}

interface KetenState {
  c: ChainConfig
  spec: SeriesSpec
  /** Leegpompen bij handmatige invoer (modeldagen) */
  emptyStr: string
  /** Mestafgiftes: rekenregel (2–4 giften) of handmatig */
  manure?: ManurePlanSpec
  measures: string[]
  /** Diersoort/staltype en Rav-stalsysteem (referentie) */
  animalId: string
  ravCode: string
  /** Effect emissiearme vloer: Rav-ontwerp (standaard) of praktijk (WLR 1286) */
  ravMode?: RavMode
  /** Bedrijf: oppervlak [ha] en melkproductie [kg/koe/jaar] (voor emissie per ha en per ton melk) */
  farm?: FarmSpec
  /** Gebied voor de depositie (standaard: cirkel ter grootte van het bedrijfsoppervlak rond de stal) */
  area?: AreaShape
  /** Mestopslag buiten tussen kelder en uitrijden (M12) */
  storage?: StorageSpec
  /** Verspreiding: jaargemiddelde met windroos (standaard, K1) of één windrichting */
  dispersion?: Dispersion
}

type Dispersion = 'windroos' | 'richting'

interface FarmSpec { area_ha: number; milk_kg_per_cow_year: number }
/** Melkveebedrijf: ~2 melkkoeien per ha; melkproductie ~9300 kg/koe/jaar (CBS 2023, afgerond) */
const FARM_DEFAULTS: FarmSpec = { area_ha: 60, milk_kg_per_cow_year: 9300 }

const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']
const mean = (a: number[]) => { const v = a.filter(Number.isFinite); return v.length ? v.reduce((q, x) => q + x, 0) / v.length : NaN }
const sum = (a: number[]) => a.reduce((q, x) => q + x, 0)

/** Stalseizoenen (1 september + n dagen) die binnen de KNMI-reeks van een station vallen */
function knmiSeasons(station: string, nDays: number): number[] {
  const { start, end } = knmiRange(station)
  const out: number[] = []
  for (let y = +start.slice(0, 4); y <= +end.slice(0, 4); y++) {
    const s = `${y}-09-01`
    if (s >= start && addDays(s, nDays - 1) <= end) out.push(y)
  }
  return out
}

const KETEN_DEFAULTS: KetenState = {
  // standaard: gekalibreerd melkkoeprofiel (excretie WUM, Rav A 1.100)
  c: { ...applyAnimalToChain(CHAIN_DEFAULTS, animalById('melkkoe')!), field: { ...FIELD_DEFAULTS, pig: false } },
  spec: defaultSeriesSpec({
    seasonal: { ...animalSeasonalT(animalById('melkkoe')!), tan_start: 2.5, tan_end: 2.5, pH_mean: 7.6, pH_trend: 0 },
    noise: { tan: 0, pH: 0.05, T_C: 1, rho: 0.8, seed: 42 },
    // stalperiode: 1 september (dag 244) + 180 dagen, de koeien staan dan vrijwel altijd op stal
    startDay: 244, endDay: 423,
  }),
  emptyStr: '120:0.8, 250:0.8',
  manure: MANURE_PLAN_DEFAULTS,
  measures: [],
  animalId: 'melkkoe',
  ravCode: 'A 1.100',
  farm: FARM_DEFAULTS,
  area: farmCircle(FARM_DEFAULTS.area_ha),
  storage: STORAGE_DEFAULTS,
}

/**
 * Mestafgiftes toepassen: rekenregel (beginvulling + giften op kalenderdag) of handmatige leegpompmomenten.
 * Met opslag buiten: de kelder wordt regelmatig overgepompt en de giften komen uit de opslag
 * (handmatig: dag:fractie van de opslaginhoud).
 */
function withManure(cfg: ChainConfig, manure: ManurePlanSpec, emptyStr: string, series: DailySeries | null, storage?: StorageSpec): ChainConfig {
  if (storage?.on && series) {
    const p = applyStoragePlan(cfg.kelder, storage, manure, series.day[0], series.day.length, cfg.grazing)
    const crust = { ...(storage.crust ?? CRUST_DEFAULTS), dm_pct: cfg.field?.dm_pct ?? (storage.crust ?? CRUST_DEFAULTS).dm_pct }
    const st = { ...(manure.mode === 'regel' ? p.storage : { ...p.storage, withdrawals: parseEmptying(emptyStr) }), pig: !!cfg.field?.pig, crust }
    return { ...cfg, kelder: p.kelder, storage: st }
  }
  if (manure.mode === 'regel' && series) {
    return { ...cfg, kelder: applyManurePlan(cfg.kelder, manure, series.day[0], series.day.length, cfg.grazing) }
  }
  return { ...cfg, kelder: { ...cfg.kelder, emptying: parseEmptying(emptyStr) } }
}

/** Rekent een volledig ketenscenario door */
function runState(s: KetenState) {
  const b = buildSeries(s.spec)
  if (!b.series) return null
  const manure = s.manure ?? MANURE_PLAN_DEFAULTS
  const ts = ravTechniquesFor(s.animalId, s.ravCode, s.ravMode)
  const cfg = ts.length ? applyRavSystem(s.c, animalById(s.animalId) ?? ANIMALS[0], ts) : s.c
  return runChain(applyMeasures(withManure(cfg, manure, s.emptyStr, b.series, s.storage), s.measures), b.series)
}

export function KetenPage() {
  // gedeeld bedrijf (T2): diersoort, Rav-systeem, aantal dieren, oppervlak, gebied en achtergrond
  const shared = useFarm()
  const sf = shared.farm
  const setShared = shared.setFarm
  const [cLocal, setCLocal] = useState<ChainConfig>(KETEN_DEFAULTS.c)
  const c = useMemo<ChainConfig>(() => ({
    ...cLocal,
    kelder: { ...cLocal.kelder, n_animals: sf.nAnimals },
    plume: { ...cLocal.plume, background_ug_m3: sf.background_ug_m3, compensation: sf.compensation, wet: sf.wet },
  }), [cLocal, sf.nAnimals, sf.background_ug_m3, sf.compensation, sf.wet])
  const setC = useCallback((n: ChainConfig) => {
    setCLocal(n)
    setShared({ nAnimals: n.kelder.n_animals, background_ug_m3: n.plume.background_ug_m3, ...(n.plume.compensation ? { compensation: n.plume.compensation } : {}), ...(n.plume.wet ? { wet: n.plume.wet } : {}) })
  }, [setShared])
  const [spec, setSpec] = useState<SeriesSpec>(KETEN_DEFAULTS.spec)
  const [emptyStr, setEmptyStr] = useState(KETEN_DEFAULTS.emptyStr)
  const [manure, setManure] = useState<ManurePlanSpec>(MANURE_PLAN_DEFAULTS)
  const [storage, setStorage] = useState<StorageSpec>(STORAGE_DEFAULTS)
  const [other, setOther] = useState<Scenario<KetenState> | null>(null)
  const [appliedAnimal, setAppliedAnimal] = useState(KETEN_DEFAULTS.animalId)
  const animalId = sf.animalId
  const setAnimalId = (id: string) => { setShared({ animalId: id }); setAppliedAnimal(id) }
  const ravCode = sf.ravCode
  const setRavCode = (code: string) => setShared({ ravCode: code })
  const ravMode = sf.ravMode
  const setRavMode = (m: RavMode) => setShared({ ravMode: m })
  const [farmLocal, setFarmLocal] = useState<FarmSpec>(FARM_DEFAULTS)
  const farm: FarmSpec = { ...farmLocal, area_ha: sf.area_ha }
  const setFarm = (f: FarmSpec) => { setFarmLocal(f); setShared({ area_ha: f.area_ha }) }
  const area = sf.area
  const setArea = (a: AreaShape) => setShared({ area: a })
  const chooseAnimal = (a: AnimalProfile) => {
    setShared({ animalId: a.id, ravCode: a.ravTraditional, nAnimals: a.n })
    toast(`Profiel: ${a.label} (${a.n} dierplaatsen)`, 'success')
  }
  // profiel toepassen als de diersoort hier of op een ander tabblad verandert
  useAnimalSync(sf.animalId, appliedAnimal, setAppliedAnimal, (a) => {
    const ac = applyAnimalToChain(c, a)
    setC({ ...ac, kelder: { ...ac.kelder, n_animals: sf.nAnimals }, field: { ...(c.field ?? FIELD_DEFAULTS), pig: a.group === 'Varkens', dm_pct: a.group === 'Varkens' ? 6 : 8.5 } })
    setSpec({ ...spec, seasonal: { ...spec.seasonal, ...animalSeasonalT(a), pH_mean: a.pitPH } })
    setCompare(null)
  })
  const [dispersion, setDispersion] = useState<Dispersion>('windroos')
  const roseMode = dispersion === 'windroos'
  const wind = useWindStats(sf.wind, sf.rd, 12)
  const bgOn = sf.bgOn
  const setBgOn = (on: boolean) => setShared({ bgOn: on })
  const [sankeyYear, setSankeyYear] = useState(true)
  const [scale, setScale] = useState<AxisScale>('logy')
  const ax = axisTypes(scale)

  const setK = (k: keyof ChainConfig['kelder']) => (v: number) => setC({ ...c, kelder: { ...c.kelder, [k]: v } })
  const setF = (k: keyof ChainConfig['stal']['floor']) => (v: number) => setC({ ...c, stal: { ...c.stal, floor: { ...c.stal.floor, [k]: v } } })
  const setP = (k: keyof ChainConfig['plume']) => (v: number) => setC({ ...c, plume: { ...c.plume, [k]: v } })

  const built = useMemo(() => buildSeries(spec), [spec])
  const [measures, setMeasures] = useState<string[]>(KETEN_DEFAULTS.measures)
  const [compare, setCompare] = useState<{ id: string; label: string; E: number; measured?: string }[] | null>(null)
  const tradCfg = useMemo(() => withManure(c, manure, emptyStr, built.series, storage), [c, manure, emptyStr, built, storage])
  // gekozen Rav-systeem mechanistisch in stal en kelder (mestafgiftes daarna: verdunning verandert het volume)
  const ravTs = useMemo(() => ravTechniquesFor(animalId, ravCode, ravMode), [animalId, ravCode, ravMode])
  const baseCfg = useMemo(
    () => (ravTs.length ? withManure(applyRavSystem(c, animalById(animalId) ?? ANIMALS[0], ravTs), manure, emptyStr, built.series, storage) : tradCfg),
    [c, tradCfg, ravTs, animalId, manure, emptyStr, built, storage],
  )
  // heel jaar (365 dagen vanaf de startdag): alle mestgiften, de hele weideperiode en het hele jaar stalemissie
  const periodIsYear = Math.round(spec.endDay - spec.startDay) + 1 >= 365
  const builtYear = useMemo(() => (periodIsYear ? built : buildSeries({ ...spec, endDay: spec.startDay + 364 })), [spec, built, periodIsYear])
  const yearArgs = useMemo(() => {
    if (periodIsYear || !builtYear.series) return null
    const raw = ravTs.length ? applyRavSystem(c, animalById(animalId) ?? ANIMALS[0], ravTs) : c
    return { cfg: applyMeasures(withManure(raw, manure, emptyStr, builtYear.series, storage), measures), series: builtYear.series }
  }, [periodIsYear, builtYear, ravTs, c, animalId, manure, emptyStr, measures, storage])
  const yearTask = useWorkerTask('chainYear', yearArgs)
  const plan = useMemo(
    () => (manure.mode === 'regel' && built.series ? manurePlan(baseCfg.kelder, manure, built.series.day[0], built.series.day.length, baseCfg.grazing) : null),
    [baseCfg, manure, built],
  )
  const [comparing, setComparing] = useState(false)
  const runCompare = () => {
    if (!built.series || comparing) return
    setComparing(true)
    runTask('measuresCompare', { cfg: baseCfg, series: built.series, combination: measures })
      .then(({ result }) => setCompare(result), () => setCompare(null))
      .finally(() => setComparing(false))
  }
  const r = useMemo(
    () => (built.series ? runChain(applyMeasures(baseCfg, measures), built.series) : null),
    [baseCfg, built, measures],
  )
  const rTrad = useMemo(
    () => (built.series && ravTs.length ? runChain(applyMeasures(tradCfg, measures), built.series) : null),
    [tradCfg, built, measures, ravTs],
  )
  const xs = useMemo(() => linspace(10, 2000, 250), [])
  const rB = useMemo(() => (other ? runState(other.state) : null), [other])
  // depositie over het gebied (één windrichting, bij continu deze meteo) met de gemiddelde stalemissie over het
  // hele jaar; de pluim is lineair in de bronsterkte (de fractie nog in de lucht hangt niet van Q af), dus schalen volstaat
  // stalemissie over een heel jaar (g NH₃/s); zolang het jaar rekent: de gekozen periode
  const Qyear = periodIsYear ? r?.Q_mean_g_s ?? NaN : yearTask.data?.success ? yearTask.data.Q_mean_g_s : NaN
  // K1: jaargemiddelde verspreiding met windroos (zoals Jaargemiddelde), met de jaaremissie uit de keten
  const ap = useMemo(() => {
    if (!roseMode || !wind.stats || !r?.success) return null
    const { u_m_s: _u, stability: _s, ...base } = c.plume
    void _u; void _s
    return new AnnualPlume({ ...base, Q_g_s: Number.isFinite(Qyear) ? Qyear : r.Q_mean_g_s }, wind.stats)
  }, [roseMode, wind.stats, r, c.plume, Qyear])
  const rose = useMemo(() => {
    if (!ap) return null
    let best = { a: 0, c: -1 }
    for (let i = 0; i < 360; i += 2) {
      const a = (i * Math.PI) / 180
      const v = ap.concentration_g_m3(250 * Math.sin(a), 250 * Math.cos(a), 1.5)
      if (v > best.c) best = { a: i, c: v }
    }
    const dir = (best.a * Math.PI) / 180
    const curve = ap.depositionCurve(3000)
    const at = (R: number) => { const k = curve.r.findIndex((x) => x >= R); return k < 0 ? curve.cumFraction[curve.cumFraction.length - 1] : curve.cumFraction[k] }
    return { dirDeg: best.a, ux: Math.sin(dir), uy: Math.cos(dir), f1: at(1000), f3: curve.cumFraction[curve.cumFraction.length - 1] }
  }, [ap])
  // depositie over het gebied met de gemiddelde stalemissie over het hele jaar; bij één windrichting is de pluim
  // lineair in de bronsterkte (de fractie nog in de lucht hangt niet van Q af), dus schalen volstaat
  const areaDep = useMemo(() => {
    if (!r?.success) return null
    const yearly = Number.isFinite(Qyear) && r.Q_mean_g_s > 0
    if (ap) {
      return {
        yearly,
        stal: depositionOverArea((x, y) => ap.deposition_molN_ha_yr(x, y), area, 50, emission_gNH3_s_to_molN_yr(yearly ? Qyear : r.Q_mean_g_s)),
        total: bgOn && c.plume.background_ug_m3 > 0 ? depositionOverArea((x, y) => ap.deposition_molN_ha_yr(x, y, true), area, 50) : undefined,
      }
    }
    if (roseMode) return null
    const p = r.plume
    const s = yearly ? Qyear / r.Q_mean_g_s : 1
    return {
      yearly,
      stal: depositionOverArea((x, y) => s * p.deposition_molN_ha_yr(x, y), area, 50, emission_gNH3_s_to_molN_yr(s * r.Q_mean_g_s)),
      total: bgOn && c.plume.background_ug_m3 > 0 ? depositionOverArea((x, y) => s * p.deposition_molN_ha_yr(x, y) + p.backgroundDeposition_molN_ha_yr, area, 50) : undefined,
    }
  }, [r, ap, roseMode, area, bgOn, c.plume.background_ug_m3, Qyear])
  const dispLabel = roseMode ? `windroos, ${wind.stats?.source ?? 'laden…'}` : `één windrichting, klasse ${c.plume.stability}`
  const current: KetenState = { c, spec, emptyStr, manure, measures, animalId, ravCode, ravMode, farm, area, storage, dispersion }
  const loadState = (s: KetenState) => {
    setC(s.c); setSpec(s.spec); setEmptyStr(s.emptyStr); setManure(s.manure ?? MANURE_PLAN_DEFAULTS); setMeasures(s.measures); setAnimalId(s.animalId); setRavCode(s.ravCode); setRavMode(s.ravMode ?? 'rav'); setCompare(null)
    setStorage(s.storage ?? STORAGE_DEFAULTS); setDispersion(s.dispersion ?? 'windroos'); setFarm(s.farm ?? FARM_DEFAULTS); setArea(s.area ?? farmCircle((s.farm ?? FARM_DEFAULTS).area_ha))
  }
  const knmiOn = spec.mode === 'knmi'
  const station = spec.knmiStation ?? '260'
  const nDaysSpec = Math.round(spec.endDay - spec.startDay) + 1
  const seasons = useMemo(() => knmiSeasons(station, nDaysSpec), [station, nDaysSpec])
  const setKnmi = (st: string, start: string) => {
    const d0 = dayOfYear(start)
    setSpec({ ...spec, mode: 'knmi', knmiStation: st, knmiStart: start, startDay: d0, endDay: d0 + nDaysSpec - 1 })
  }
  const seasonOfStart = knmiOn && /-09-01$/.test(spec.knmiStart ?? '') ? +(spec.knmiStart ?? '').slice(0, 4) : NaN

  const inputs = (
    <aside className="inputs">
      <ScenarioBar page="keten" state={current} defaults={KETEN_DEFAULTS} onLoad={loadState} onCompare={setOther} compareName={other?.name} />
      <h3>Dier en stal</h3>
      <AnimalPanel animalId={animalId} ravCode={ravCode} onAnimal={chooseAnimal} onRav={setRavCode} ravMode={ravMode} onRavMode={setRavMode} />
      <h3>Weer</h3>
      <label className="field"><span>Weerbron</span>
        <select value={knmiOn ? `knmi:${station}` : 'profiel'} onChange={(e) => {
          const v = e.target.value
          if (v === 'profiel') { setSpec({ ...spec, mode: 'seizoen' }); return }
          const st = v.slice(5)
          const ys = knmiSeasons(st, nDaysSpec)
          setKnmi(st, spec.knmiStart && knmiOn ? spec.knmiStart : `${ys[ys.length - 1] ?? 2024}-09-01`)
        }}>
          <option value="profiel">Gemiddeld jaar (seizoensprofiel)</option>
          {Object.entries(KNMI_STATIONS).map(([k, f]) => <option key={k} value={`knmi:${k}`}>KNMI-dagwaarden {f.name} ({k})</option>)}
        </select>
      </label>
      {knmiOn && (
        <label className="field"><span>Stalseizoen (1 september + {nDaysSpec} dagen)</span>
          <select value={Number.isFinite(seasonOfStart) ? String(seasonOfStart) : ''} onChange={(e) => e.target.value && setKnmi(station, `${e.target.value}-09-01`)}>
            {!Number.isFinite(seasonOfStart) && <option value="">eigen startdatum ({spec.knmiStart})</option>}
            {seasons.map((y) => <option key={y} value={y}>{y}/{String((y + 1) % 100).padStart(2, '0')}</option>)}
          </select>
        </label>
      )}
      <p className="small muted">
        {knmiOn
          ? 'Echte dagwaarden: buitentemperatuur (stal en kelder), wind (pluim, uitrijden) en neerslag (uitrijden). Een andere startdatum of lengte kies je hieronder bij Omgeving.'
          : 'Gemiddeld jaar zonder echt weer; de pluim rekent met de ingevoerde windsnelheid en het uitrijden met de KNMI-normaal.'}
      </p>
      <h3>Omgeving (pH; T = {climateOn(c.stal) ? 'buitentemperatuur' : 'stal/kelder'})</h3>
      <SeriesPanel value={spec} onChange={setSpec} uses={{ tan: false }} />
      <h3>Dieren en mest</h3>
      <Field label="Aantal dierplaatsen" value={c.kelder.n_animals} onChange={setK('n_animals')} step={1} />
      <Field label="Mestproductie" unit="kg/dier/dag" value={c.kelder.production_kg_per_animal_day} onChange={setK('production_kg_per_animal_day')} />
      <div className="row3">
        <Field label="TAN" unit="g N/kg" value={c.kelder.tan_in} onChange={setK('tan_in')} step={0.05} />
        <Field label="Ureum" unit="g N/kg" value={c.kelder.urea_in} onChange={setK('urea_in')} step={0.05} />
        <Field label="Org. N" unit="g N/kg" value={c.kelder.orgN_in} onChange={setK('orgN_in')} step={0.05} />
      </div>
      <GrazingPanel value={c.grazing} onChange={(g) => setC({ ...c, grazing: g })} />
      <h3>Bedrijf</h3>
      <div className="row2">
        <Field label="Oppervlak" unit="ha" value={farm.area_ha} onChange={(v) => {
          const ha = Math.max(v || 0, 0.1)
          setFarm({ ...farm, area_ha: ha })
          if (area.kind === 'circle' && area.cx_m === 0 && area.cy_m === 0) setArea(farmCircle(ha))
        }} step={5} />
        {animalId === 'melkkoe' && (
          <Field label="Melkproductie" unit="kg/koe/jaar" value={farm.milk_kg_per_cow_year} onChange={(v) => setFarm({ ...farm, milk_kg_per_cow_year: Math.max(v || 0, 0) })} step={250} />
        )}
      </div>
      <p className="small muted">{(c.kelder.n_animals / farm.area_ha).toFixed(1)} dierplaatsen per ha. Het oppervlak geeft de emissie per ha en het standaardgebied voor de depositie.</p>
      <h3>Vloer</h3>
      <label className="field"><span>Vloermodel</span>
        <select value={c.stal.floorModel ?? 'vast'} onChange={(e) => setC({ ...c, stal: { ...c.stal, floorModel: e.target.value as 'vast' | 'urineplas', puddle: c.stal.puddle ?? PUDDLE_DEFAULTS } })}>
          <option value="urineplas">Dynamische urineplassen (Monteny/Snoek)</option>
          <option value="vast">Vast nat oppervlak met vaste TAN</option>
        </select>
      </label>
      {c.stal.floorModel !== 'urineplas' && (
        <>
          <Field label="Effectief nat oppervlak" unit="m²/dier" value={c.stal.floor.area_m2_per_animal} onChange={setF('area_m2_per_animal')} />
          <Field label="TAN urineplas" unit="g N/kg" value={c.stal.floor.tan_gN_per_kg} onChange={setF('tan_gN_per_kg')} step={0.5} />
        </>
      )}
      <Field label="pH vloer" value={c.stal.floor.pH} onChange={setF('pH')} />
      <Field label="Luchtsnelheid" unit="m/s" value={c.stal.floor.airVelocity_m_s} onChange={setF('airVelocity_m_s')} step={0.05} />
      {c.stal.floorModel === 'urineplas' && (
        <PuddlePanel value={c.stal.puddle ?? PUDDLE_DEFAULTS} onChange={(p) => setC({ ...c, stal: { ...c.stal, puddle: p } })}
          ureaFromExcretion={(c.kelder.production_kg_per_animal_day * c.kelder.urea_in) / (c.stal.puddle ?? PUDDLE_DEFAULTS).urineVolume_L_per_animal_day} />
      )}
      <h3>Kelder en stal</h3>
      <Field label="Mestoppervlak kelder" unit="m²/dier" value={c.kelder.pitArea_m2_per_animal} onChange={setK('pitArea_m2_per_animal')} />
      <Field label="Uitwisseling via roosters (basis)" unit="m³/h per m²" value={c.kelder.slatExchange_m3_per_h_per_m2} onChange={setK('slatExchange_m3_per_h_per_m2')} step={1} />
      {climateOn(c.stal) && (
        <Field label="Toename per °C kelder warmer dan buiten" unit="1/°C" value={c.stal.slatExchangeSlope_per_K ?? 0}
          onChange={(v) => setC({ ...c, stal: { ...c.stal, slatExchangeSlope_per_K: Math.max(v || 0, 0) } })} step={0.05} />
      )}
      <ClimatePanel value={c.stal.climate} onChange={(cl) => setC({ ...c, stal: { ...c.stal, climate: cl } })} />
      {!climateOn(c.stal) && (
        <Field label="Ventilatie" unit="m³/h per dier" value={c.stal.ventilation_m3_per_h_per_animal}
          onChange={(v) => setC({ ...c, stal: { ...c.stal, ventilation_m3_per_h_per_animal: v } })} step={50} />
      )}
      <h3>Mestafgiftes</h3>
      <label className="field check" title="ALFAM2 (Hafner et al. 2025, parameterset 3): emissie in de 7 dagen na elke gift binnen de periode, met het dagweer (KNMI-reeks of KNMI-normaal)">
        <input type="checkbox" checked={!!c.field?.on} onChange={(e) => setC({ ...c, field: { ...(c.field ?? FIELD_DEFAULTS), on: e.target.checked } })} />
        <span>Emissie bij het uitrijden (ALFAM2)</span>
      </label>
      {c.field?.on && (
        <div className="row2">
          <label className="field"><span>Techniek</span>
            <select value={c.field.method} onChange={(e) => setC({ ...c, field: { ...c.field!, method: e.target.value as AppMethod } })}>
              {(['os', 'ts', 'th', 'bc', 'cs'] as AppMethod[]).map((m) => <option key={m} value={m}>{APP_METHOD_LABELS[m]}</option>)}
            </select>
          </label>
          <Field label="Drogestof mest" unit="%" value={c.field.dm_pct} onChange={(v) => setC({ ...c, field: { ...c.field!, dm_pct: Math.min(Math.max(v || 0, 0.5), 20) } })} step={0.5} />
        </div>
      )}
      <label className="field"><span>Leegpompen kelder</span>
        <select value={manure.mode} onChange={(e) => setManure({ ...manure, mode: e.target.value as ManurePlanSpec['mode'] })}>
          <option value="regel">Rekenregel: 2–4 giften (16 feb – 31 aug)</option>
          <option value="handmatig">Handmatig (dag:fractie)</option>
        </select>
      </label>
      {manure.mode === 'regel' ? (
        <>
          <label className="field"><span>Aantal giften per jaar</span>
            <select value={manure.count} onChange={(e) => setManure({ ...manure, count: Number(e.target.value) as ApplicationCount })}>
              {([2, 3, 4] as const).map((n) => <option key={n} value={n}>{n} giften{n === 3 ? ' (meest gebruikelijk)' : ''}</option>)}
            </select>
          </label>
          <Field label="Bodemlaag na laatste gift" unit="dagen mest" value={manure.residueDays} onChange={(v) => setManure({ ...manure, residueDays: Math.max(v || 0, 0) })} step={7} />
          {climateOn(c.stal) && (
            <>
              <label className="field check" title="Een dunne mestlaag na het uitrijden volgt de stal sneller, een volle kelder trager">
                <input type="checkbox" checked={c.stal.pitHeightTau ?? true} onChange={(e) => setC({ ...c, stal: { ...c.stal, pitHeightTau: e.target.checked } })} />
                <span>Mesttemperatuur afhankelijk van de mesthoogte</span>
              </label>
              {(c.stal.pitHeightTau ?? true) && (
                <Field label="Deel τ dat met de hoogte schaalt" unit="0–1" value={c.stal.climate?.pitHeightShare ?? 0.5}
                  onChange={(v) => setC({ ...c, stal: { ...c.stal, climate: { ...c.stal.climate!, pitHeightShare: Math.min(Math.max(v || 0, 0), 1) } } })} step={0.25} />
              )}
            </>
          )}
          <p className="small muted">
            {APPLICATION_RULES[manure.count].map((a) => `${a.label} ${(100 * a.share).toFixed(0)} %`).join(' · ')} van de jaarproductie.
            Op de startdag zit de bodemlaag plus de mest sinds de laatste gift in de kelder.
          </p>
        </>
      ) : (
        <label className="field"><span>Leegpompen <em>[modeldag:fractie, …]</em></span>
          <input value={emptyStr} onChange={(e) => setEmptyStr(e.target.value)} />
        </label>
      )}
      <h3>Opslag buiten</h3>
      <label className="field check" title="Mestsilo of mestbassin tussen kelder en uitrijden (M12): de kelder wordt regelmatig overgepompt, de giften komen uit de opslag">
        <input type="checkbox" checked={storage.on} onChange={(e) => setStorage({ ...storage, on: e.target.checked })} />
        <span>Mest buiten opslaan (silo of bassin)</span>
      </label>
      {storage.on && (
        <>
          <div className="row2">
            <Field label="Overpompen elke" unit="dagen" value={storage.transferEveryDays} onChange={(v) => setStorage({ ...storage, transferEveryDays: Math.min(Math.max(Math.round(v || 1), 1), 180) })} step={7} />
            <Field label="Bodemlaag kelder" unit="dagen mest" value={storage.residueDays} onChange={(v) => setStorage({ ...storage, residueDays: Math.max(v || 0, 0) })} step={1} />
          </div>
          <div className="row2">
            <Field label="Mestoppervlak opslag" unit="m²" value={Math.round(storage.area_m2 ?? defaultStorageArea_m2(c.kelder, c.grazing))}
              onChange={(v) => setStorage({ ...storage, area_m2: Math.max(v || 0, 0) })} step={25} />
            <label className="field"><span>Afdekking</span>
              <select value={storage.cover} onChange={(e) => setStorage({ ...storage, cover: e.target.value as StorageCover })}>
                {(Object.keys(STORAGE_COVERS) as StorageCover[]).map((k) => <option key={k} value={k}>{STORAGE_COVERS[k].label} (−{(100 * coverReduction(k, c.field?.pig)).toFixed(0)} %)</option>)}
              </select>
            </label>
          </div>
          {storage.cover === 'open' && !c.field?.pig && (() => {
            const cr = storage.crust ?? CRUST_DEFAULTS
            const dm = c.field?.dm_pct ?? cr.dm_pct
            return (
              <>
                <label className="field check" title="Kupper et al. 2020 (§4.2.4): vezelrijke rundveedrijfmest vormt boven ~2 % droge stof een drijflaag die de NH₃-emissie verlaagt">
                  <input type="checkbox" checked={cr.on} onChange={(e) => setStorage({ ...storage, crust: { ...cr, on: e.target.checked } })} />
                  <span>Natuurlijke korst (rundveedrijfmest)</span>
                </label>
                {cr.on && (
                  <>
                    <label className="field check" title="Aanvoer onder het mestoppervlak spaart de korst (Kupper et al. 2020); aanvoer bovenop breekt hem">
                      <input type="checkbox" checked={cr.fillBelowSurface} onChange={(e) => setStorage({ ...storage, crust: { ...cr, fillBelowSurface: e.target.checked } })} />
                      <span>Overpompen onder het oppervlak</span>
                    </label>
                    <p className="small muted">
                      Droge stof {dm} % (zie uitrijden) → maximale korstbedekking {(100 * crustMax(dm)).toFixed(0)} %. Volledige korst: −{(100 * cr.maxReduction).toFixed(0)} %
                      (aanname: als een drijflaag van stro); opbouw in ~{cr.formation_days} dagen; mixen vóór elke gift breekt de korst.
                    </p>
                  </>
                )}
              </>
            )
          })()}
          {storage.area_m2 !== undefined && <button className="link" onClick={() => setStorage({ ...storage, area_m2: undefined })}>Standaardmaat (6 maanden mest, 4 m hoog)</button>}
          <p className="small muted">
            Emissie met het tweefilmmodel bij de buitentemperatuur (mest volgt de lucht met τ = {storage.tauT_days} d) en de wind op het mestoppervlak
            ({storage.windFactor} × wind op 10 m), × (1 − reductie door de afdekking: {STORAGE_COVERS[storage.cover].basis}); pH aan het oppervlak = bulk-pH.
            {manure.mode === 'regel' ? ' De giften komen met de volumes van de rekenregel uit de opslag.' : ' Handmatig: dag:fractie geldt voor de opslag.'}
          </p>
        </>
      )}
      <h3>Maatregelen</h3>
      {MEASURES.map((m) => {
        const ok = measureApplies(m, c)
        return (
          <label className="field check" key={m.id} style={ok ? undefined : { opacity: 0.5 }}
            title={ok ? `${m.how}. ${m.measured ? 'Gemeten: ' + m.measured + '. ' : ''}Bron: ${m.source}` : 'Niet van toepassing: dit staltype heeft geen urineplassen op de vloer of geen mestkelder'}>
            <input type="checkbox" checked={ok && measures.includes(m.id)} disabled={!ok}
              onChange={(e) => setMeasures(e.target.checked ? [...measures, m.id] : measures.filter((x) => x !== m.id))} />
            <span>{m.label}{ok ? '' : ' (n.v.t.)'}</span>
          </label>
        )
      })}
      <button className="link" onClick={runCompare} disabled={comparing}>{comparing ? 'Bezig met vergelijken…' : 'Vergelijk de maatregelen afzonderlijk'}</button>
      <h3>Verspreiding</h3>
      <label className="field"><span>Rekenwijze</span>
        <select value={dispersion} onChange={(e) => setDispersion(e.target.value as Dispersion)}>
          <option value="windroos">Jaargemiddelde met windroos (zoals OPS)</option>
          <option value="richting">Eén windrichting en stabiliteitsklasse (worst case)</option>
        </select>
      </label>
      {roseMode ? (
        <>
          <label className="field"><span>Windroos</span>
            <select value={sf.wind.src === 'knmi' ? `knmi:${sf.wind.station}` : 'nl'} onChange={(e) => {
              const v = e.target.value
              setShared({ wind: v === 'nl' ? { ...sf.wind, src: 'nl' } : { ...sf.wind, src: 'knmi', station: v.slice(5) } })
            }}>
              {stationOptions(sf.rd).map(([k, v]) => <option key={k} value={`knmi:${k}`}>KNMI {v}</option>)}
              <option value="nl">Indicatief Nederland (geen meetdata)</option>
            </select>
          </label>
          {sf.wind.src === 'knmi' && (
            <label className="field"><span>Jaar</span>
              <select value={sf.wind.year} onChange={(e) => setShared({ wind: { ...sf.wind, year: e.target.value } })}>
                <option value="alle">Gemiddeld 2021–2025</option>
                {['2021', '2022', '2023', '2024', '2025'].map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
          )}
          <p className="small muted">Zelfde windroos als op het tabblad Jaargemiddelde (gedeeld bedrijf). Standaard het KNMI-station dat het dichtst bij de stal ligt; de ligging (RD) stel je in op Jaargemiddelde. {wind.error ?? ''}</p>
        </>
      ) : (<>
      <label className="field"><span>Stabiliteitsklasse</span>
        <select value={c.plume.stability} onChange={(e) => setC({ ...c, plume: { ...c.plume, stability: e.target.value as Stability } })}>
          {['A', 'B', 'C', 'D', 'E', 'F'].map((s) => <option key={s}>{s}</option>)}
        </select>
      </label>
      {r?.plumeWind ? (
        <div className="field">
          <span>Windsnelheid <em>[m/s]</em></span>
          <p className="small" title="Concentratie ∝ 1/u: daarom het harmonische gemiddelde over de periode, omgerekend van 10 m naar bronhoogte (logaritmisch profiel, z₀ = 0,1 m)">
            <strong>{r.plumeWind.u_m_s.toFixed(1)}</strong> op {r.plumeWind.z_m} m, uit de KNMI-reeks: gemiddeld {r.plumeWind.u10_mean.toFixed(1)} m/s op 10 m,
            harmonisch {r.plumeWind.u10_harmonic.toFixed(1)}, naar bronhoogte omgerekend.
          </p>
        </div>
      ) : (
        <Field label="Windsnelheid op bronhoogte" unit="m/s" value={c.plume.u_m_s} onChange={setP('u_m_s')} step={0.5} min={0.5} />
      )}
      </>)}
      <div className="row2">
        <Field label="Breedte stal" unit="m" value={c.plume.buildingWidth_m} onChange={setP('buildingWidth_m')} step={5} />
        <Field label="Hoogte stal" unit="m" value={c.plume.buildingHeight_m} onChange={setP('buildingHeight_m')} step={1} />
      </div>
      <BackgroundControl on={bgOn} setOn={setBgOn} value={c.plume.background_ug_m3} setValue={setP('background_ug_m3')}
        compensation={c.plume.compensation} setCompensation={(cp) => setC({ ...c, plume: { ...c.plume, compensation: cp } })}
        wet={c.plume.wet} setWet={(w) => setC({ ...c, plume: { ...c.plume, wet: w } })} />
      <AxisScaleSelect value={scale} onChange={setScale} label="Assen verspreidingsgrafieken" />
      <h3>Gebied voor de depositie</h3>
      <AreaInputs value={area} onChange={setArea} xLabel="Middelpunt x (benedenwinds)" yLabel="Middelpunt y (dwarswinds)" />
      <button className="link" onClick={() => setArea(farmCircle(farm.area_ha))}>Cirkel = bedrijfsoppervlak ({farm.area_ha} ha) rond de stal</button>
    </aside>
  )

  if (!r || !r.success) {
    return <div className="page">{inputs}<section className="results"><p className="error">{built.error ?? r?.message}</p></section></div>
  }

  const f = r.nFlows
  const year: ChainYear | null = periodIsYear ? r : yearTask.data?.success ? yearTask.data : null
  // stalemissie per dierplaats over een heel jaar voor Verspreiding en Jaargemiddelde (T2/T3)
  const setKeten = shared.setKeten
  const efYear = year?.E_kgNH3_per_animal_year
  const yearBusy = !periodIsYear && yearTask.busy
  useEffect(() => {
    if (efYear === undefined || !Number.isFinite(efYear) || yearBusy) return
    setKeten({ ef_kgNH3_per_dp_yr: efYear, animalId, ravCode, nAnimals: c.kelder.n_animals, yearly: true })
  }, [efYear, yearBusy, animalId, ravCode, c.kelder.n_animals, setKeten])
  const [sankeyMode, setSankeyMode] = [sankeyYear, setSankeyYear]
  const sankeyOf = (fl: ChainYear['nFlows']) => {
    const st = fl.storageInitial + fl.storageEmission + fl.storageFinal > 0
    // zonder opslag gaat het uitrijden uit 'Afgevoerd' (6); met opslag uit 'Opslag buiten' (14)
    const from = st ? 14 : 6
    const links: [number, number, number][] = [
      [0, 3, fl.initialPit], [1, 2, fl.floorEmission], [1, 3, fl.excreted - fl.floorEmission], [2, 4, fl.floorEmission],
      [3, 5, fl.pitEmission], [3, 6, fl.removed], [3, 7, fl.finalPit],
      ...(fl.excretedPasture > 0.5 ? [[9, 13, fl.pastureEmission], [9, 8, fl.excretedPasture - fl.pastureEmission]] as [number, number, number][] : []),
      ...(fl.scrubbed > 0 ? [[4, 10, fl.scrubbed * fl.floorEmission / (fl.floorEmission + fl.pitEmission)], [5, 10, fl.scrubbed * fl.pitEmission / (fl.floorEmission + fl.pitEmission)]] as [number, number, number][] : []),
      ...(st ? [[6, 14, fl.removed], [17, 14, fl.storageInitial], [14, 15, fl.storageEmission], [14, 16, fl.storageFinal]] as [number, number, number][] : []),
      ...(fl.fieldEmission > 0 ? [[from, 11, fl.fieldEmission]] as [number, number, number][] : []),
      ...(st || fl.fieldEmission > 0 ? [[from, 12, fl.toField - fl.fieldEmission]] as [number, number, number][] : []),
    ]
    return {
      type: 'sankey' as const,
      orientation: 'h' as const,
      valueformat: '.0f',
      valuesuffix: ' kg N',
      textfont: { color: '#e2e8f0', size: 11, family: 'IBM Plex Sans, sans-serif' },
      node: {
        line: { color: '#2a3548', width: 1 },
        label: ['Kelder bij start', 'Uitgescheiden in stal', 'Vloer', 'Mestkelder', 'Emissie vloer', 'Emissie kelder', st ? 'Overgepompt' : 'Afgevoerd (aanwending)', 'In kelder bij eind', 'In de wei (bodem en gras)', 'Uitgescheiden in de wei', 'Afgevangen in luchtwasser', 'Emissie bij uitrijden', 'Naar het land', 'Emissie in de wei',
          'Opslag buiten', 'Emissie opslag', 'In opslag bij eind', 'Opslag bij start'],
        color: ['#4a5a70', '#00d4aa', '#c58b2a', '#7a8a9e', '#d0562b', '#e07b4f', '#3f7fbf', '#4a5a70', '#5a8f3f', '#8fbf5a', '#4facfe', '#ff6b35', '#5a8f3f', '#f0a060',
          '#6a7f9a', '#e8913f', '#4a5a70', '#4a5a70'],
        pad: 18,
      },
      link: {
        source: links.map((l) => l[0]),
        target: links.map((l) => l[1]),
        value: links.map((l) => Math.max(l[2], 0)),
        color: 'rgba(122,138,158,0.22)',
      },
    }
  }
  const showYearSankey = sankeyMode && !!year
  const sankey = sankeyOf(showYearSankey ? year!.nFlows : f)

  return (
    <div className="page">
      {inputs}
      <section className="results">
        {!r.converged && <p className="error small">Let op: de koppeling kelder ↔ stal is niet geconvergeerd. {r.message}. De uitkomsten kunnen tot ongeveer die relatieve fout afwijken.</p>}
        <ExportBar
          name="keten-dagwaarden"
          title="StalEmissies 2026 — keten kelder → stal → omgeving"
          columns={() => [
            { name: 'dag', values: r.days },
            { name: 'E_vloer_kgNH3_dag', values: r.E_floor_kg },
            { name: 'E_kelder_kgNH3_dag', values: r.E_pit_kg },
            { name: 'E_totaal_kgNH3_dag', values: r.E_total_kg },
            { name: 'E_cumulatief_kgNH3', values: cumsum(r.E_total_kg) },
            { name: 'stallucht_ppm', values: r.stal.map((d) => d.C_barn_ppm) },
            { name: 'T_C', values: built.series?.T_C ?? [] },
            { name: 'pH_kelder', values: built.series?.pH ?? [] },
          ]}
          summary={[
            ['Stalemissie', `${r.E_kgNH3_per_animal_year.toFixed(1)} kg NH₃/dier/jaar`],
            ['Diersoort', animalId], ['Rav-stalsysteem', ravCode], ['Effect emissiearme vloer', ravMode === 'praktijk' ? 'praktijk (WLR 1286)' : 'Rav-ontwerp'], ['Aantal dierplaatsen', String(c.kelder.n_animals)],
            ['Vloermodel', c.stal.floorModel === 'urineplas' ? 'dynamische urineplassen' : 'vast nat oppervlak'],
            ['pH vloer / luchtsnelheid', `${c.stal.floor.pH} / ${c.stal.floor.airVelocity_m_s} m/s`],
            ['Ventilatie', climateOn(c.stal) ? `klimaatmodel (${c.stal.climate!.mode}), ${c.stal.climate!.Qmin_m3_h}–${c.stal.climate!.Qmax_m3_h} m³/h per dier` : `${c.stal.ventilation_m3_per_h_per_animal} m³/h per dier`],
            ['Weiden', c.grazing?.on ? `dag ${c.grazing.startDay}–${c.grazing.endDay}, ${c.grazing.hoursPerDay} h/dag` : 'nee'],
            ['Maatregelen', measures.length ? MEASURES.filter((m) => measures.includes(m.id)).map((m) => m.label).join('; ') : 'geen'],
            ['Uitrijden', c.field?.on ? `${APP_METHOD_LABELS[c.field.method]}, ${c.field.dm_pct} % ds; emissie ${(f.fieldEmission * MW.NH3 / MW.N).toFixed(0)} kg NH₃ (ALFAM2)` : 'niet berekend'],
            ['Mestafgiftes', manure.mode === 'regel' ? `${manure.count} giften per jaar (rekenregel), bodemlaag ${manure.residueDays} dagen` : emptyStr],
            ['Meteo pluim', roseMode ? `windroos: ${wind.stats?.source ?? '—'}` : `klasse ${c.plume.stability}, ${r.plumeWind ? `${r.plumeWind.u_m_s.toFixed(1)} m/s (KNMI)` : `${c.plume.u_m_s} m/s`}`],
          ]}
        />
        {(() => {
          const nD = r.days.length
          const n = c.kelder.n_animals
          const Estal = sum(r.E_total_kg)
          const Efloor = sum(r.E_floor_kg)
          const Epit = sum(r.E_pit_kg)
          const Efield = (f.fieldEmission * MW.NH3) / MW.N
          const EstalN = (Estal * MW.N) / MW.NH3
          const fieldTAN = sum(r.field.map((x) => x.tan_kgN))
          const ppm = r.stal.map((d) => d.C_barn_ppm)
          const dep250 = r.plume.deposition_molN_ha_yr(250, 0)
          const period = r.days.length < 360 ? `${nD} dagen` : 'jaar'
          const wx = knmiOn && built.series?.date0
            ? `KNMI ${KNMI_STATIONS[station]?.name ?? station}, ${built.series.date0} t/m ${addDays(built.series.date0, nD - 1)}`
            : 'gemiddeld jaar (seizoensprofiel)'
          return (
            <>
              {(() => {
                if (!year) return <><h3 className="tiles-title">Heel jaar</h3><p className="small muted">{yearTask.error ?? 'Jaar wordt berekend…'}</p></>
                const y = year.nFlows
                const yStal = sum(year.E_total_kg)
                const yStalN = (yStal * MW.N) / MW.NH3
                const yField = (y.fieldEmission * MW.NH3) / MW.N
                const yWei = (y.pastureEmission * MW.NH3) / MW.N
                const yStore = (y.storageEmission * MW.NH3) / MW.N
                const yTot = yStal + yStore + yField + yWei
                const yExcr = y.excreted + y.excretedPasture
                const yFieldTAN = sum(year.field.map((x) => x.tan_kgN))
                const toLand = y.toField - y.fieldEmission
                const grazeH = c.grazing?.on ? sum(year.days.map((d) => 24 * (1 - houseFraction(d, c.grazing)))) : 0
                const start = knmiOn && built.series?.date0 ? built.series.date0 : `dag ${Math.round(spec.startDay)}`
                const milkT = (n * farm.milk_kg_per_cow_year) / 1000
                return (
                  <>
                    {/* K2: kerngetallen bovenaan; de groepen eronder zijn in te klappen */}
                    <h3 className="tiles-title">Kerngetallen bedrijf (heel jaar){yearTask.busy ? ' · bijwerken…' : ''}</h3>
                    <div className="metrics tiles-key">
                      <Metric label="Totaal bedrijf" value={`${sig(yTot)} kg NH₃/jaar`} unit={`${sig(yTot / n)} kg NH₃ per dierplaats · ${sig(yTot / farm.area_ha)} per ha`} />
                      <Metric label="Stal per dierplaats" value={`${year.E_kgNH3_per_animal_year.toFixed(1)} kg NH₃`} unit={`per jaar · ${ravFactor(ravCode) !== undefined ? `Rav ${ravCode}: ${ravFactor(ravCode)} kg` : ravCode}`} />
                      <Metric label="NH₃-verlies / N-excretie" value={`${(100 * (yStalN + y.storageEmission + y.fieldEmission + y.pastureEmission) / Math.max(yExcr, 1e-9)).toFixed(1)} %`} unit={`van ${sig(yExcr)} kg N excretie`} />
                      {areaDep && (
                        <Metric label={`Depositie stal op eigen land (${sig(areaDep.stal.area_ha)} ha)`} value={`${sig(areaDep.stal.total_kgN_yr)} kg N/jaar`}
                          unit={`${areaDep.stal.fractionOfEmission !== undefined ? `${(100 * areaDep.stal.fractionOfEmission).toFixed(1)} % van de stalemissie · ` : ''}gemiddeld ${sig(molN_to_kgN(areaDep.stal.mean_molN_ha_yr))} kg N/ha · ${roseMode ? 'windroos' : 'één windrichting'}`} />
                      )}
                      {areaDep?.total && (
                        <Metric label="Depositie op eigen land incl. achtergrond" value={`${sig(areaDep.total.total_kgN_yr)} kg N/jaar`} unit={`gemiddeld ${sig(molN_to_kgN(areaDep.total.mean_molN_ha_yr))} kg N/ha/jaar`} />
                      )}
                    </div>
                    <details open className="tile-group">
                    <summary className="tiles-title">Heel jaar (365 dagen vanaf {start}){yearTask.busy ? ' · bijwerken…' : ''}</summary>
                    <div className="metrics">
                      <Metric label="Stal per dierplaats" value={year.E_kgNH3_per_animal_year.toFixed(1)} unit="kg NH₃/dierplaats/jaar" />
                      <Metric label="Stal, hele bedrijf" value={`${sig(yStal)} kg NH₃`} unit={`${sig(yStalN)} kg N per jaar`} />
                      <Metric label={c.grazing?.on ? `Wei (${Math.round(grazeH)} uur buiten)` : 'Wei'} value={c.grazing?.on ? `${sig(yWei)} kg NH₃` : '–'}
                        unit={c.grazing?.on ? `${(100 * (c.grazing.pastureEF_TAN ?? PASTURE_EF_TAN)).toFixed(1)} % van de TAN in de wei · ${sig(y.excretedPasture)} kg N uitgescheiden` : 'geen weidegang'} />
                      <Metric label={`Uitrijden (${year.field.length} gift${year.field.length === 1 ? '' : 'en'})`} value={c.field?.on ? `${sig(yField)} kg NH₃` : '–'}
                        unit={c.field?.on ? `${(100 * y.fieldEmission / Math.max(yFieldTAN, 1e-9)).toFixed(0)} % van de TAN · ALFAM2` : 'niet berekend'} />
                      {storage.on && (
                        <Metric label="Opslag buiten" value={`${sig(yStore)} kg NH₃`}
                          unit={`${(100 * y.storageEmission / Math.max(y.storageInitial + y.removed, 1e-9)).toFixed(1)} % van de N die erin gaat · ${STORAGE_COVERS[storage.cover].label.toLowerCase()}${crustActive({ ...storage, pig: !!c.field?.pig }) && Number.isFinite(year.storageCrustMean) ? ` · korst gem. ${(100 * year.storageCrustMean).toFixed(0)} %` : ''}`} />
                      )}
                      <Metric label={storage.on ? 'Totaal bedrijf (stal + opslag + wei + uitrijden)' : 'Totaal bedrijf (stal + wei + uitrijden)'} value={`${sig(yTot)} kg NH₃`} unit={`${sig(yTot / n)} kg NH₃ per dierplaats per jaar`} />
                      <Metric label="Per hectare" value={`${sig(yTot / farm.area_ha)} kg NH₃`} unit={`per ha per jaar · waarvan stal ${sig(yStal / farm.area_ha)}`} />
                      {animalId === 'melkkoe' && milkT > 0 && (
                        <Metric label="Per ton melk" value={`${sig((1000 * yTot) / milkT)} g NH₃`} unit={`waarvan stal ${sig((1000 * yStal) / milkT)} g · ${farm.milk_kg_per_cow_year} kg/koe/jaar`} />
                      )}
                      <Metric label="N-excretie" value={`${sig(yExcr)} kg N`} unit={`${sig(yExcr / n)} kg N/dierplaats · ${(100 * y.excretedPasture / Math.max(yExcr, 1e-9)).toFixed(0)} % in de wei`} />
                      <Metric label="NH₃-verlies / N-excretie" value={`${(100 * (yStalN + y.storageEmission + y.fieldEmission + y.pastureEmission) / Math.max(yExcr, 1e-9)).toFixed(1)} %`}
                        unit={`stal ${(100 * yStalN / yExcr).toFixed(1)}${storage.on ? ` · opslag ${(100 * y.storageEmission / yExcr).toFixed(1)}` : ''} · wei ${(100 * y.pastureEmission / yExcr).toFixed(1)} · uitrijden ${(100 * y.fieldEmission / yExcr).toFixed(1)} %`} />
                      <Metric label="Mest-N naar het land" value={`${sig(toLand / farm.area_ha)} kg N/ha`} unit={`${sig(toLand)} kg N uit de ${storage.on ? 'opslag' : 'kelder'}, na emissie bij uitrijden${y.excretedPasture > 0.5 ? ` · plus ${sig((y.excretedPasture - y.pastureEmission) / farm.area_ha)} kg N/ha in de wei` : ''}`} />
                    </div>
                    </details>
                    {/* K3: vergelijking per post met NEMA (factor × N-stroom van het model) en de Rav */}
                    <details open className="tile-group">
                    <summary className="tiles-title">Vergelijking met Rav en NEMA (heel jaar)</summary>
                    {animalId !== 'melkkoe' ? <p className="small muted">De NEMA-vergelijking is uitgewerkt voor melkvee (melk- en kalfkoeien).</p> : (() => {
                      const k = c.kelder
                      const tanShare = (k.tan_in + k.urea_in) / Math.max(k.tan_in + k.urea_in + k.orgN_in, 1e-9)
                      const efWei = c.grazing?.pastureEF_TAN ?? PASTURE_EF_TAN
                      const rows = compareWithNema({
                        n, rav_kg: ravFactor(ravCode),
                        grazing: { on: !!c.grazing?.on, hoursPerDay: c.grazing?.hoursPerDay ?? 0 },
                        stal_kgNH3: yStal, stalTAN_kgN: y.excreted * tanShare,
                        storage: { on: storage.on, cover: storage.cover, inN_kgN: y.storageInitial + y.removed, emission_kgN: y.storageEmission },
                        field: { on: !!c.field?.on, method: c.field?.method ?? 'os', tan_kgN: yFieldTAN, emission_kgN: y.fieldEmission },
                        pasture: { tan_kgN: efWei > 0 ? y.pastureEmission / efWei : 0, emission_kgN: y.pastureEmission },
                      })
                      const tot = (key: 'model_kgNH3' | 'nema_kgNH3') => rows.reduce((q, r) => q + (Number.isFinite(r[key]) ? r[key] : 0), 0)
                      const dPct = (a: number, b: number) => (b > 0 ? `${a >= b ? '+' : '−'}${Math.abs((100 * (a - b)) / b).toFixed(0)} %` : '–')
                      const f1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '–')
                      return (
                        <>
                          <table className="table">
                            <thead><tr><th>Post</th><th>Model</th><th>NEMA</th><th>Eenheid</th><th>Model kg NH₃</th><th>NEMA kg NH₃</th><th>Model t.o.v. NEMA</th><th>Rav kg NH₃</th></tr></thead>
                            <tbody>
                              {rows.map((r) => (
                                <tr key={r.post}>
                                  <td>{r.post}</td>
                                  <td>{f1(r.modelFactor)}</td>
                                  <td title={r.nemaNote}>{f1(r.nemaFactor)}</td>
                                  <td className="small">{r.unit}<br /><span className="muted">{r.nemaNote}</span></td>
                                  <td>{sig(r.model_kgNH3)}</td>
                                  <td>{sig(r.nema_kgNH3)}</td>
                                  <td style={{ color: Math.abs(r.model_kgNH3 - r.nema_kgNH3) > 0.3 * r.nema_kgNH3 ? '#ff6b35' : Math.abs(r.model_kgNH3 - r.nema_kgNH3) > 0.15 * r.nema_kgNH3 ? '#f59e0b' : '#00d4aa' }}>{dPct(r.model_kgNH3, r.nema_kgNH3)}</td>
                                  <td>{Number.isFinite(r.rav_kgNH3) ? sig(r.rav_kgNH3) : '–'}</td>
                                </tr>
                              ))}
                              <tr>
                                <td><b>Totaal bedrijf</b></td><td /><td /><td className="small">kg NH₃/jaar</td>
                                <td><b>{sig(tot('model_kgNH3'))}</b></td><td><b>{sig(tot('nema_kgNH3'))}</b></td>
                                <td>{dPct(tot('model_kgNH3'), tot('nema_kgNH3'))}</td><td className="small muted">alleen stal</td>
                              </tr>
                            </tbody>
                          </table>
                          <p className="note">
                            NEMA-factoren uit {NEMA.bron}, toegepast op de N-stromen van het model (zelfde excretie, opslag en giften), zodat alleen
                            het verschil in emissiefactor overblijft. NEMA rekent emissiearme melkveestallen als A 1.100; de Rav geeft alleen de
                            stal en houdt geen rekening met weidegang. {!storage.on && 'Opslag buiten staat uit: de mest gaat in het model rechtstreeks van de kelder naar het land. '}
                            De weidefactor van het model is standaard gelijk aan die van NEMA.
                          </p>
                        </>
                      )
                    })()}
                    </details>
                  </>
                )
              })()}
              <details open className="tile-group">
              <summary className="tiles-title">Stal, gekozen periode ({period})</summary>
              <div className="metrics">
                <Metric label={nD < 360 ? `Per dierplaats (${nD} dagen, naar jaar)` : 'Per dierplaats'} value={r.E_kgNH3_per_animal_year.toFixed(r.E_kgNH3_per_animal_year < 1 ? 3 : 1)} unit="kg NH₃/dierplaats/jaar" />
                <Metric label="Per dierplaats per dag" value={sig((1000 * Estal) / n / nD)} unit="g NH₃/dierplaats/dag" />
                <Metric label={`Hele stal, ${period}`} value={`${sig(Estal)} kg NH₃`} unit={`${sig(EstalN)} kg N`} />
                <Metric label="Vloer / kelder" value={`${(100 * Efloor / (Efloor + Epit)).toFixed(0)} / ${(100 * Epit / (Efloor + Epit)).toFixed(0)} %`} unit={`${sig(Efloor)} / ${sig(Epit)} kg NH₃`} />
                <Metric label="Emissie / in stal uitgescheiden N" value={`${((100 * (f.floorEmission + f.pitEmission)) / f.excreted).toFixed(1)} %`} unit={`van ${sig(f.excreted)} kg N`} />
                {r.field.length > 0 && (
                  <Metric label={`Uitrijden in deze periode (${r.field.length} gift${r.field.length > 1 ? 'en' : ''})`} value={`${sig(Efield)} kg NH₃`} unit={`${(100 * f.fieldEmission / Math.max(fieldTAN, 1e-9)).toFixed(0)} % van de TAN · ALFAM2`} />
                )}
                {f.scrubbed > 0 && <Metric label="Afgevangen in luchtwasser" value={`${sig((f.scrubbed * MW.NH3) / MW.N)} kg NH₃`} unit={`${sig(f.scrubbed)} kg N`} />}
              </div>
              </details>
              <details open className="tile-group">
              <summary className="tiles-title">Stal en kelder</summary>
              <div className="metrics">
                <Metric label="Buitentemperatuur" value={`${mean(r.climate.T_out_C).toFixed(1)} °C`} unit={wx} />
                {climateOn(c.stal) && <Metric label="Staltemperatuur" value={`${mean(r.climate.T_air_C).toFixed(1)} °C`} unit={`min ${Math.min(...r.climate.T_air_C).toFixed(1)} · max ${Math.max(...r.climate.T_air_C).toFixed(1)} °C`} />}
                <Metric label="Keldermesttemperatuur" value={`${mean(r.climate.T_pit_C).toFixed(1)} °C`} unit={`min ${Math.min(...r.climate.T_pit_C.filter(Number.isFinite)).toFixed(1)} · max ${Math.max(...r.climate.T_pit_C.filter(Number.isFinite)).toFixed(1)} °C`} />
                <Metric label="Ventilatie" value={`${sig(mean(r.climate.Q_m3_h))} m³/h`} unit="per dierplaats, gemiddeld" />
                <Metric label="NH₃ in de stallucht" value={`${mean(ppm).toFixed(2)} ppm`} unit={`max ${Math.max(...ppm).toFixed(2)} ppm`} />
              </div>
              </details>
              <details open className="tile-group">
              <summary className="tiles-title">Verspreiding en depositie ({roseMode ? `jaargemiddelde met windroos; stalemissie ${Number.isFinite(Qyear) ? 'heel jaar' : 'gekozen periode'}` : `één windrichting, klasse ${c.plume.stability}; gemiddelde stalemissie in de gekozen periode`})</summary>
              <p className="small muted" style={{ margin: '0 0 6px' }}>Zelfde bedrijf verder doorrekenen: <TabLink to="jaar">jaargemiddelde in detail (kaart, receptor) →</TabLink> · <TabLink to="pluim">één windrichting in detail →</TabLink> · <TabLink to="stal">stal in detail →</TabLink></p>
              {roseMode ? (
                !ap || !rose ? <p className="small muted">{wind.error ?? 'Windroos wordt berekend…'}</p> : (
                  <div className="metrics">
                    <Metric label="Bronsterkte (jaargemiddeld)" value={`${(Number.isFinite(Qyear) ? Qyear : r.Q_mean_g_s).toFixed(4)} g NH₃/s`} unit={`= ${sig(emission_gNH3_s_to_molN_yr(Number.isFinite(Qyear) ? Qyear : r.Q_mean_g_s) * MW.N / 1000)} kg N/jaar`} />
                    <Metric label="Windroos" value={`${wind.stats?.nSectors ?? ''} sectoren`} unit={wind.stats?.source ?? ''} />
                    <Metric label={`Max. op 250 m, richting ${rose.dirDeg}°`} value={`${ap.concentration_ug_m3(250 * rose.ux, 250 * rose.uy, 1.5, bgOn).toFixed(2)} µg/m³`} unit={`z = 1,5 m${bgOn ? ', incl. achtergrond' : ', bijdrage stal'}`} />
                    <Metric label="Depositie stal hoofdrichting" value={`${sig(ap.deposition_molN_ha_yr(250 * rose.ux, 250 * rose.uy))} / ${sig(ap.deposition_molN_ha_yr(500 * rose.ux, 500 * rose.uy))}`} unit="mol N/ha/jaar op 250 / 500 m" />
                    <Metric label="Stalemissie gedeponeerd < 1 km / < 3 km" value={`${(100 * rose.f1).toFixed(1)} / ${(100 * rose.f3).toFixed(1)}`} unit="% van de stalemissie" />
                    <Metric label="v_d jaargemiddeld" value={`${(ap.vd_m_s * 100).toFixed(2)} cm/s`} unit="frequentiegewogen over sectoren en klassen" />
                  </div>
                )
              ) : (
              <div className="metrics">
                <Metric label="Bronsterkte pluim" value={`${r.Q_mean_g_s.toFixed(4)} g NH₃/s`} unit={`= ${sig(emission_gNH3_s_to_molN_yr(r.Q_mean_g_s) * MW.N / 1000)} kg N/jaar`} />
                <Metric label="Wind pluim" value={`${(r.plumeWind?.u_m_s ?? c.plume.u_m_s).toFixed(1)} m/s`} unit={r.plumeWind ? `op ${r.plumeWind.z_m} m, uit KNMI` : 'invoer'} />
                <Metric label="Concentratie op 250 m" value={`${r.plume.concentration_ug_m3(250, 0, 1.5, bgOn).toFixed(1)} µg/m³`} unit={`z = 1,5 m${bgOn ? ', incl. achtergrond' : ''}`} />
                <Metric label="Depositie op 250 m" value={`${sig(dep250)} mol N`} unit={`${sig((dep250 * MW.N) / 1000)} kg N per ha per jaar`} />
              </div>
              )}
              </details>
              {areaDep && (
                <details open className="tile-group">
                  <summary className="tiles-title">Depositie over het gebied ({dispLabel}) · stalemissie {areaDep.yearly ? 'heel jaar' : `gekozen periode${yearTask.busy ? ' (jaar wordt berekend…)' : ''}`}</summary>
                  <AreaMetrics stal={areaDep.stal} total={areaDep.total} />
                </details>
              )}
            </>
          )
        })()}
        {other && rB?.success && (() => {
          const fB = rB.nFlows
          const rows: [string, string, number, number, number][] = [
            ['Stalemissie', 'kg NH₃/dier/jaar', r.E_kgNH3_per_animal_year, rB.E_kgNH3_per_animal_year, 1],
            ['Totaal over de periode', 'kg NH₃', r.E_total_kg.reduce((a, b) => a + b, 0), rB.E_total_kg.reduce((a, b) => a + b, 0), 0],
            ['Waarvan vloer', 'kg NH₃', r.E_floor_kg.reduce((a, b) => a + b, 0), rB.E_floor_kg.reduce((a, b) => a + b, 0), 0],
            ['Waarvan kelder', 'kg NH₃', r.E_pit_kg.reduce((a, b) => a + b, 0), rB.E_pit_kg.reduce((a, b) => a + b, 0), 0],
            ['Emissie / uitgescheiden N in stal', '%', (100 * (f.floorEmission + f.pitEmission)) / f.excreted, (100 * (fB.floorEmission + fB.pitEmission)) / fB.excreted, 1],
            ['Gemiddelde stallucht', 'ppm', r.stal.reduce((a, d) => a + d.C_barn_ppm, 0) / r.stal.length, rB.stal.reduce((a, d) => a + d.C_barn_ppm, 0) / rB.stal.length, 2],
            ['Concentratie op 250 m', 'µg/m³', r.plume.concentration_ug_m3(250, 0, 1.5, false), rB.plume.concentration_ug_m3(250, 0, 1.5, false), 1],
            ['Depositie op 250 m', 'kg N/ha/jaar', (r.plume.deposition_molN_ha_yr(250, 0) * MW.N) / 1000, (rB.plume.deposition_molN_ha_yr(250, 0) * MW.N) / 1000, 2],
          ]
          return (
            <>
              <h3>Huidige invoer vergeleken met scenario '{other.name}' <button className="link" onClick={() => setOther(null)}>sluiten</button></h3>
              <table className="table">
                <thead><tr><th>Grootheid</th><th>Eenheid</th><th>Huidig</th><th>{other.name}</th><th>Scenario t.o.v. huidig</th></tr></thead>
                <tbody>
                  {rows.map(([l, u, a, b, d]) => (
                    <tr key={l}><td>{l}</td><td className="small">{u}</td><td>{a.toFixed(d)}</td><td>{b.toFixed(d)}</td>
                      <td>{a !== 0 ? `${b - a >= 0 ? '+' : ''}${(100 * (b / a - 1)).toFixed(0)} %` : '–'}</td></tr>
                  ))}
                </tbody>
              </table>
              <Plot
                data={[
                  { x: r.days, y: r.E_total_kg, name: 'Huidig', mode: 'lines' },
                  { x: rB.days, y: rB.E_total_kg, name: other.name, mode: 'lines', line: { dash: 'dash' } },
                ]}
                layout={{ title: { text: 'Dagemissie: huidig en scenario' }, xaxis: { title: { text: 'dag' } }, yaxis: { title: { text: 'kg NH₃/dag' }, rangemode: 'tozero' }, legend: { orientation: 'h', y: -0.25 } }}
                style={{ height: 300 }}
              />
              <CumulativePlot
                x={r.days}
                nAnimals={c.kelder.n_animals}
                title="Cumulatieve emissie (huidig)"
                series={[
                  { name: 'Huidig', y: cumsum(r.E_total_kg) },
                  ...(rB.days.length === r.days.length ? [{ name: other.name, y: cumsum(rB.E_total_kg), dash: 'dash' as const }] : []),
                ]}
              />
            </>
          )
        })()}
        {compare && (
          <>
            <h3>Maatregelen vergeleken (model) <button className="link" onClick={() => setCompare(null)}>sluiten</button></h3>
            <table className="table">
              <thead><tr><th>Maatregel</th><th>kg NH₃/dier/jaar</th><th>Reductie model</th><th>Gemeten (literatuur)</th></tr></thead>
              <tbody>
                {compare.map((row) => (
                  <tr key={row.id}>
                    <td>{row.label}</td>
                    <td>{row.E.toFixed(1)}</td>
                    <td>{row.id === 'ref' ? '–' : `${(100 * (1 - row.E / compare[0].E)).toFixed(0)} %`}</td>
                    <td className="small">{row.measured ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        {measures.length > 0 && (
          <p className="note">Actieve maatregelen: {MEASURES.filter((m) => measures.includes(m.id)).map((m) => `${m.label} (${m.how})`).join('; ')}.</p>
        )}
        <RavCompare animalId={animalId} ravCode={ravCode} model_kg={r.E_kgNH3_per_animal_year} trad_kg={rTrad?.E_kgNH3_per_animal_year} mode={ravMode} />
        <p className="note">
          {r.message}; N-balans van de keten sluit tot {Math.abs(f.closure_rel).toExponential(0)}. Kelder en stal zijn gekoppeld via de TAN in de
          kelder, de NH₃ in de stallucht en het N-verlies op de vloer. De gemiddelde emissie is de bronsterkte van de pluim.
        </p>
        {!periodIsYear && (
          <label className="field check" style={{ marginTop: 12 }}>
            <input type="checkbox" checked={sankeyMode} onChange={(e) => setSankeyMode(e.target.checked)} disabled={!year} />
            <span>Stikstofstromen over het hele jaar (365 dagen) in plaats van de gekozen periode</span>
          </label>
        )}
        <Plot data={[sankey]} layout={{ title: { text: `Stikstofstromen over ${showYearSankey ? 'een heel jaar (365 dagen)' : `${r.days.length} dagen`}` } }} style={{ height: 380 }} />
        <Plot
          data={[
            { x: r.days, y: r.E_floor_kg, name: 'Vloer', stackgroup: 'e', mode: 'lines' },
            { x: r.days, y: r.E_pit_kg, name: 'Kelder', stackgroup: 'e', mode: 'lines' },
            { x: r.days, y: r.stal.map((s) => s.C_barn_ppm), name: 'Stallucht (ppm)', mode: 'lines', yaxis: 'y2', line: { dash: 'dot', color: '#7a8a9e' } },
          ]}
          layout={{ title: { text: 'Dagemissie en stalluchtconcentratie' }, xaxis: { title: { text: 'dag' } }, yaxis: { title: { text: 'kg NH₃/dag' } }, yaxis2: { overlaying: 'y', side: 'right', title: { text: 'ppm' } } }}
        />
        {(() => {
          // emissie per kalendermaand (stal, opslag, wei, uitrijden), in volgorde van de periode
          const src = year ?? r
          const keys: string[] = []
          const stalM = new Map<string, number>()
          const fieldM = new Map<string, number>()
          const weiM = new Map<string, number>()
          const storeM = new Map<string, number>()
          const k = c.kelder
          const weiPerDay = (d: number) => (k.n_animals * k.production_kg_per_animal_day * (k.tan_in + k.urea_in) / 1000) * (1 - houseFraction(d, c.grazing)) * (c.grazing?.pastureEF_TAN ?? PASTURE_EF_TAN) * MW.NH3 / MW.N
          const keyOf = (d: number) => {
            const y = Math.floor((d - 1) / 365)
            const m = monthOfDay(((d - 1) % 365) + 1)
            const year0 = knmiOn && built.series?.date0 ? +built.series.date0.slice(0, 4) - Math.floor((r.days[0] - 1) / 365) : NaN
            return `${MONTHS[m]}${Number.isFinite(year0) ? ` ${year0 + y}` : y > 0 ? ' (+1)' : ''}`
          }
          src.days.forEach((d, i) => {
            const m = keyOf(d)
            if (!stalM.has(m)) { keys.push(m); stalM.set(m, 0); fieldM.set(m, 0); weiM.set(m, 0); storeM.set(m, 0) }
            stalM.set(m, stalM.get(m)! + src.E_total_kg[i])
            weiM.set(m, weiM.get(m)! + weiPerDay(d))
            storeM.set(m, storeM.get(m)! + (src.E_storage_kg?.[i] ?? 0))
          })
          src.field.forEach((x) => { const m = keyOf(x.day); if (fieldM.has(m)) fieldM.set(m, fieldM.get(m)! + (x.emission_kgN * MW.NH3) / MW.N) })
          const anyWei = keys.some((m) => weiM.get(m)! > 0)
          const anyStore = keys.some((m) => storeM.get(m)! > 0)
          return (
            <Plot
              data={[
                { x: keys, y: keys.map((m) => stalM.get(m)!), name: 'Stal', type: 'bar' },
                ...(anyStore ? [{ x: keys, y: keys.map((m) => storeM.get(m)!), name: 'Opslag buiten', type: 'bar' as const, marker: { color: '#e8913f' } }] : []),
                ...(anyWei ? [{ x: keys, y: keys.map((m) => weiM.get(m)!), name: 'Wei', type: 'bar' as const, marker: { color: '#8fbf5a' } }] : []),
                ...(src.field.length ? [{ x: keys, y: keys.map((m) => fieldM.get(m)!), name: 'Uitrijden', type: 'bar' as const, marker: { color: '#ff6b35' } }] : []),
              ]}
              layout={{ title: { text: `Emissie per maand${year && !periodIsYear ? ' (heel jaar)' : ''}` }, barmode: 'stack', yaxis: { title: { text: 'kg NH₃' } }, legend: { orientation: 'h', y: -0.2 } }}
              style={{ height: 300 }}
            />
          )
        })()}
        <Plot
          data={[
            { x: r.days, y: r.climate.T_out_C, name: 'Buiten', mode: 'lines', line: { color: '#7a8a9e' } },
            ...(climateOn(c.stal) ? [{ x: r.days, y: r.climate.T_air_C, name: 'Stal', mode: 'lines' as const, line: { color: '#00d4aa' } }] : []),
            { x: r.days, y: r.climate.T_pit_C, name: 'Keldermest', mode: 'lines', line: { color: '#e07b4f', width: 2 } },
            ...(climateOn(c.stal) ? [{ x: r.days, y: r.climate.Q_m3_h, name: 'Ventilatie (m³/h/dp)', mode: 'lines' as const, yaxis: 'y2', line: { color: '#4facfe', dash: 'dot' as const } }] : []),
          ]}
          layout={{
            title: { text: `Temperatuur buiten, stal en keldermest${knmiOn ? ` (KNMI ${KNMI_STATIONS[station]?.name ?? station})` : ''}` },
            xaxis: { title: { text: 'dag van het jaar (> 365 = volgend jaar)' } }, yaxis: { title: { text: '°C' } },
            yaxis2: { overlaying: 'y', side: 'right', title: { text: 'm³/h per dierplaats' }, rangemode: 'tozero', showgrid: false },
            legend: { orientation: 'h', y: -0.25 },
          }}
          style={{ height: 320 }}
        />
        <CumulativePlot
          x={r.days}
          stack
          nAnimals={c.kelder.n_animals}
          series={[
            { name: 'Vloer', y: cumsum(r.E_floor_kg) },
            { name: 'Kelder', y: cumsum(r.E_pit_kg) },
          ]}
        />
        <Plot
          data={[
            { x: r.kelder.time.map((t) => t + r.days[0]), y: r.kelder.tan, name: 'TAN kelder (g N/kg)', mode: 'lines' },
            { x: r.kelder.time.map((t) => t + r.days[0]), y: r.kelder.mass_kg.map((m) => slurryHeight_m(baseCfg.kelder, m)), name: 'Mesthoogte (m)', mode: 'lines', yaxis: 'y2', fill: 'tozeroy', line: { color: 'rgba(79,172,254,0.45)' } },
          ]}
          layout={{
            title: { text: `Kelder: TAN en mesthoogte${plan ? ` (${manure.count} mestgiften per jaar)` : ''}` },
            xaxis: { title: { text: 'dag van het jaar (> 365 = volgend jaar)' } }, yaxis: { title: { text: 'g N/kg' } },
            yaxis2: { overlaying: 'y', side: 'right', title: { text: 'mesthoogte [m]' }, rangemode: 'tozero' },
          }}
          style={{ height: 300 }}
        />
        {plan && (
          <table className="table">
            <thead><tr><th>Mestgift</th><th>Dag</th><th>Volume</th><th>Hoogte vóór gift</th><th>Deel van de inhoud</th><th>In deze periode</th></tr></thead>
            <tbody>
              {plan.applications.map((a) => {
                const inRun = (r.days.some((d) => ((d - 1) % 365) + 1 === a.day) && r.days[0] !== a.day)
                return (
                  <tr key={a.day}>
                    <td>{a.label}</td><td>{a.day}</td><td>{a.volume_m3.toFixed(0)} m³</td>
                    <td>{slurryHeight_m(baseCfg.kelder, a.massBefore_kg).toFixed(2)} m</td>
                    <td>{(100 * a.fraction).toFixed(0)} %</td><td>{inRun ? 'ja' : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        {r.field.length > 0 && (
          <table className="table">
            <thead><tr><th>Uitrijden (dag)</th><th>Volume</th><th>TAN</th><th>Weer 7 dagen</th><th>Emissie</th><th>% van TAN</th></tr></thead>
            <tbody>
              {r.field.map((x) => (
                <tr key={x.t}>
                  <td>{x.day > 365 ? `${x.day - 365} (volgend jaar)` : x.day}</td>
                  <td>{x.volume_m3.toFixed(0)} m³</td><td>{x.tan_kgN.toFixed(0)} kg N</td>
                  <td className="small">{x.T_C.toFixed(1)} °C, {x.wind10_m_s.toFixed(1)} m/s, {x.rain_mm.toFixed(1)} mm/d ({x.weatherSource})</td>
                  <td>{(x.emission_kgN * MW.NH3 / MW.N).toFixed(0)} kg NH₃</td><td>{(100 * x.fraction).toFixed(0)} %</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {plan && (
          <p className="note">
            Jaarproductie in de kelder {plan.annualVolume_m3.toFixed(0)} m³ ({(plan.annualVolume_m3 / c.kelder.n_animals).toFixed(1)} m³ per dierplaats).
            Vulling op de startdag: {(plan.initialMass_kg / 1000).toFixed(0)} m³ = {slurryHeight_m(baseCfg.kelder, plan.initialMass_kg).toFixed(2)} m.
            De hoogte volgt uit het kelderoppervlak ({(baseCfg.kelder.pitFloorArea_m2_per_animal ?? baseCfg.kelder.pitArea_m2_per_animal).toFixed(1)} m² per dierplaats).
            Het volume bepaalt de verdunning in de kelder (TAN-concentratie) en{' '}
            {climateOn(c.stal) && (c.stal.pitHeightTau ?? true)
              ? `hoe snel de mest de staltemperatuur volgt: τ = ${c.stal.climate!.pitTau_d.toFixed(0)} d × (1 − b + b·h/h̄), b = ${c.stal.climate!.pitHeightShare ?? 0.5}; een dunne laag na het uitrijden warmt sneller op.`
              : 'niet de mesttemperatuur (τ constant).'}{' '}
            Het emitterend oppervlak verandert niet.
          </p>
        )}
        <Plot
          data={[{ x: xs, y: xs.map((x) => (ap && rose ? ap.concentration_ug_m3(x * rose.ux, x * rose.uy, 1.5, bgOn) : r.plume.concentration_ug_m3(x, 0, 1.5, bgOn))), name: bgOn ? 'Concentratie incl. achtergrond' : 'Concentratie (bijdrage stal)', mode: 'lines' }]}
          layout={{
            title: { text: ap && rose ? `Concentratie in de hoofdrichting (${rose.dirDeg}°), jaargemiddeld met windroos` : 'Concentratie benedenwinds (gemiddelde emissie, één windrichting)' }, xaxis: { title: { text: 'afstand [m]' }, type: ax.x },
            yaxis: { title: { text: 'µg NH₃/m³' }, type: ax.y },
          }}
          style={{ height: 320 }}
        />
        {ap && rose
          ? <Plot {...depositionPlot(xs, depositionSeries(xs.map((x) => ap.deposition_molN_ha_yr(x * rose.ux, x * rose.uy)), ap.backgroundDeposition_molN_ha_yr), `Depositie in de hoofdrichting (${rose.dirDeg}°), jaargemiddeld (stal droog; achtergrond droog + nat)`, scale)} style={{ height: 320 }} />
          : <Plot {...depositionPlot(xs, depositionSeries(xs.map((x) => r.plume.deposition_molN_ha_yr(x, 0)), r.plume.backgroundDeposition_molN_ha_yr), 'Depositie benedenwinds (stal droog; achtergrond droog + nat; bij continu deze meteo)', scale)} style={{ height: 320 }} />}
      </section>
    </div>
  )
}
