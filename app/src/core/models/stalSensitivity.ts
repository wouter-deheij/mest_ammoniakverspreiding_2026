/**
 * Morris-gevoeligheid van de stalemissie (kg NH3/dier/jaar, quasi-stationair bij de gekozen condities)
 * voor de belangrijkste invoer. Ranges zijn rond de huidige instelling gekozen (zie `range`).
 */
import { morris, type MorrisParam, type MorrisResult } from '../sensitivity'
import { stalSteadyState, type StalConfig } from './stal'
import { PUDDLE_DEFAULTS } from './vloer'

export interface StalSensParam {
  key: string
  label: string
  unit: string
  /** Alleen bij dit vloermodel (anders altijd) */
  model?: 'vast' | 'urineplas'
  get: (c: StalConfig) => number
  set: (c: StalConfig, v: number) => StalConfig
  /** Standaardbereik rond de huidige waarde */
  range: (v: number) => [number, number]
}

const rel = (lo: number, hi: number) => (v: number): [number, number] => [v * lo, v * hi]
const abs = (d: number) => (v: number): [number, number] => [v - d, v + d]
const pud = (c: StalConfig) => c.puddle ?? PUDDLE_DEFAULTS

export const STAL_SENS_PARAMS: StalSensParam[] = [
  { key: 'T', label: 'Temperatuur (lucht en vloer)', unit: '°C', get: (c) => c.airT_C, set: (c, v) => ({ ...c, airT_C: v, floor: { ...c.floor, T_C: v } }), range: abs(7) },
  { key: 'floorPH', label: 'pH vloer', unit: '-', get: (c) => c.floor.pH, set: (c, v) => ({ ...c, floor: { ...c.floor, pH: v } }), range: abs(0.4) },
  { key: 'air', label: 'Luchtsnelheid vloer', unit: 'm/s', get: (c) => c.floor.airVelocity_m_s, set: (c, v) => ({ ...c, floor: { ...c.floor, airVelocity_m_s: v } }), range: rel(0.4, 1.6) },
  { key: 'vent', label: 'Ventilatie', unit: 'm³/h/dier', get: (c) => c.ventilation_m3_per_h_per_animal, set: (c, v) => ({ ...c, ventilation_m3_per_h_per_animal: v }), range: rel(0.5, 1.5) },
  { key: 'depth', label: 'Laagdikte plas', unit: 'mm', model: 'urineplas', get: (c) => pud(c).puddleDepth_mm, set: (c, v) => ({ ...c, puddle: { ...pud(c), puddleDepth_mm: v } }), range: rel(0.5, 1.6) },
  { key: 'urea', label: 'Ureum-N urine', unit: 'g N/L', model: 'urineplas', get: (c) => pud(c).ureaN_gN_per_L, set: (c, v) => ({ ...c, puddle: { ...pud(c), ureaN_gN_per_L: v } }), range: rel(0.6, 1.4) },
  { key: 'area', label: 'Oppervlak plas', unit: 'm²', model: 'urineplas', get: (c) => pud(c).puddleArea_m2, set: (c, v) => ({ ...c, puddle: { ...pud(c), puddleArea_m2: v } }), range: rel(0.6, 1.5) },
  { key: 'uf', label: 'Urineringen', unit: 'per dier/dag', model: 'urineplas', get: (c) => pud(c).urinations_per_animal_day, set: (c, v) => ({ ...c, puddle: { ...pud(c), urinations_per_animal_day: v } }), range: rel(0.7, 1.3) },
  { key: 'Sm', label: 'Urease S_m', unit: 'g N/L/s', model: 'urineplas', get: (c) => pud(c).Sm_gN_per_L_s, set: (c, v) => ({ ...c, puddle: { ...pud(c), Sm_gN_per_L_s: v } }), range: rel(0.3, 1.5) },
  { key: 'floorArea', label: 'Nat vloeroppervlak', unit: 'm²/dier', model: 'vast', get: (c) => c.floor.area_m2_per_animal, set: (c, v) => ({ ...c, floor: { ...c.floor, area_m2_per_animal: v } }), range: rel(0.6, 1.4) },
  { key: 'floorTAN', label: 'TAN vloer', unit: 'g N/kg', model: 'vast', get: (c) => c.floor.tan_gN_per_kg, set: (c, v) => ({ ...c, floor: { ...c.floor, tan_gN_per_kg: v } }), range: rel(0.6, 1.4) },
  { key: 'pitPH', label: 'pH kelder', unit: '-', get: (c) => c.pit.pH, set: (c, v) => ({ ...c, pit: { ...c.pit, pH: v } }), range: abs(0.4) },
  { key: 'pitTAN', label: 'TAN kelder', unit: 'g N/kg', get: (c) => c.pit.tan_gN_per_kg, set: (c, v) => ({ ...c, pit: { ...c.pit, tan_gN_per_kg: v } }), range: rel(0.6, 1.4) },
  { key: 'slat', label: 'Uitwisseling kelder ↔ stal', unit: 'm³/h/m²', get: (c) => c.slatExchange_m3_per_h_per_m2, set: (c, v) => ({ ...c, slatExchange_m3_per_h_per_m2: v }), range: rel(0.2, 2) },
]

export const stalSensParams = (c: StalConfig) =>
  STAL_SENS_PARAMS.filter((p) => !p.model || p.model === (c.floorModel ?? 'vast'))

/** Morris op de stalemissie [kg NH3/dier/jaar] */
export function stalMorris(c: StalConfig, opts: { r?: number; levels?: number; seed?: number; ranges?: Record<string, [number, number]> } = {}): MorrisResult {
  const ps = stalSensParams(c)
  const mp: MorrisParam[] = ps.map((p) => {
    const [low, high] = opts.ranges?.[p.key] ?? p.range(p.get(c))
    return { key: p.key, label: p.label, low, high }
  })
  return morris(mp, (x) => {
    const cfg = ps.reduce((acc, p) => p.set(acc, x[p.key]), c)
    return stalSteadyState(cfg).E_kgNH3_per_animal_year
  }, opts)
}
