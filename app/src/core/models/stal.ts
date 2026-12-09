/**
 * Stalmodel 2026 — emissie vanaf de bevuilde vloer en uit de mestkelder naar de stallucht.
 *
 * Correcties ten opzichte van de legacy-versie (docs/01_Evaluatie §3.1–3.3, §3.6):
 *  - Overdracht met twee-filmtheorie en temperatuurafhankelijke Henry (transfer.ts).
 *  - Vloer (urine/mest op roosters) als apart emitterend oppervlak: standaard dynamische urineplassen
 *    (vloer.ts), of een vast nat oppervlak met vaste TAN (floorModel 'vast').
 *  - Kelderlucht als apart compartiment, verbonden met de stallucht via de roosterspleten.
 *  - Stallucht quasi-stationair: de tijdschaal van de lucht (minuten) is veel korter dan die
 *    van de mest (dagen), dus per dag lossen we de massabalans algebraïsch op.
 *  - Ventilatie in m³/h per dier, emissie = Q·(C_stal − C_buiten).
 *
 * Stationaire massabalansen (C in mol/m³, a = A·K [m³/s], Q en Q_x in m³/s):
 *   kelderlucht:  a_p·(Ce_p − C_h) = Q_x·(C_h − C)
 *   stallucht:    Q_x·(C_h − C) + a_f·(Ce_f − C) = Q·(C − C_in)
 * Eliminatie van C_h geeft een serieschakeling b_p = a_p·Q_x/(a_p + Q_x):
 *   C = (b_p·Ce_p + a_f·Ce_f + Q·C_in) / (b_p + a_f + Q)
 *
 * ⚠️ De standaardwaarden voor het effectieve emitterende vloeroppervlak, de TAN/pH van de vloer en de
 * uitwisseling via de roosters zijn eerste schattingen (orde van grootte uit Monteny 2000 en Snoek 2016).
 * Ze moeten in fase 4 gekalibreerd worden tegen metingen (Mosquera et al. 2021; Ogink et al. 2014).
 */
import { surfaceTransfer } from '../transfer'
import { floorFraction, type GrazingSpec } from './grazing'
import { PUDDLE_DEFAULTS, puddleFloor, type PuddleConfig, type PuddleFloorResult } from './vloer'
import { CALIBRATED } from './calibrated'
import { climateSeries, slatExchangeFactor, type ClimateSeries, type ClimateSpec } from './climate'
import { MW, nh3_mg_per_m3_to_ppm, tan_gN_per_kg_to_mol_per_m3 } from '../units'

export interface SurfaceSpec {
  /** Emitterend oppervlak per dier [m²] */
  area_m2_per_animal: number
  /** TAN in de emitterende laag [g N/kg] (≈ g N/L) */
  tan_gN_per_kg: number
  pH: number
  /** Temperatuur van het oppervlak [°C] */
  T_C: number
  /** Luchtsnelheid boven het oppervlak [m/s] */
  airVelocity_m_s: number
  /** Karakteristieke lengte in stroomrichting [m] */
  length_m: number
  /** Vloeistofzijdige overdrachtscoëfficiënt [m/s] */
  kL_m_s: number
}

