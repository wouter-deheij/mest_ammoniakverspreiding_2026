/**
 * Kalibratie van model 2026 (docs/03 M1).
 *
 * Aanpak: gewogen kleinste kwadraten met een zwakke prior op de parameters (MAP-schatting),
 *   χ² = Σ_doelen ((model − doel)/σ)² + Σ_parameters ((u − u₀)/σ_u)²
 * met u = log(waarde) voor positieve schaalparameters. In drie stappen:
 *  1. Melkvee (de best gemeten categorie): laagdikte urine, E_a urease, pH aan het keldermestoppervlak
 *     en de roosteruitwisseling, op de stalemissie (WLR 1286), het vloeraandeel (Monteny 1998) en het
 *     temperatuureffect (WLR 744). Nelder–Mead over begrensde, getransformeerde parameters.
 *  2. Maatregelen: het deel van de plassen dat bij water sproeien, schuiven of spoelen echt verdwijnt, op
 *     de gemeten reductie (WLR 1304; spoelen roostervloer: De Boer et al. 1994, Ogink & Kroodsma 1996).
 *     Eén parameter per maatregel.
 *  3. Overige diersoorten: één factor op de bronsterkte (vloer en kelderoppervlak) per diersoort, op de
 *     Rav-factor van het traditionele systeem (gegeven de melkveeparameters). Eerst snel met het
 *     stalmodel, daarna nagestuurd op de volledige keten (dynamische kelder, 365 dagen), want dat is
 *     wat de app laat zien; de diersoortdoelen worden ook met de keten beoordeeld.
 *
 * Rekenwijze melkvee: het stalmodel (stal.ts, quasi-stationair) met het stalklimaatmodel (climate.ts)
 * op een jaar dagweer (buitentemperatuur: seizoen + autocorrelerende ruis, vaste seed, elke 5e dag);
 * kelder-TAN en pH vast. Het temperatuureffect is, net als in WLR 744, de regressie van ln(dagemissie)
 * op de buitentemperatuur. Diersoorten: de keten met de profielreeks (buitentemperatuur, 365 dagen).
 */
import { goldenSection, nelderMead } from '../optimize'
import { ANIMALS, animalById, animalSeries, applyAnimalToChain, applyAnimalToStal, ravFactor, type AnimalProfile } from './animals'
import { CALIBRATED } from './calibrated'
import { CHAIN_DEFAULTS, runChain, type ChainResult } from './chain'
import { KELDER_DEFAULTS_2026 } from './kelder'
import { applyManurePlan, MANURE_PLAN_DEFAULTS } from './manure'
import { STAL_DEFAULTS_2026, seriesClimate, stalFromSeries, type StalConfig } from './stal'
import { createRng, normal, type DailySeries } from '../inputs'
import { PUDDLE_DEFAULTS } from './vloer'

export type GlobalKey = 'puddleDepth_mm' | 'ureaseEa_J_per_mol' | 'pitSurfacePH_offset' | 'slatExchange_m3_per_h_per_m2' | 'slatExchangeSlope_per_K' | 'pitTau_d'

export interface CalibParams {
  puddleDepth_mm: number
  ureaseEa_J_per_mol: number
  pitSurfacePH_offset: number
  slatExchange_m3_per_h_per_m2: number
  slatExchangeSlope_per_K: number
  pitTau_d: number
  waterEfficiency: number
  scraperEfficiency: number
  flushEfficiency: number
  animalFactor: Record<string, number>
}

export interface ParamSpec {
  key: GlobalKey
  label: string
  unit: string
  /** Weergave: waarde × scale */
  scale: number
  prior: number
  /** Standaardafwijking van de prior: in ln-eenheden bij log, anders in eenheden van de parameter */
  sd: number
  log: boolean
  lo: number
  hi: number
  source: string
}

