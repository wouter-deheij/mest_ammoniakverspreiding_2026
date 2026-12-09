/**
 * Zware berekeningen als pure functies met serialiseerbare invoer, zodat ze in een Web Worker
 * kunnen draaien (src/workers/compute.worker.ts) of, zonder worker, direct.
 */
import { validateBarnClimate, validateDairySeasons, validatePitTemperature, type BarnClimateValidation, type EmissionValidation, type PitTempValidation } from './models/validation'
import { runMonteCarlo, type McResult, type ParamDist } from './montecarlo'
import { stalFromSeries, type StalConfig } from './models/stal'
import type { GrazingSpec } from './models/grazing'
import { PUDDLE_DEFAULTS } from './models/vloer'
import { runChain, type ChainConfig, type ChainResult } from './models/chain'
import type { DailySeries } from './inputs'
import { applyMeasures, measureApplies, MEASURES } from './models/measures'
import { compareAllRav, summarizeRav, type RavRow, type RavSummary } from './models/ravCompare'
import type { RavMode } from './models/ravTechniques'
import { calibrate, CURRENT, dairyPosterior, evalDairy, evaluateTargets, UNCALIBRATED, type CalibrationResult, type DairyEval, type GlobalKey, type Posterior, type TargetEval } from './models/calibration'

type Series = { day: number[]; tan_gN_per_kg: number[]; pH: number[]; T_C: number[] }

export interface StalMcArgs {
  c: StalConfig
  series: Series
  grazing?: GrazingSpec
  dists: Record<string, ParamDist>
  n: number
  seed: number
}

/** Monte Carlo op de stal: per simulatie de dagemissies [kg NH3/dag] en als laatste de jaaremissie per dier */
export function stalMc({ c, series, grazing, dists, n, seed }: StalMcArgs): McResult<string> {
  const plas = c.floorModel === 'urineplas'
  const puddle = c.puddle ?? PUDDLE_DEFAULTS
  return runMonteCarlo(dists, n, (p) => {
    const cfg: StalConfig = plas
      ? { ...c, floor: { ...c.floor, pH: p.floorPH, airVelocity_m_s: p.floorAir }, puddle: { ...puddle, puddleDepth_mm: p.depth, ureaN_gN_per_L: p.urea, puddleArea_m2: p.area } }
      : { ...c, floor: { ...c.floor, area_m2_per_animal: p.floorArea, tan_gN_per_kg: p.floorTAN, pH: p.floorPH, airVelocity_m_s: p.floorAir } }
    const r = stalFromSeries(cfg, series, grazing)
    const yearly = (r.reduce((s, d) => s + d.E_total_gNH3_per_day, 0) / 1000 / c.n_animals) * (365 / r.length)
    return [...r.map((d) => d.E_total_gNH3_per_day / 1000), yearly]
  }, seed)
}

export interface MeasuresCompareArgs {
  cfg: ChainConfig
  series: Series
  combination: string[]
}

export interface MeasureRow { id: string; label: string; E: number; measured?: string }

/** Keten met elke maatregel afzonderlijk (en de gekozen combinatie) */
export function measuresCompare({ cfg, series, combination }: MeasuresCompareArgs): MeasureRow[] {
  const E = (ids: string[]) => runChain(applyMeasures(cfg, ids), series).E_kgNH3_per_animal_year
  return [
    { id: 'ref', label: 'Referentie (zonder maatregelen)', E: E([]) },
    ...MEASURES.filter((m) => measureApplies(m, cfg)).map((m) => ({ id: m.id, label: m.label, measured: m.measured, E: E([m.id]) })),
    ...(combination.length > 1 ? [{ id: 'combi', label: 'Gekozen combinatie', E: E(combination) }] : []),
  ]
}

export interface CalibrationStatus {
  start: TargetEval[]
  current: TargetEval[]
  dairyStart: DairyEval
  dairyCurrent: DairyEval
  /** Laplace-posterior van de globale parameters bij de opgeslagen kalibratie */
  posterior: Posterior
}

/** Kalibratiedoelen met de startwaarden en met de opgeslagen kalibratie (calibrated.ts) */
export function calibrationStatus(_: Record<string, never>): CalibrationStatus {
  return { start: evaluateTargets(UNCALIBRATED), current: evaluateTargets(CURRENT), dairyStart: evalDairy(UNCALIBRATED), dairyCurrent: evalDairy(CURRENT), posterior: dairyPosterior(CURRENT) }
}

export interface CalibrateArgs {
  targets: string[]
  free: GlobalKey[]
  priorWeight: number
}

/** Opnieuw kalibreren vanaf de startwaarden */
export function calibrateTask({ targets, free, priorWeight }: CalibrateArgs): CalibrationResult & { dairy: DairyEval; posterior: Posterior } {
  const r = calibrate({ targets, free, priorWeight }, UNCALIBRATED)
  return { ...r, dairy: evalDairy(r.params), posterior: dairyPosterior(r.params, free, priorWeight) }
}

/** Alle Rav-systemen van de gekozen diersoorten mechanistisch doorrekenen */
export function ravCompare({ ids, mode = 'rav' }: { ids: string[]; mode?: RavMode }): { rows: RavRow[]; summary: RavSummary } {
  const rows = compareAllRav(ids, mode)
  return { rows, summary: summarizeRav(rows) }
}

/** Toetsing per seizoen met KNMI-weer (keldertemperatuur Eelde, WLR 1286 De Bilt) */
export function seasonValidation(_: Record<string, never>): { pit: PitTempValidation; dairy: EmissionValidation; barn: BarnClimateValidation } {
  return { pit: validatePitTemperature(), dairy: validateDairySeasons(), barn: validateBarnClimate() }
}

export interface ChainYearArgs { cfg: ChainConfig; series: DailySeries }
export type ChainYear = Pick<ChainResult, 'success' | 'message' | 'days' | 'E_floor_kg' | 'E_pit_kg' | 'E_total_kg' | 'E_storage_kg' | 'E_kgNH3_per_animal_year' | 'Q_mean_g_s' | 'nFlows' | 'field' | 'climate' | 'storageCrustMean'>

/** Keten over een heel jaar (365 dagen), zonder de niet-serialiseerbare delen (pluim, keldertijdreeks) */
export function chainYear({ cfg, series }: ChainYearArgs): ChainYear {
  const r = runChain(cfg, series)
  if (!r.success) return { success: false, message: r.message } as ChainYear
  const { success, message, days, E_floor_kg, E_pit_kg, E_total_kg, E_storage_kg, E_kgNH3_per_animal_year, Q_mean_g_s, nFlows, field, climate, storageCrustMean } = r
  return { success, message, days, E_floor_kg, E_pit_kg, E_total_kg, E_storage_kg, E_kgNH3_per_animal_year, Q_mean_g_s, nFlows, field, climate, storageCrustMean }
}

export const TASKS = { chainYear, stalMc, measuresCompare, calibrationStatus, calibrateTask, ravCompare, seasonValidation }
export type TaskName = keyof typeof TASKS
export type TaskArgs<T extends TaskName> = Parameters<(typeof TASKS)[T]>[0]
export type TaskResult<T extends TaskName> = ReturnType<(typeof TASKS)[T]>