export interface StalConfig {
  n_animals: number
  /** Ventilatiedebiet per dier [m³/h] */
  ventilation_m3_per_h_per_animal: number
  /** NH3 in de buitenlucht [µg/m³] */
  background_ug_per_m3: number
  /** Temperatuur stallucht [°C] (voor ppm-omrekening) */
  airT_C: number
  floor: SurfaceSpec
  pit: SurfaceSpec
  /** Luchtuitwisseling kelderlucht ↔ stallucht via de roosters [m³/h per m² kelderoppervlak] */
  slatExchange_m3_per_h_per_m2: number
  /**
   * Toename van de uitwisseling per °C dat de kelder warmer is dan buiten (relatief; Monteny 2000).
   * Werkt alleen met het klimaatmodel (dan is de reeks-temperatuur de buitentemperatuur). Ontbreekt = 0.
   */
  slatExchangeSlope_per_K?: number
  /**
   * Vloermodel: 'vast' = vast nat oppervlak met vaste TAN (floor.area/tan); 'urineplas' = dynamische
   * urineplassen (vloer.ts), waarbij floor alleen pH, T, luchtsnelheid en k_L levert.
   */
  floorModel?: 'vast' | 'urineplas'
  puddle?: PuddleConfig
  /** pH aan het mestoppervlak in de kelder minus de bulk-pH (pit.pH); CO₂-ontgassing. Ontbreekt = 0. */
  pitSurfacePH_offset?: number
  /**
   * Stalklimaat (climate.ts). Bij mode ≠ 'uit' is de temperatuur in een invoerreeks de
   * BUITENtemperatuur; staltemperatuur, ventilatie en keldermesttemperatuur volgen daaruit.
   */
  climate?: ClimateSpec
  /** Luchtwasser/biofilter: fractie van de NH3 in de uitgaande lucht die wordt afgevangen [0–1] */
  scrubberEfficiency?: number
  /**
   * Luchtwasser op de afgezogen kelderlucht (kelderluchtafzuiging): fractie van de kelderemissie die wordt
   * afgevangen [0–1]. Benadering: de stallucht verandert niet (de afzuiging zelf is niet gemodelleerd).
   */
  pitScrubberEfficiency?: number
  /**
   * Mestkoeling met leidingen in de kelder: de keldermest (bulk) is zoveel graden kouder [°C]. Het
   * mestoppervlak koelt maar voor PIT_SURFACE_COOLING_SHARE mee (WLR 1486: bulk −3,8 °C, oppervlak −1,3 °C).
   */
  pitCooling_C?: number
  /**
   * Koeling van de toplaag (drijvende koelelementen, Rav-koeldek): het mestoppervlak is zoveel graden
   * kouder [°C], maar niet kouder dan het koelmiddel (COOLANT_T_C). De bulk verandert niet.
   */
  pitSurfaceCooling_C?: number
  /** τ van de keldermest laten meeschalen met de mesthoogte (alleen in de keten met de rekenregel mestafgiftes; standaard aan) */
  pitHeightTau?: boolean
  /** Vermenigvuldiging van de kelder-TAN uit de invoerreeks (verdunning, Rav-techniek) */
  pitTANFactor?: number
}

/** Startwaarden melkvee (natuurlijk geventileerde ligboxenstal, roostervloer). Zie waarschuwing bovenaan. */
export const STAL_DEFAULTS_2026: StalConfig = {
  n_animals: 120,
  ventilation_m3_per_h_per_animal: 600,
  background_ug_per_m3: 5,
  airT_C: 12,
  floor: { area_m2_per_animal: 1.5, tan_gN_per_kg: 5, pH: 8.5, T_C: 12, airVelocity_m_s: 0.3, length_m: 2, kL_m_s: 2e-5 },
  pit: { area_m2_per_animal: 3.5, tan_gN_per_kg: 2.5, pH: 7.6, T_C: 12, airVelocity_m_s: 0.05, length_m: 3, kL_m_s: 2e-5 },
  slatExchange_m3_per_h_per_m2: CALIBRATED.slatExchange_m3_per_h_per_m2,
  slatExchangeSlope_per_K: CALIBRATED.slatExchangeSlope_per_K,
  floorModel: 'urineplas',
  puddle: PUDDLE_DEFAULTS,
  pitSurfacePH_offset: CALIBRATED.pitSurfacePH_offset,
}

