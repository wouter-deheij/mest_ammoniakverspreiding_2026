/**
 * LEGACY — 1-op-1 port van het "drielagen" stalluchtmodel
 * (Emissies_Boer_2025/Ammoniak_naar_Stal_Lucht/Ammoniak_uit_Mest_v1_4.py).
 *
 * ⚠️ Bevat bewust de fouten van het origineel (zie docs/01_Evaluatie_Python_code_2025.md §3.1, §3.2, §3.6):
 *   - Henry-term `H·C_bl` met vaste H = 0.017 (moet C_bl / H_cc(T) zijn)
 *   - elke dag start vanaf C = 0
 * Alleen gebruiken voor vergelijking met de oude resultaten. De gecorrigeerde versie komt in models/.
 */
import { alphaLegacy } from '../chemistry'
import { linspace, trapezoid } from '../numeric'
import { solveRK45 } from '../solvers/rk45'
import { tan_gN_per_kg_to_mol_per_m3 } from '../units'

export type AnimalLegacy = 'rundvee' | 'varkens' | 'kalveren'

export interface StalDefaults {
  aantal_dieren: number
  mestoppervlak_per_dier: number
  stalvolume_per_dier: number
  ventilatie_lw_per_uur: number
  k_L_e5: number
  k_G_e4: number
  TAN_g_per_kg: number
  pH: number
  temperatuur_C: number
  EC_mS_per_cm: number
  ventilatie_factor: number
}

export const STAL_DEFAULTS_LEGACY: Record<AnimalLegacy, StalDefaults> = {
  rundvee: {
    aantal_dieren: 120, mestoppervlak_per_dier: 0.67, stalvolume_per_dier: 5.0, ventilatie_lw_per_uur: 0.5,
    k_L_e5: 2.0, k_G_e4: 5.0, TAN_g_per_kg: 2.5, pH: 7.8, temperatuur_C: 10, EC_mS_per_cm: 25, ventilatie_factor: 0.5,
  },
  varkens: {
    aantal_dieren: 1000, mestoppervlak_per_dier: 0.18, stalvolume_per_dier: 2.4, ventilatie_lw_per_uur: 15,
    k_L_e5: 3.5, k_G_e4: 4.0, TAN_g_per_kg: 3.8, pH: 7.2, temperatuur_C: 18, EC_mS_per_cm: 32, ventilatie_factor: 0.5,
  },
  kalveren: {
    aantal_dieren: 100, mestoppervlak_per_dier: 0.4, stalvolume_per_dier: 3.5, ventilatie_lw_per_uur: 4.0,
    k_L_e5: 1.5, k_G_e4: 6.0, TAN_g_per_kg: 2.2, pH: 7.2, temperatuur_C: 20, EC_mS_per_cm: 18, ventilatie_factor: 0.6,
  },
}

export interface StalModelParams {
  /** mestoppervlak [m²] */
  A: number
  /** volume grenslaag [m³] */
  V_bl: number
  /** stalvolume [m³] */
  V_air: number
  /** vloeistofzijdige overdrachtscoëfficiënt [m/s] */
  k_L: number
  /** gaszijdige overdrachtscoëfficiënt [m/s] */
  k_G: number
  /** "Henry"-constante zoals in het origineel [-] */
  H: number
  /** ventilatiedebiet [m³/s] */
  Q_vent: number
}

/** Afgeleide modelparameters zoals de app ze uit de invoer berekent. */
export function stalParamsFromDefaults(animal: AnimalLegacy, d: StalDefaults = STAL_DEFAULTS_LEGACY[animal]): StalModelParams {
  const A = d.aantal_dieren * d.mestoppervlak_per_dier
  const V_air = d.aantal_dieren * d.stalvolume_per_dier
  return {
    A,
    V_bl: A * (animal === 'kalveren' ? 0.05 : 0.1),
    V_air,
    k_L: d.k_L_e5 * 1e-5,
    k_G: d.k_G_e4 * 1e-4,
    H: 0.017,
    Q_vent: (d.ventilatie_lw_per_uur * V_air) / 3600,
  }
}

export function kGEffectiveLegacy(k_G: number, Q_vent: number, V_air: number, animal: AnimalLegacy): number {
  const factor = STAL_DEFAULTS_LEGACY[animal].ventilatie_factor
  return k_G * (1 + factor * Math.sqrt(Q_vent / V_air))
}

export interface DailyEmissionResult {
  /** emissie [g NH3/dag] (flux grenslaag → stallucht, geïntegreerd over 24 h) */
  emission_g_NH3_per_day: number
  alpha: number
  t_s: number[]
  C_bl_mol_per_m3: number[]
  C_air_mol_per_m3: number[]
}

export function simulateDailyEmissionLegacy(
  TAN_mol_m3: number,
  pH: number,
  T_C: number,
  p: StalModelParams,
  EC = 25,
  animal: AnimalLegacy = 'rundvee',
): DailyEmissionResult {
  const alpha = alphaLegacy(T_C, pH, EC)
  const kGe = kGEffectiveLegacy(p.k_G, p.Q_vent, p.V_air, animal)
  const rhs = (_t: number, y: Float64Array) => {
    const [C_bl, C_air] = y
    const J1 = p.k_L * (alpha * TAN_mol_m3 - p.H * C_bl)
    const J2 = kGe * (C_bl - C_air)
    return [(p.A / p.V_bl) * (J1 - J2), (p.A / p.V_air) * J2 - (p.Q_vent / p.V_air) * C_air]
  }
  const tEval = linspace(0, 24 * 3600, 100)
  // scipy-standaard atol = 1e-6
  const sol = solveRK45(rhs, [0, 24 * 3600], [0, 0], { tEval, rtol: 1e-6, atol: 1e-6 })
  if (!sol.success) return { emission_g_NH3_per_day: 0, alpha, t_s: [], C_bl_mol_per_m3: [], C_air_mol_per_m3: [] }
  const [C_bl, C_air] = sol.y
  const flux = C_bl.map((c, i) => p.A * kGe * (c - C_air[i]))
  // origineel vermenigvuldigt met 17 (niet 17.031)
  const emission = trapezoid(flux, sol.t) * 17
  return { emission_g_NH3_per_day: emission, alpha, t_s: sol.t, C_bl_mol_per_m3: C_bl, C_air_mol_per_m3: C_air }
}

/** Gemak: dagemissie op basis van TAN in g N/kg (zoals de app). */
export function dailyEmissionFromTanLegacy(
  tan_gN_per_kg: number, pH: number, T_C: number, p: StalModelParams, EC: number, animal: AnimalLegacy,
): DailyEmissionResult {
  return simulateDailyEmissionLegacy(tan_gN_per_kg_to_mol_per_m3(tan_gN_per_kg), pH, T_C, p, EC, animal)
}
