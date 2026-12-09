/**
 * LEGACY — 1-op-1 port van het fed-batch mestkeldermodel
 * (Emissies_Boer_2025/De_mest_kelder_Chemie/mestkelder_app_v1_5.py).
 *
 * ⚠️ Bevat bewust de fouten van het origineel (zie docs/01_Evaluatie_Python_code_2025.md §3.4, §3.5):
 *   - emissie = constante (g NH3/dag) die als g N van de TAN-balans wordt afgetrokken
 *   - ureum in mmol N/L i.p.v. mmol ureum/L in Michaelis-Menten
 *   - TAN kan negatief worden
 */
import { interp } from '../numeric'
import { solveRK45 } from '../solvers/rk45'

export type KelderAnimal = 'melkvee' | 'varkens' | 'kalveren'

export interface KelderDefaults {
  aantal_dieren: number
  /** kg mest/dier/dag */
  dagelijkse_productie: number
  /** g N/kg mest */
  tan_input: number
  ureum_input: number
  organic_n_input: number
  ph_default: number
  temp_default: number
  /** g NH3/dier/dag */
  emission_factor: number
}

export const KELDER_DEFAULTS_LEGACY: Record<KelderAnimal, KelderDefaults> = {
  melkvee: { aantal_dieren: 120, dagelijkse_productie: 70, tan_input: 0.65, ureum_input: 1.7, organic_n_input: 1.6, ph_default: 7.3, temp_default: 20, emission_factor: 25 },
  varkens: { aantal_dieren: 1000, dagelijkse_productie: 6.5, tan_input: 2.0, ureum_input: 3.0, organic_n_input: 2.5, ph_default: 7.7, temp_default: 18, emission_factor: 8 },
  kalveren: { aantal_dieren: 100, dagelijkse_productie: 8, tan_input: 1.2, ureum_input: 1.5, organic_n_input: 2.5, ph_default: 8.0, temp_default: 20, emission_factor: 15 },
}

export interface KelderKinetics {
  urease: { vmax: number; km: number }
  mineralization: { k_min: number }
}

export const KELDER_KINETICS_LEGACY: Record<KelderAnimal, KelderKinetics> = {
  melkvee: { urease: { vmax: 25.0, km: 80.0 }, mineralization: { k_min: 0.003 } },
  varkens: { urease: { vmax: 30.0, km: 60.0 }, mineralization: { k_min: 0.005 } },
  kalveren: { urease: { vmax: 20.0, km: 100.0 }, mineralization: { k_min: 0.002 } },
}

export interface EnvSeries {
  day: number[]
  pH: number[]
  T_C: number[]
}

export interface KelderParams {
  /** kg/dag (alle dieren) */
  daily_production: number
  tan_input: number
  urea_input: number
  organic_n_input: number
  /** g NH3/dag (alle dieren) */
  emission_factor: number
  custom_kinetics: KelderKinetics
}

export interface KelderInitial {
  volume: number
  tan: number
  urea: number
  organic_n: number
}

export interface KelderResult {
  success: boolean
  message?: string
  time: number[]
  volume: number[]
  tan_concentration: number[]
  urea_concentration: number[]
  organic_n_concentration: number[]
  total_tan: number[]
  total_urea: number[]
  total_organic_n: number[]
  ph: number[]
  temperature: number[]
  cumulative_emissions: number[]
}

/** Omgevingsreeks met vaste waarden (Optie 1), dagen 1..N */
export function constantEnv(days: number, pH: number, T_C: number): EnvSeries {
  const day = Array.from({ length: days }, (_, i) => i + 1)
  return { day, pH: day.map(() => pH), T_C: day.map(() => T_C) }
}

const phEffectUrease = (ph: number) => Math.exp(-0.5 * ((ph - 7.0) / 0.8) ** 2)
const phEffectMineralization = (ph: number) => Math.exp(-0.5 * ((ph - 6.8) / 0.7) ** 2)
const temperatureEffect = (temp: number, ea = 50000) => Math.exp((-ea / 8.314) * (1 / (temp + 273.15) - 1 / 293.15))

export function kelderRhsLegacy(p: KelderParams, env: EnvSeries) {
  return (t: number, y: Float64Array): number[] => {
    const [volume, tan, urea, organic_n] = y
    const ph = interp(t, env.day, env.pH)
    const temp = interp(t, env.day, env.T_C)
    const F_in = p.daily_production
    const dV_dt = F_in

    const { vmax, km } = p.custom_kinetics.urease
    const urea_mmol_L = (urea * 1000) / 14 // (sic) mmol N/L
    let urease_rate = (vmax * urea_mmol_L) / (km + urea_mmol_L)
    urease_rate *= phEffectUrease(ph) * temperatureEffect(temp)
    const urease_rate_g_kg_day = ((urease_rate * 14) / 1000) * 1440

    const mineralization_rate =
      p.custom_kinetics.mineralization.k_min * organic_n * phEffectMineralization(ph) * temperatureEffect(temp)

    const emission_rate_g_kg_day = volume > 0 ? p.emission_factor / volume : 0

    if (!(volume > 0)) return [dV_dt, 0, 0, 0]
    const dtan = (F_in * (p.tan_input - tan)) / volume + urease_rate_g_kg_day + mineralization_rate - emission_rate_g_kg_day
    const durea = (F_in * (p.urea_input - urea)) / volume - urease_rate_g_kg_day
    const dorg = (F_in * (p.organic_n_input - organic_n)) / volume - mineralization_rate
    return [dV_dt, dtan, durea, dorg]
  }
}

export function runFedBatchLegacy(
  p: KelderParams,
  env: EnvSeries,
  tSpan: [number, number],
  tEval: number[],
  ic: KelderInitial,
): KelderResult {
  const sol = solveRK45(kelderRhsLegacy(p, env), tSpan, [ic.volume, ic.tan, ic.urea, ic.organic_n], {
    tEval, rtol: 1e-6, atol: 1e-8,
  })
  const empty: KelderResult = {
    success: false, message: sol.message, time: [], volume: [], tan_concentration: [], urea_concentration: [],
    organic_n_concentration: [], total_tan: [], total_urea: [], total_organic_n: [], ph: [], temperature: [],
    cumulative_emissions: [],
  }
  if (!sol.success) return empty
  const [volume, tan, urea, org] = sol.y
  const time = sol.t
  const cumulative: number[] = []
  let cum = 0
  time.forEach((t, i) => {
    if (i > 0) cum += p.emission_factor * (t - time[i - 1])
    cumulative.push(cum)
  })
  return {
    success: true,
    time,
    volume,
    tan_concentration: tan,
    urea_concentration: urea,
    organic_n_concentration: org,
    total_tan: tan.map((c, i) => c * volume[i]),
    total_urea: urea.map((c, i) => c * volume[i]),
    total_organic_n: org.map((c, i) => c * volume[i]),
    ph: time.map((t) => interp(t, env.day, env.pH)),
    temperature: time.map((t) => interp(t, env.day, env.T_C)),
    cumulative_emissions: cumulative,
  }
}

/** Parameters zoals de app ze samenstelt uit de diersoort-defaults. */
export function kelderParamsFromDefaults(animal: KelderAnimal, d: KelderDefaults = KELDER_DEFAULTS_LEGACY[animal]): KelderParams {
  return {
    daily_production: d.aantal_dieren * d.dagelijkse_productie,
    tan_input: d.tan_input,
    urea_input: d.ureum_input,
    organic_n_input: d.organic_n_input,
    emission_factor: d.emission_factor * d.aantal_dieren,
    custom_kinetics: KELDER_KINETICS_LEGACY[animal],
  }
}