export interface StalSteadyState {
  /** NH3 in stallucht [mol/m³] */
  C_barn_mol_per_m3: number
  /** NH3 in kelderlucht [mol/m³] */
  C_head_mol_per_m3: number
  C_barn_mg_per_m3: number
  C_barn_ppm: number
  /** Evenwichtsconcentraties boven vloer en kelder [mol/m³] */
  Ceq_floor_mol_per_m3: number
  Ceq_pit_mol_per_m3: number
  /** Emissies [g NH3/dag] */
  E_floor_gNH3_per_day: number
  E_pit_gNH3_per_day: number
  /** Emissie naar buiten (na luchtwasser) */
  E_total_gNH3_per_day: number
  /** Totale emissie per dier [kg NH3/jaar] bij deze condities */
  E_kgNH3_per_animal_year: number
  kG_floor_m_s: number
  kG_pit_m_s: number
  /** Alleen bij floorModel 'urineplas' */
  puddle?: PuddleFloorResult
}

// cache: in de keten wordt elke dag meerdere keren met dezelfde vloercondities gerekend
const puddleCache = new Map<string, PuddleFloorResult>()
function puddleFloorCached(p: PuddleConfig, floor: SurfaceSpec, n: number): PuddleFloorResult {
  const key = JSON.stringify([p, floor.pH, floor.T_C, floor.airVelocity_m_s, floor.kL_m_s, n])
  let r = puddleCache.get(key)
  if (!r) {
    r = puddleFloor(p, floor, n, 200)
    if (puddleCache.size > 5000) puddleCache.clear()
    puddleCache.set(key, r)
  }
  return r
}

export function stalSteadyState(c: StalConfig): StalSteadyState {
  const n = c.n_animals
  const Q = (c.ventilation_m3_per_h_per_animal * n) / 3600
  const C_in = c.background_ug_per_m3 / 1e6 / MW.NH3
  const A_f = c.floor.area_m2_per_animal * n
  const A_p = c.pit.area_m2_per_animal * n
  const Q_x = (c.slatExchange_m3_per_h_per_m2 * A_p) / 3600

  const tf = surfaceTransfer({ ...c.floor, tan_mol_per_m3: tan_gN_per_kg_to_mol_per_m3(c.floor.tan_gN_per_kg) })
  const tp = surfaceTransfer({ ...c.pit, pH: c.pit.pH + (c.pitSurfacePH_offset ?? 0), tan_mol_per_m3: tan_gN_per_kg_to_mol_per_m3(c.pit.tan_gN_per_kg) })

  const a_p = A_p * tp.K_m_s
  const b_p = a_p + Q_x > 0 ? (a_p * Q_x) / (a_p + Q_x) : 0

  // vloer als affiene bron E_f(C) = e_f − s_f·C [mol/s]
  let e_f: number
  let s_f: number
  let Ceq_floor: number
  let puddle: PuddleFloorResult | undefined
  if (c.floorModel === 'urineplas' && c.puddle) {
    puddle = puddleFloorCached(c.puddle, c.floor, n)
    e_f = puddle.E0_molN_s
    s_f = puddle.S_m3_s
    Ceq_floor = s_f > 0 ? e_f / s_f : 0 // concentratie waarbij de vloer netto niets meer afgeeft
  } else {
    const a_f = A_f * tf.K_m_s
    e_f = a_f * tf.cEq_mol_per_m3
    s_f = a_f
    Ceq_floor = tf.cEq_mol_per_m3
  }

  const C = (b_p * tp.cEq_mol_per_m3 + e_f + Q * C_in) / (b_p + s_f + Q)
  const C_h = a_p + Q_x > 0 ? (a_p * tp.cEq_mol_per_m3 + Q_x * C) / (a_p + Q_x) : C

  const toG = (mol_s: number) => mol_s * MW.NH3 * 86_400
  const E_floor = toG(e_f - s_f * C)
  const E_pit = toG(b_p * (tp.cEq_mol_per_m3 - C))
  // emissie naar buiten (na een eventuele luchtwasser); de stallucht zelf verandert niet
  const clamp01 = (x: number | undefined) => Math.min(Math.max(x ?? 0, 0), 1)
  const E_total = (toG(Q * (C - C_in)) - clamp01(c.pitScrubberEfficiency) * Math.max(E_pit, 0)) * (1 - clamp01(c.scrubberEfficiency))
  const mg = C * MW.NH3 * 1000

  return {
    C_barn_mol_per_m3: C,
    C_head_mol_per_m3: C_h,
    C_barn_mg_per_m3: mg,
    C_barn_ppm: nh3_mg_per_m3_to_ppm(mg, c.airT_C),
    Ceq_floor_mol_per_m3: Ceq_floor,
    Ceq_pit_mol_per_m3: tp.cEq_mol_per_m3,
    E_floor_gNH3_per_day: E_floor,
    E_pit_gNH3_per_day: E_pit,
    E_total_gNH3_per_day: E_total,
    E_kgNH3_per_animal_year: (E_total * 365) / 1000 / n,
    kG_floor_m_s: tf.kG_m_s,
    kG_pit_m_s: tp.kG_m_s,
    puddle,
  }
}