export const PARAM_SPECS: ParamSpec[] = [
  { key: 'puddleDepth_mm', label: 'Laagdikte urine op de vloer', unit: 'mm', scale: 1, prior: 0.5, sd: Math.log(2), log: true, lo: 0.1, hi: 3, source: 'Monteny 2000 (0,5 mm); Elzing & Monteny 1997 (0,48 mm)' },
  { key: 'ureaseEa_J_per_mol', label: 'E_a urease (vloer)', unit: 'kJ/mol', scale: 1e-3, prior: 58_926, sd: 20_000, log: false, lo: 0, hi: 120_000, source: 'Braam & Van den Hoorn 1996 via Snoek 2016 (58,9 kJ/mol); Monteny 2000: geen T-effect' },
  { key: 'pitSurfacePH_offset', label: 'pH mestoppervlak − bulk (kelder)', unit: 'pH', scale: 1, prior: 0.5, sd: 0.5, log: false, lo: -0.5, hi: 1.5, source: 'CO₂-ontgassing verhoogt de oppervlakte-pH (Sommer & Sherlock 1996, via Snoek 2016); orde van grootte' },
  { key: 'slatExchange_m3_per_h_per_m2', label: 'Uitwisseling kelder ↔ stal', unit: 'm³/h per m²', scale: 1, prior: 10, sd: Math.log(3), log: true, lo: 1, hi: 200, source: 'Basisuitwisseling (kelder niet warmer dan buiten). Monteny 2000: 1656 m³/h voor 32 koeien ≈ 14 m³/h per m² roostervloer' },
  { key: 'slatExchangeSlope_per_K', label: 'Toename uitwisseling per °C (kelder − buiten)', unit: '1/°C', scale: 1, prior: 0.27, sd: 0.1, log: false, lo: 0, hi: 1, source: 'Monteny 2000, hfst. 5: 447/1656 = 0,27 per °C (alle data); 0,19–0,37 bij 50–100 % ventilatie' },
  { key: 'pitTau_d', label: 'Tijdconstante keldermesttemperatuur', unit: 'dagen', scale: 1, prior: 55, sd: Math.log(1.2), log: true, lo: 2, hi: 180, source: 'Keldermetingen melkvee (WLR 1419, WLR 1486; 23 metingen 2020–2022): τ ≈ 55 d met T_bodem 11,5 °C geeft RMSE 1,06 °C' },
]

export const UNCALIBRATED: CalibParams = {
  puddleDepth_mm: 0.5,
  ureaseEa_J_per_mol: 58_926,
  pitSurfacePH_offset: 0,
  slatExchange_m3_per_h_per_m2: 10,
  slatExchangeSlope_per_K: 0.27,
  pitTau_d: 55,
  waterEfficiency: 1,
  scraperEfficiency: 1,
  flushEfficiency: 1,
  animalFactor: {},
}

export const CURRENT: CalibParams = {
  puddleDepth_mm: CALIBRATED.puddleDepth_mm,
  ureaseEa_J_per_mol: CALIBRATED.ureaseEa_J_per_mol,
  pitSurfacePH_offset: CALIBRATED.pitSurfacePH_offset,
  slatExchange_m3_per_h_per_m2: CALIBRATED.slatExchange_m3_per_h_per_m2,
  slatExchangeSlope_per_K: CALIBRATED.slatExchangeSlope_per_K,
  pitTau_d: CALIBRATED.pitTau_d,
  waterEfficiency: CALIBRATED.waterEfficiency,
  scraperEfficiency: CALIBRATED.scraperEfficiency,
  flushEfficiency: CALIBRATED.flushEfficiency,
  animalFactor: { ...CALIBRATED.animalFactor },
}

export type TargetGroup = 'melkvee' | 'maatregel' | 'diersoort'

export interface Target {
  id: string
  group: TargetGroup
  label: string
  value: number
  sd: number
  unit: string
  source: string
}

/**
 * Meetcondities WLR 1286 (12 bedrijven met roostervloer, tabel 6): buitentemperatuur gemiddeld 11,1 °C
 * (KNMI; stal ~14,2 °C en ~1240 m³/h/dier volgen uit het klimaatmodel; gemeten 14,6 °C), 3,9 m² per dier. Dagweer: seizoen
 * ± 7 °C met autocorrelerende ruis (σ 2,5 °C, ρ 0,75 per dag). Kelder-TAN: jaargemiddelde dat de keten
 * (keldermodel, N-balans uit de excretie) voor het melkkoeprofiel geeft, zodat Stal en Keten overeenkomen;
 * pH: aanname.
 */
export const DAIRY_CONDITIONS = {
  T_out_mean_C: 11.1,
  T_out_amp_C: 7,
  T_noise_C: 2.5,
  T_rho: 0.75,
  floorArea_m2: 3.9,
  pitTAN_gN_kg: 2.9,
  pitPH: 7.6,
}

