/**
 * Massaoverdracht NH3 van een emitterend oppervlak (mest, urineplas) naar lucht.
 *
 * Twee-filmtheorie (1999 - Ni; 2009 - Montes et al.):
 *   J = K_ov · (C_gas,eq − C_lucht)                    [mol/m²/s]
 *   C_gas,eq = H_cc(T) · α(T,pH) · TAN                 [mol/m³ lucht]
 *   1/K_ov = 1/k_G + H_cc·α/k_L                         [s/m]
 *
 * In de vloeistoffilm diffundeert de totale TAN (NH4+ en NH3, die direct in evenwicht zijn), dus de
 * vloeistofzijdige weerstand, uitgedrukt in gasconcentratie, is H_cc·α/k_L (effectieve Henry
 * t.o.v. TAN). Met H_cc ~ 5e-4 en α < 0,3 is de overdracht vrijwel geheel gaszijdig beperkt.
 *
 * k_G volgt uit een standaard vlakke-plaatcorrelatie (laminair/turbulent) met de
 * luchtsnelheid boven het oppervlak en een karakteristieke lengte:
 *   Re = u·L/ν,  Sc = ν/D
 *   laminair (Re < 5e5): Sh = 0.664·Re^0.5·Sc^(1/3)
 *   turbulent:           Sh = 0.037·Re^0.8·Sc^(1/3)
 *   k_G = Sh·D/L
 */
import { equilibriumGasNH3_mol_per_m3, fractionNH3, henryNH3_cc } from './chemistry'
import { celsiusToKelvin } from './units'

/**
 * Diffusiecoëfficiënt NH3 in lucht [m²/s] bij 1 atm: Massman (1998), 0,1978 cm²/s bij 0 °C, schaalt met T^1,81
 * (2,25·10⁻⁵ bij 20 °C; voorheen 2,28·10⁻⁵ met T^1,75, review 2026 §3.8).
 */
export function diffusivityNH3Air_m2_s(T_C: number): number {
  return 1.978e-5 * (celsiusToKelvin(T_C) / 273.15) ** 1.81
}

/** Kinematische viscositeit lucht [m²/s] (Sutherland, 1 atm). */
export function kinematicViscosityAir_m2_s(T_C: number): number {
  const T = celsiusToKelvin(T_C)
  const mu = (1.458e-6 * T ** 1.5) / (T + 110.4) // Pa·s
  const rho = 101_325 / (287.05 * T) // kg/m³
  return mu / rho
}

/** Gaszijdige overdrachtscoëfficiënt k_G [m/s] (vlakke plaat). */
export function kG_flatPlate_m_s(airVelocity_m_s: number, length_m: number, T_C: number): number {
  const u = Math.max(airVelocity_m_s, 1e-3)
  const D = diffusivityNH3Air_m2_s(T_C)
  const nu = kinematicViscosityAir_m2_s(T_C)
  const Re = (u * length_m) / nu
  const Sc = nu / D
  const Sh = Re < 5e5 ? 0.664 * Re ** 0.5 * Sc ** (1 / 3) : 0.037 * Re ** 0.8 * Sc ** (1 / 3)
  return (Sh * D) / length_m
}

/**
 * Totale (gaszijdig uitgedrukte) overdrachtscoëfficiënt K_ov [m/s], bij drijvende kracht
 * H_cc·α·TAN − C_lucht. `alpha` = fractie vrij NH3 (1 = alleen NH3 diffundeert, de oude aanname).
 */
export function overallK_m_s(kG_m_s: number, kL_m_s: number, T_C: number, alpha = 1): number {
  return 1 / (1 / kG_m_s + (henryNH3_cc(T_C) * alpha) / kL_m_s)
}

export interface SurfaceConditions {
  /** TAN in de emitterende vloeistof [mol N/m³] */
  tan_mol_per_m3: number
  pH: number
  /** Temperatuur van het oppervlak [°C] */
  T_C: number
  /** Luchtsnelheid boven het oppervlak [m/s] */
  airVelocity_m_s: number
  /** Karakteristieke lengte in stroomrichting [m] */
  length_m: number
  /** Vloeistofzijdige overdrachtscoëfficiënt [m/s] */
  kL_m_s: number
  /** Optionele pKa-correctie (ionsterkte) */
  pKaShift?: number
}

export interface SurfaceTransfer {
  /** Evenwichtsconcentratie NH3 in lucht direct boven het oppervlak [mol/m³] */
  cEq_mol_per_m3: number
  kG_m_s: number
  K_m_s: number
}

/** Evenwichtsconcentratie en overdrachtscoëfficiënt voor een oppervlak. */
export function surfaceTransfer(s: SurfaceConditions): SurfaceTransfer {
  const kG = kG_flatPlate_m_s(s.airVelocity_m_s, s.length_m, s.T_C)
  return {
    cEq_mol_per_m3: equilibriumGasNH3_mol_per_m3(s.tan_mol_per_m3, s.T_C, s.pH, s.pKaShift ?? 0),
    kG_m_s: kG,
    K_m_s: overallK_m_s(kG, s.kL_m_s, s.T_C, fractionNH3(s.T_C, s.pH, s.pKaShift ?? 0)),
  }
}