export interface DailyConditions {
  day: number
  /** Optioneel per dag te overschrijven waarden */
  airT_C?: number
  floorT_C?: number
  /** Temperatuur van het mestoppervlak in de kelder (emissie, uitwisseling) */
  pitT_C?: number
  /** Temperatuur van de keldermest (bulk: hydrolyse, mineralisatie); ontbreekt = pitT_C */
  pitBulkT_C?: number
  floorPH?: number
  pitPH?: number
  pitTAN_gN_per_kg?: number
  floorTAN_gN_per_kg?: number
  ventilation_m3_per_h_per_animal?: number
  /** Factor op de uitwisseling kelder ↔ stal (thermische opwaartse kracht, zie climate.slatExchangeFactor) */
  slatExchangeFactor?: number
  /** Vloeractiviteit bij weiden (floorFraction): schaalt urineringen / nat oppervlak */
  houseFraction?: number
}

/** Stalconfiguratie voor één dag met de daggemiddelde condities */
export function dayConfig(base: StalConfig, d: DailyConditions): StalConfig {
  const hf = d.houseFraction ?? 1
  return {
    ...base,
    puddle: base.puddle && hf !== 1 ? { ...base.puddle, urinations_per_animal_day: base.puddle.urinations_per_animal_day * hf } : base.puddle,
    airT_C: d.airT_C ?? base.airT_C,
    ventilation_m3_per_h_per_animal: d.ventilation_m3_per_h_per_animal ?? base.ventilation_m3_per_h_per_animal,
    slatExchange_m3_per_h_per_m2: base.slatExchange_m3_per_h_per_m2 * (d.slatExchangeFactor ?? 1),
    floor: { ...base.floor, area_m2_per_animal: base.floor.area_m2_per_animal * hf, T_C: d.floorT_C ?? base.floor.T_C, pH: d.floorPH ?? base.floor.pH, tan_gN_per_kg: d.floorTAN_gN_per_kg ?? base.floor.tan_gN_per_kg },
    pit: { ...base.pit, T_C: d.pitT_C ?? base.pit.T_C, pH: d.pitPH ?? base.pit.pH, tan_gN_per_kg: d.pitTAN_gN_per_kg ?? base.pit.tan_gN_per_kg },
  }
}

/** Rekent een reeks dagen door (elke dag quasi-stationair). */
export function stalDailySeries(base: StalConfig, days: DailyConditions[]): (StalSteadyState & { day: number })[] {
  return days.map((d) => ({ day: d.day, ...stalSteadyState(dayConfig(base, d)) }))
}

type InputSeries = { day: number[]; tan_gN_per_kg: number[]; pH: number[]; T_C: number[]; T_before_C?: number[] }

export const climateOn = (c: StalConfig) => !!c.climate && c.climate.mode !== 'uit'