/** Jaar dagweer (buitentemperatuur), elke `step`-de dag; vaste seed zodat de doelfunctie glad is */
export function weatherSeries(c = DAIRY_CONDITIONS, step = 5, seed = 2026, pH = c.pitPH, tan = c.pitTAN_gN_kg): DailySeries {
  const rng = createRng(seed)
  const day: number[] = []
  const T: number[] = []
  let e = 0
  for (let d = 1; d <= 365; d++) {
    e = c.T_rho * e + Math.sqrt(1 - c.T_rho ** 2) * normal(rng, 0, c.T_noise_C)
    if ((d - 1) % step === 0) {
      day.push(d)
      T.push(c.T_out_mean_C - c.T_out_amp_C * Math.cos((2 * Math.PI * (d - 15)) / 365) + e)
    }
  }
  return { day, T_C: T, pH: day.map(() => pH), tan_gN_per_kg: day.map(() => tan) }
}

const melkkoe = () => animalById('melkkoe')!

export const DAIRY_TARGETS: Target[] = [
  {
    id: 'dairy_E', group: 'melkvee', label: 'Stalemissie melkvee, roostervloer', value: 13.9, sd: 0.93, unit: 'kg NH₃/dp/jaar',
    source: 'Mosquera et al. 2021 (WLR 1286): 12 ligboxenstallen met roostervloer (A 1.100), 2018–2020; gemiddelde ± standaardfout. Rav A 1.100: 13',
  },
  {
    id: 'dairy_floor', group: 'melkvee', label: 'Aandeel vloer in de stalemissie', value: 70, sd: 10, unit: '%',
    source: 'Monteny et al. 1998, via Snoek 2016: vloer ~70 %, kelder ~30 %',
  },
  {
    id: 'dairy_T', group: 'melkvee', label: 'Temperatuureffect', value: 1.5, sd: 0.6, unit: '%/°C',
    source: 'Ogink et al. 2014 (WLR 744): +1,5 % per °C buitentemperatuur (log-coëfficiënt 0,0149 ± 0,0061; 17 locaties)',
  },
]

export const MEASURE_TARGETS: Target[] = [
  {
    id: 'water', group: 'maatregel', label: 'Water sproeien (elke 3 uur)', value: -38, sd: 5, unit: '%',
    source: 'Van Dooren et al. 2022 (WLR 1304): −37 % (spoelen) en −40 % (spoelen + schuiven)',
  },
  {
    id: 'scraper', group: 'maatregel', label: 'Mestschuif op roostervloer (elke 2 uur)', value: 0, sd: 10, unit: '%',
    source: 'Van Dooren et al. 2022: frequent schuiven droeg niet significant bij aan de reductie',
  },
  {
    id: 'flush', group: 'maatregel', label: 'Spoelen roostervloer (Rav-spoelsysteem, elke 3 uur)', value: -15, sd: 5, unit: '%',
    source: 'Spoelen van roostervloeren: maximaal −17 %, geen verband met waterhoeveelheid of interval (De Boer et al. 1994; Ogink & Kroodsma 1996; via Monteny 2000)',
  },
]

type MeasureId = 'water' | 'scraper' | 'flush'
const MEASURE_KEY: Record<MeasureId, 'waterEfficiency' | 'scraperEfficiency' | 'flushEfficiency'> = {
  water: 'waterEfficiency', scraper: 'scraperEfficiency', flush: 'flushEfficiency',
}
const MEASURE_INTERVAL_H: Record<MeasureId, number> = { water: 3, scraper: 2, flush: 3 }

/** Diersoorten met een eigen factor (melkvee zit in de globale parameters) */
export const CALIBRATED_ANIMALS = ANIMALS.filter((a) => a.id !== 'melkkoe')

export const animalTarget = (a: AnimalProfile): Target => ({
  id: `animal_${a.id}`, group: 'diersoort', label: a.label, value: ravFactor(a.ravTraditional)!, sd: 0.15 * ravFactor(a.ravTraditional)!, unit: 'kg NH₃/dp/jaar',
  source: `Rav Bijlage 1 (2023), ${a.ravTraditional} (σ = 15 %)`,
})

export const ALL_TARGETS: Target[] = [...DAIRY_TARGETS, ...MEASURE_TARGETS, ...CALIBRATED_ANIMALS.map(animalTarget)]

// ---------------------------------------------------------------------------------------------
// Rekenen

