/**
 * Chemisch evenwicht NH4+ / NH3 en gas-vloeistofevenwicht (Henry).
 *
 * Bronnen:
 *  - 1975 - Emerson et al. — pKa(T) = 0.09018 + 2729.92 / T
 *  - 2009 - Montes, Rotz & Chaoui — aanbevolen Henry-relatie (Renard et al. 2004):
 *           H_cc = (0.2138 / T) · 10^(6.123 − 1825 / T)   [dimensieloos, C_gas / C_vloeistof]
 *    (Controleer tegen het brondocument zodra dat beschikbaar is; zie docs/literatuur.)
 */
import { celsiusToKelvin } from './units'

/** pKa van NH4+ volgens Emerson et al. (1975), T in Kelvin */
export const pKaEmerson = (T_K: number): number => 0.09018 + 2729.92 / T_K

/**
 * Fractie van TAN als vrij NH3 [-].
 * `pKaShift` is een optionele correctie voor ionsterkte (positief = minder NH3).
 */
export function fractionNH3(T_C: number, pH: number, pKaShift = 0): number {
  const pKa = pKaEmerson(celsiusToKelvin(T_C)) + pKaShift
  return 1 / (1 + 10 ** (pKa - pH))
}

/**
 * LEGACY (v1.4 stal-app): α met EC-correctie `− 0.5·√(0.012·EC)` op de pKa.
 * Exact gelijk aan `calculate_alpha_improved` in Ammoniak_uit_Mest_v1_4.py.
 */
export function alphaLegacy(T_C: number, pH: number, EC_mS_per_cm = 25): number {
  const T_K = T_C + 273.15
  const exponent = 0.09018 + 2729.92 / T_K - 0.5 * Math.sqrt(0.012 * EC_mS_per_cm) - pH
  return 1 / (1 + 10 ** exponent)
}

/**
 * Dimensieloze Henry-coëfficiënt voor NH3, H_cc = C_gas / C_vloeistof [-]
 * (Renard et al. 2004, aanbevolen door Montes et al. 2009). T in °C.
 * Typisch: ~3.6e-4 bij 10 °C, ~7.2e-4 bij 25 °C.
 */
export function henryNH3_cc(T_C: number): number {
  const T = celsiusToKelvin(T_C)
  return (0.2138 / T) * 10 ** (6.123 - 1825 / T)
}

/**
 * Gasconcentratie in evenwicht met de mest [mol/m³ lucht]:
 * C_gas,eq = H_cc(T) · α(T, pH) · TAN
 */
export function equilibriumGasNH3_mol_per_m3(tan_mol_per_m3: number, T_C: number, pH: number, pKaShift = 0): number {
  return henryNH3_cc(T_C) * fractionNH3(T_C, pH, pKaShift) * tan_mol_per_m3
}
