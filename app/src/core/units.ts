/**
 * Eenheden en conversies.
 *
 * Conventie: de eenheid staat altijd in de naam van de variabele/functie
 * (bijv. `tan_gN_per_kg`, `flux_g_per_m2_s`). Zo blijven fouten als
 * "g NH3 van g N aftrekken" zichtbaar.
 */

/** Molaire massa's [g/mol] */
export const MW = {
  N: 14.007,
  NH3: 17.031,
  urea: 60.056,
} as const

/** Gasconstante [J/(mol·K)] */
export const R_GAS = 8.314

export const SECONDS_PER_DAY = 86_400
export const SECONDS_PER_YEAR = 365 * SECONDS_PER_DAY

export const celsiusToKelvin = (T_C: number): number => T_C + 273.15

/** g N → g NH3 (1 N-atoom per NH3) */
export const gN_to_gNH3 = (gN: number): number => (gN * MW.NH3) / MW.N
/** g NH3 → g N */
export const gNH3_to_gN = (gNH3: number): number => (gNH3 * MW.N) / MW.NH3

/** TAN g N/kg mest → mol N/m³ (bij mestdichtheid in kg/m³) */
export const tan_gN_per_kg_to_mol_per_m3 = (tan_gN_per_kg: number, density_kg_per_m3 = 1000): number =>
  (tan_gN_per_kg * density_kg_per_m3) / MW.N

/** TAN mol N/m³ → g N/kg mest */
export const tan_mol_per_m3_to_gN_per_kg = (tan_mol_per_m3: number, density_kg_per_m3 = 1000): number =>
  (tan_mol_per_m3 * MW.N) / density_kg_per_m3

/** Ureum g N/kg → mmol ureum/L (2 N per ureum; dichtheid 1 kg/L) */
export const urea_gN_per_kg_to_mmolUrea_per_L = (urea_gN_per_kg: number): number =>
  (urea_gN_per_kg * 1000) / (2 * MW.N)

/** Molair volume ideaal gas [L/mol] */
export const molarVolume_L_per_mol = (T_C: number, P_Pa = 101_325): number =>
  (R_GAS * celsiusToKelvin(T_C)) / P_Pa * 1000

/** NH3 mg/m³ → ppm (volume) */
export const nh3_mg_per_m3_to_ppm = (c_mg_per_m3: number, T_C = 20, P_Pa = 101_325): number =>
  (c_mg_per_m3 * molarVolume_L_per_mol(T_C, P_Pa)) / MW.NH3

/** NH3 ppm → mg/m³ */
export const nh3_ppm_to_mg_per_m3 = (ppm: number, T_C = 20, P_Pa = 101_325): number =>
  (ppm * MW.NH3) / molarVolume_L_per_mol(T_C, P_Pa)

/** g/s → kg/jaar */
export const g_per_s_to_kg_per_year = (g_per_s: number): number => (g_per_s * SECONDS_PER_YEAR) / 1000
/** kg/jaar → g/s */
export const kg_per_year_to_g_per_s = (kg_per_year: number): number => (kg_per_year * 1000) / SECONDS_PER_YEAR

/** Depositieflux NH3 g/m²/s → kg NH3/ha/jaar */
export const flux_gNH3_per_m2_s_to_kgNH3_per_ha_year = (f: number): number => f * SECONDS_PER_YEAR * 10
/** Depositieflux NH3 g/m²/s → mol N/ha/jaar (Nederlandse standaard, AERIUS/KDW) */
export const flux_gNH3_per_m2_s_to_molN_per_ha_year = (f: number): number =>
  (f / MW.NH3) * SECONDS_PER_YEAR * 10_000

/** Depositie mol N/ha/jaar → kg N/ha/jaar (1 mol N = 14.007 g N) */
export const molN_to_kgN = (mol: number): number => (mol * MW.N) / 1000