/** Basisconfiguratie stal met de (kandidaat)parameters */
function baseStal(p: CalibParams): StalConfig {
  return {
    ...STAL_DEFAULTS_2026,
    slatExchange_m3_per_h_per_m2: p.slatExchange_m3_per_h_per_m2,
    slatExchangeSlope_per_K: p.slatExchangeSlope_per_K,
    pitSurfacePH_offset: p.pitSurfacePH_offset,
    puddle: { ...PUDDLE_DEFAULTS, puddleDepth_mm: p.puddleDepth_mm, Ea_J_per_mol: p.ureaseEa_J_per_mol },
  }
}

export function dairyConfig(p: CalibParams): StalConfig {
  const b = baseStal(p)
  const c = applyAnimalToStal(b, melkkoe(), 1, b.puddle, p.pitTau_d)
  const d = DAIRY_CONDITIONS
  return {
    ...c,
    puddle: c.puddle && { ...c.puddle, floorArea_m2_per_animal: d.floorArea_m2 },
    pit: { ...c.pit, tan_gN_per_kg: d.pitTAN_gN_kg, pH: d.pitPH },
  }
}

export function animalConfig(p: CalibParams, a: AnimalProfile, factor: number): StalConfig {
  const b = baseStal(p)
  return applyAnimalToStal(b, a, factor, b.puddle, p.pitTau_d)
}

export interface AnnualResult {
  /** kg NH3 per dierplaats per jaar */
  E: number
  floor: number
  pit: number
}

export interface SeriesEval extends AnnualResult {
  /** Dagemissie [kg NH3/dp/jaar] en buitentemperatuur per dag */
  daily: number[]
  T_out: number[]
}

/** Stalmodel (met klimaat) over een reeks; jaargemiddelden per dierplaats */
export function evalSeries(cfg: StalConfig, s: DailySeries): SeriesEval {
  const r = stalFromSeries(cfg, s)
  const n = r.length
  const k = 365 / 1000 / cfg.n_animals / n
  const daily = r.map((x) => x.E_kgNH3_per_animal_year)
  return {
    E: daily.reduce((a, b) => a + b, 0) / n,
    floor: r.reduce((a, x) => a + x.E_floor_gNH3_per_day, 0) * k,
    pit: r.reduce((a, x) => a + x.E_pit_gNH3_per_day, 0) * k,
    daily,
    T_out: s.T_C,
  }
}

/** Regressiecoëfficiënt van ln(E) op T [% per °C] (zoals WLR 744) */
export function tempEffect(T: number[], E: number[]): number {
  const n = T.length
  const y = E.map((e) => Math.log(Math.max(e, 1e-12)))
  const mT = T.reduce((a, b) => a + b, 0) / n
  const mY = y.reduce((a, b) => a + b, 0) / n
  let sxy = 0
  let sxx = 0
  for (let i = 0; i < n; i++) { sxy += (T[i] - mT) * (y[i] - mY); sxx += (T[i] - mT) ** 2 }
  return (100 * sxy) / sxx
}

export interface DairyEval {
  E: number
  floor: number
  pit: number
  floorShare_pct: number
  Teffect_pct_per_C: number
  /** Gemiddelde staltemperatuur [°C] en ventilatie [m³/h/dier] uit het klimaatmodel */
  T_in_mean_C: number
  Q_mean_m3_h: number
}

let weatherCache: DailySeries | null = null
const weather = () => (weatherCache ??= weatherSeries())

export function evalDairy(p: CalibParams): DairyEval {
  const cfg = dairyConfig(p)
  const w = weather()
  const r = evalSeries(cfg, w)
  const cl = seriesClimate(cfg, w)
  const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length
  return {
    E: r.E, floor: r.floor, pit: r.pit, floorShare_pct: (100 * r.floor) / (r.floor + r.pit), Teffect_pct_per_C: tempEffect(r.T_out, r.daily),
    T_in_mean_C: cl ? mean(cl.T_in_C) : NaN, Q_mean_m3_h: cl ? mean(cl.Q_m3_h) : NaN,
  }
}

/** Reductie [%] door water sproeien, schuiven of spoelen bij melkvee */
export function evalMeasure(p: CalibParams, which: MeasureId, ref?: number): number {
  const cfg = dairyConfig(p)
  const E0 = ref ?? evalSeries(cfg, weather()).E
  const puddle = { ...cfg.puddle!, scrapeInterval_h: MEASURE_INTERVAL_H[which], scrapeEfficiency: p[MEASURE_KEY[which]] }
  const E1 = evalSeries({ ...cfg, puddle }, weather()).E
  return (100 * (E1 - E0)) / E0
}