// cache per reeks: de klimaatberekening hangt van de hele reeks af (keldermest met geheugen)
const climateCache = new WeakMap<object, { key: string; val: ClimateSeries }>()
/** Stalklimaat voor een reeks (alleen als het klimaatmodel aan staat) */
export function seriesClimate(base: StalConfig, s: InputSeries): ClimateSeries | null {
  if (!climateOn(base)) return null
  const key = JSON.stringify(base.climate)
  const hit = climateCache.get(s.T_C)
  if (hit && hit.key === key) return hit.val
  const val = climateSeries(base.climate!, s.day, s.T_C, s.T_before_C)
  climateCache.set(s.T_C, { key, val })
  return val
}

/** Deel van de bulkkoeling (leidingen in de kelder) dat het mestoppervlak bereikt: WLR 1486 (Puente-Rodríguez et al. 2024), tabel 3: oppervlak 12,3 vs 13,6 °C, gemiddeld 9,3 vs 13,1 °C */
export const PIT_SURFACE_COOLING_SHARE = (13.6 - 12.3) / (13.1 - 9.3)
/** Temperatuur van het koelmiddel (grondwater / warmtepomp; WLR 1486: doel 8–10 °C) */
export const COOLANT_T_C = 10

/** Bulk- en oppervlaktetemperatuur van de keldermest bij mestkoeling */
export function pitTemperatures(c: Pick<StalConfig, 'pitCooling_C' | 'pitSurfaceCooling_C'>, T_pit_C: number): { surface: number; bulk: number } {
  const bulkCool = Math.max(c.pitCooling_C ?? 0, 0)
  const bulk = T_pit_C - bulkCool
  const s0 = T_pit_C - PIT_SURFACE_COOLING_SHARE * bulkCool
  const surface = s0 - Math.min(Math.max(c.pitSurfaceCooling_C ?? 0, 0), Math.max(s0 - COOLANT_T_C, 0))
  return { surface, bulk }
}

/** Dagcondities voor dag-index i uit een invoerreeks */
export function seriesConditions(base: StalConfig, s: InputSeries, i: number, grazing?: GrazingSpec): DailyConditions {
  const dPH = base.floor.pH - base.pit.pH
  const d = s.day[i]
  const cl = seriesClimate(base, s)
  const T_in = cl ? cl.T_in_C[i] : s.T_C[i]
  const { surface: T_pit, bulk: T_bulk } = pitTemperatures(base, cl ? cl.T_pit_C[i] : s.T_C[i])
  return {
    day: d,
    airT_C: T_in, floorT_C: T_in, pitT_C: T_pit, pitBulkT_C: T_bulk,
    // warme kelder, koude buitenlucht: meer uitwisseling door de roosters (alleen met klimaatmodel)
    ...(cl ? { slatExchangeFactor: slatExchangeFactor(base.slatExchangeSlope_per_K ?? 0, T_pit, s.T_C[i]) } : {}),
    pitPH: s.pH[i], floorPH: s.pH[i] + dPH,
    pitTAN_gN_per_kg: s.tan_gN_per_kg[i] * (base.pitTANFactor ?? 1),
    houseFraction: floorFraction(d, grazing),
    ...(cl ? { ventilation_m3_per_h_per_animal: cl.Q_m3_h[i] } : {}),
  }
}

/**
 * Rekent een invoerreeks (TAN, pH, T per dag — zoals in de 2025-app) door.
 * TAN en pH gelden voor de mest in de kelder; de vloer-pH houdt het verschil (vloer − kelder) uit de
 * basisconfiguratie aan. Zonder klimaatmodel geldt de temperatuur voor stallucht, vloer en kelder;
 * met klimaatmodel is het de buitentemperatuur (zie seriesClimate).
 */
export function stalFromSeries(base: StalConfig, s: InputSeries, grazing?: GrazingSpec): (StalSteadyState & { day: number })[] {
  return stalDailySeries(base, s.day.map((_, i) => seriesConditions(base, s, i, grazing)))
}