/** Volledige keten (kelder dynamisch, profielreeks van 365 dagen) met de (kandidaat)parameters */
export function evalAnimalChain(p: CalibParams, a: AnimalProfile, factor = p.animalFactor[a.id] ?? 1): ChainResult {
  const base = {
    ...CHAIN_DEFAULTS,
    kelder: { ...KELDER_DEFAULTS_2026, slatExchange_m3_per_h_per_m2: p.slatExchange_m3_per_h_per_m2, surfacePH_offset: p.pitSurfacePH_offset },
    stal: baseStal(p),
  }
  const c = applyAnimalToChain(base, a, factor, base.stal.puddle, p.pitTau_d)
  const s = animalSeries(a)
  // jaarreeks vanaf 1 januari met de rekenregel voor mestafgiftes (3 giften)
  return runChain({ ...c, kelder: applyManurePlan(c.kelder, MANURE_PLAN_DEFAULTS, s.day[0], s.day.length, c.grazing) }, s)
}

/** Snelle benadering (stalmodel met klimaat, elke 15e dag van de profielreeks, kelder-TAN vast) */
export function evalAnimal(p: CalibParams, a: AnimalProfile, factor = p.animalFactor[a.id] ?? 1): AnnualResult {
  const s = animalSeries(a)
  const idx = s.day.map((_, i) => i).filter((i) => i % 15 === 7)
  const sub: DailySeries = { day: idx.map((i) => s.day[i]), T_C: idx.map((i) => s.T_C[i]), pH: idx.map((i) => s.pH[i]), tan_gN_per_kg: idx.map((i) => s.tan_gN_per_kg[i]) }
  return evalSeries(animalConfig(p, a, factor), sub)
}

export interface TargetEval extends Target {
  model: number
  /** Gestandaardiseerd residu (model − doel)/σ */
  z: number
}

/** Alle doelen doorrekenen voor een parameterset */
export function evaluateTargets(p: CalibParams, targets: Target[] = ALL_TARGETS): TargetEval[] {
  const dairy = targets.some((t) => t.group !== 'diersoort') ? evalDairy(p) : null
  return targets.map((t) => {
    let model: number
    if (t.id === 'dairy_E') model = dairy!.E
    else if (t.id === 'dairy_floor') model = dairy!.floorShare_pct
    else if (t.id === 'dairy_T') model = dairy!.Teffect_pct_per_C
    else if (t.id in MEASURE_KEY) model = evalMeasure(p, t.id as MeasureId, dairy!.E)
    else model = evalAnimalChain(p, animalById(t.id.replace(/^animal_/, ''))!).E_kgNH3_per_animal_year
    return { ...t, model, z: (model - t.value) / t.sd }
  })
}

// ---------------------------------------------------------------------------------------------
// Fitten

const logistic = (z: number) => 1 / (1 + Math.exp(-z))
const logit = (y: number) => Math.log(y / (1 - y))

/** Parameter ↔ onbegrensde optimalisatievariabele (logistisch tussen de grenzen, in log-ruimte bij log) */
function toZ(s: ParamSpec, v: number): number {
  const [lo, hi, x] = s.log ? [Math.log(s.lo), Math.log(s.hi), Math.log(v)] : [s.lo, s.hi, v]
  const y = Math.min(Math.max((x - lo) / (hi - lo), 1e-6), 1 - 1e-6)
  return logit(y)
}
function fromZ(s: ParamSpec, z: number): number {
  const [lo, hi] = s.log ? [Math.log(s.lo), Math.log(s.hi)] : [s.lo, s.hi]
  const x = lo + (hi - lo) * logistic(z)
  return s.log ? Math.exp(x) : x
}
const priorZ = (s: ParamSpec, v: number) => (s.log ? Math.log(v / s.prior) : v - s.prior) / s.sd

export interface CalibOptions {
  /** Welke doelen meetellen (id's); standaard alle */
  targets?: string[]
  /** Welke globale parameters vrij zijn; standaard alle */
  free?: GlobalKey[]
  /** Gewicht van de prior (0 = geen) */
  priorWeight?: number
  maxIter?: number
  onProgress?: (stage: string, frac: number) => void
}

export interface CalibrationResult {
  params: CalibParams
  start: CalibParams
  before: TargetEval[]
  after: TargetEval[]
  chi2Before: number
  chi2After: number
  /** Bijdrage van de prior aan χ² na fitten */
  chi2Prior: number
  evaluations: number
  converged: boolean
  /** Parameters die tegen een grens aan liggen */
  atBound: string[]
  date: string
}

const chi2 = (ev: TargetEval[]) => ev.reduce((s, e) => s + e.z * e.z, 0)

export function calibrate(opts: CalibOptions = {}, start: CalibParams = UNCALIBRATED): CalibrationResult {
  const selected = (id: string) => !opts.targets || opts.targets.includes(id)
  const free = PARAM_SPECS.filter((s) => !opts.free || opts.free.includes(s.key))
  const wPrior = opts.priorWeight ?? 1
  const progress = opts.onProgress ?? (() => {})
  let evaluations = 0

  // 1. globale parameters op de melkveedoelen
  const dairyT = DAIRY_TARGETS.filter((t) => selected(t.id))
  let p: CalibParams = { ...start, animalFactor: { ...start.animalFactor } }
  let converged = true
  if (dairyT.length && free.length) {
    const withZ = (z: number[]): CalibParams => {
      const q = { ...p }
      free.forEach((s, i) => { q[s.key] = fromZ(s, z[i]) })
      return q
    }
    const maxIter = opts.maxIter ?? 400
    const res = nelderMead((z) => {
      evaluations++
      const q = withZ(z)
      const ev = evaluateTargets(q, dairyT)
      return chi2(ev) + wPrior * free.reduce((s, sp) => s + priorZ(sp, q[sp.key]) ** 2, 0)
    }, free.map((s) => toZ(s, p[s.key])), { step: 0.6, maxIter, tolF: 1e-7, tolX: 1e-4, onIter: (it) => { if (it % 10 === 0) progress('melkvee', Math.min(it / maxIter, 1)) } })
    p = withZ(res.x)
    converged = res.converged
  }

  // 2. maatregelen: efficiëntie η ∈ [0, 1]
  const E0 = evalDairy(p).E
  for (const t of MEASURE_TARGETS.filter((t) => selected(t.id))) {
    progress('maatregelen', 0.5)
    const key = MEASURE_KEY[t.id as MeasureId]
    const g = goldenSection((eta) => {
      evaluations++
      return ((evalMeasure({ ...p, [key]: eta }, t.id as MeasureId, E0) - t.value) / t.sd) ** 2
    }, 0, 1, 1e-4)
    p = { ...p, [key]: g.x }
  }

  // 3. diersoortfactoren op de Rav-factor
  const animals = CALIBRATED_ANIMALS.filter((a) => selected(`animal_${a.id}`))
  animals.forEach((a, i) => {
    progress('diersoorten', i / animals.length)
    const t = animalTarget(a)
    const g = goldenSection((lf) => {
      evaluations++
      const E = evalAnimal(p, a, Math.exp(lf)).E
      return ((E - t.value) / t.sd) ** 2 + wPrior * (lf / Math.log(2)) ** 2
    }, Math.log(0.05), Math.log(20), 1e-4)
    // nasturen op de keten: f ← f·(doel/E)^0,9, met een rem op grote stappen
    let f = Math.exp(g.x)
    for (let k = 0; k < 3; k++) {
      evaluations++
      const E = evalAnimalChain(p, a, f).E_kgNH3_per_animal_year
      if (!(E > 0) || Math.abs(E / t.value - 1) < 0.005) break
      f = Math.min(Math.max(f * Math.min(Math.max(t.value / E, 0.5), 2) ** 0.9, 0.05), 20)
    }
    p = { ...p, animalFactor: { ...p.animalFactor, [a.id]: f } }
  })

  const targets = ALL_TARGETS.filter((t) => selected(t.id))
  const before = evaluateTargets(start, targets)
  const after = evaluateTargets(p, targets)
  const atBound = [
    ...free.filter((s) => { const r = s.log ? Math.log(p[s.key] / s.lo) / Math.log(s.hi / s.lo) : (p[s.key] - s.lo) / (s.hi - s.lo); return r < 0.01 || r > 0.99 }).map((s) => s.label),
    ...(selected('water') && (p.waterEfficiency > 0.999 || p.waterEfficiency < 0.001) ? ['Efficiëntie water sproeien'] : []),
    ...(selected('scraper') && (p.scraperEfficiency > 0.999 || p.scraperEfficiency < 0.001) ? ['Efficiëntie mestschuif'] : []),
    ...(selected('flush') && (p.flushEfficiency > 0.999 || p.flushEfficiency < 0.001) ? ['Efficiëntie spoelen'] : []),
    ...animals.filter((a) => { const f = p.animalFactor[a.id]; return f < 0.051 || f > 19.9 }).map((a) => `Factor ${a.label}`),
  ]
  progress('klaar', 1)
  return {
    params: p,
    start,
    before,
    after,
    chi2Before: chi2(before),
    chi2After: chi2(after),
    chi2Prior: free.reduce((s, sp) => s + priorZ(sp, p[sp.key]) ** 2, 0),
    evaluations,
    converged,
    atBound,
    date: new Date().toISOString().slice(0, 10),
  }
}

// ---------------------------------------------------------------------------------------------
// Vrijheidsgraden en onzekerheid (review 2026, §3.2)

export interface FitGroupSummary {
  group: TargetGroup
  label: string
  nTargets: number
  nParams: number
  /** Doelen − parameters; ≤ 0: de doelen worden (vrijwel) per constructie gehaald of de prior beslist */
  dof: number
  note: string
}

/**
 * Doelen en vrije parameters per groep. Melkvee: de globale parameters op de melkveedoelen; maatregelen en
 * diersoorten: één parameter per doel, dus per constructie (vrijwel) exact gehaald en geen toets van het model.
 */
export function fitSummary(targets: Target[] = ALL_TARGETS, free: GlobalKey[] = PARAM_SPECS.map((s) => s.key)): FitGroupSummary[] {
  const n = (g: TargetGroup) => targets.filter((t) => t.group === g).length
  const nd = n('melkvee')
  const rows: FitGroupSummary[] = [
    {
      group: 'melkvee', label: 'Melkvee (globale parameters)', nTargets: nd, nParams: nd ? free.length : 0, dof: nd - (nd ? free.length : 0),
      note: nd < free.length ? 'Meer parameters dan doelen: de prior bepaalt de richtingen die de doelen niet vastleggen (zie posterior).' : 'Overbepaald: χ² is een toets.',
    },
    { group: 'maatregel', label: 'Maatregelen', nTargets: n('maatregel'), nParams: n('maatregel'), dof: 0, note: 'Eén efficiëntie per maatregel: doel per constructie gehaald (tenzij tegen een grens).' },
    { group: 'diersoort', label: 'Diersoorten', nTargets: n('diersoort'), nParams: n('diersoort'), dof: 0, note: 'Eén factor per diersoort op de Rav-factor: per constructie gehaald; de Rav-vergelijking per diersoort is daarna geen validatie.' },
  ]
  return rows.filter((r) => r.nTargets > 0)
}

export interface PosteriorParam {
  key: GlobalKey
  label: string
  unit: string
  /** Waarde en 95 %-interval in weergave-eenheden (× scale) */
  value: number
  lo95: number
  hi95: number
  /** Standaardafwijking prior en posterior in de fitruimte (ln-eenheden bij log) */
  priorSd: number
  postSd: number
  /** Deel van de priorvariantie dat de doelen wegnemen: 1 − σ_post²/σ_prior² */
  dataInfo: number
}

export interface Posterior {
  ok: boolean
  message: string
  params: PosteriorParam[]
  /** Correlatiematrix van de posterior (volgorde als params) */
  corr: number[][]
  /** Effectief aantal door de doelen bepaalde parameters: Σ (1 − (Σ_post Σ_prior⁻¹)_ii) */
  effectiveParams: number
  nTargets: number
  evaluations: number
}

function invertSym(A: number[][]): number[][] | null {
  const n = A.length
  const M = A.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))])
  for (let c = 0; c < n; c++) {
    let piv = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r
    if (Math.abs(M[piv][c]) < 1e-14) return null
    ;[M[c], M[piv]] = [M[piv], M[c]]
    const d = M[c][c]
    for (let j = 0; j < 2 * n; j++) M[c][j] /= d
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = M[r][c]
      if (f !== 0) for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j]
    }
  }
  return M.map((r) => r.slice(n))
}

/**
 * Laplace-benadering van de posterior van de globale (melkvee)parameters rond p: de Hessiaan H van
 * J(u) = Σ z²(melkveedoelen) + w·Σ ((u − u₀)/σ_u)², met u = ln(waarde) bij log-parameters, door centrale
 * differenties; covariantie = 2·H⁻¹ (J = −2 ln L). Kosten: 1 + 2n + 2n(n−1) evaluaties van het melkveemodel.
 */
export function dairyPosterior(p: CalibParams = CURRENT, free: GlobalKey[] = PARAM_SPECS.map((s) => s.key), priorWeight = 1): Posterior {
  const specs = PARAM_SPECS.filter((s) => free.includes(s.key))
  const n = specs.length
  const toU = (s: ParamSpec, v: number) => (s.log ? Math.log(v) : v)
  const fromU = (s: ParamSpec, u: number) => (s.log ? Math.exp(u) : u)
  const u0 = specs.map((s) => toU(s, p[s.key]))
  let evaluations = 0
  const J = (u: number[]) => {
    evaluations++
    const q = { ...p }
    specs.forEach((s, i) => { q[s.key] = fromU(s, u[i]) })
    return chi2(evaluateTargets(q, DAIRY_TARGETS)) + priorWeight * specs.reduce((a, s, i) => a + ((u[i] - toU(s, s.prior)) / s.sd) ** 2, 0)
  }
  const h = specs.map((s) => 0.1 * s.sd)
  const shift = (i: number, a: number, j?: number, b?: number) => u0.map((x, k) => x + (k === i ? a * h[i] : 0) + (j !== undefined && k === j ? (b ?? 0) * h[j] : 0))
  const J0 = J(u0)
  const H = Array.from({ length: n }, () => new Array<number>(n).fill(0))
  for (let i = 0; i < n; i++) H[i][i] = (J(shift(i, 1)) - 2 * J0 + J(shift(i, -1))) / (h[i] * h[i])
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    H[i][j] = H[j][i] = (J(shift(i, 1, j, 1)) - J(shift(i, 1, j, -1)) - J(shift(i, -1, j, 1)) + J(shift(i, -1, j, -1))) / (4 * h[i] * h[j])
  }
  const Hinv = invertSym(H)
  const cov = Hinv?.map((r) => r.map((v) => 2 * v))
  const ok = !!cov && cov.every((r, i) => r[i] > 0)
  if (!ok || !cov) return { ok: false, message: 'Hessiaan niet positief definiet: de fit zit niet in een minimum of een parameter ligt tegen een grens.', params: [], corr: [], effectiveParams: NaN, nTargets: DAIRY_TARGETS.length, evaluations }
  const params = specs.map((s, i) => {
    const sd = Math.sqrt(cov[i][i])
    const priorSd = s.sd / Math.sqrt(Math.max(priorWeight, 1e-12))
    const lo = fromU(s, u0[i] - 1.96 * sd)
    const hi = fromU(s, u0[i] + 1.96 * sd)
    return { key: s.key, label: s.label, unit: s.unit, value: p[s.key] * s.scale, lo95: lo * s.scale, hi95: hi * s.scale, priorSd, postSd: sd, dataInfo: 1 - (sd * sd) / (priorSd * priorSd) }
  })
  const corr = cov.map((r, i) => r.map((v, j) => v / Math.sqrt(cov[i][i] * cov[j][j])))
  return { ok: true, message: '', params, corr, effectiveParams: params.reduce((a, x) => a + x.dataInfo, 0), nTargets: DAIRY_TARGETS.length, evaluations }
}

/** Huidige (opgeslagen) kalibratie: doelen doorgerekend met de waarden uit calibrated.ts */
export function currentEvaluation(): TargetEval[] {
  return evaluateTargets(CURRENT)
}

/** Waarden voor calibrated.ts */
export function toCalibratedSource(r: CalibrationResult): string {
  const p = r.params
  const f = (v: number, d = 4) => Number(v.toPrecision(d))
  return JSON.stringify({
    puddleDepth_mm: f(p.puddleDepth_mm),
    ureaseEa_J_per_mol: Math.round(p.ureaseEa_J_per_mol),
    pitSurfacePH_offset: f(p.pitSurfacePH_offset, 3),
    slatExchange_m3_per_h_per_m2: f(p.slatExchange_m3_per_h_per_m2, 3),
    slatExchangeSlope_per_K: f(p.slatExchangeSlope_per_K, 3),
    pitTau_d: f(p.pitTau_d, 3),
    waterEfficiency: f(p.waterEfficiency, 3),
    scraperEfficiency: f(p.scraperEfficiency, 3),
    flushEfficiency: f(p.flushEfficiency, 3),
    animalFactor: Object.fromEntries(Object.entries(p.animalFactor).map(([k, v]) => [k, f(v, 3)])),
    date: r.date,
    chi2: f(r.chi2After, 3),
  }, null, 2)
}
