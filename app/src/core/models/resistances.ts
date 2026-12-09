/**
 * Ra en Rb afhankelijk van wind en stabiliteit, zoals in OPS 5.3.1.0 (Sauter et al. 2025, hfst. 5;
 * docs/literatuur 2026, §3).
 *
 *  - Monin–Obukhovlengte L per Pasquill-klasse en ruwheid: Golder (1972), in de vorm
 *    1/L = a + b·log10(z0) (Seinfeld & Pandis 2016, tabel 18.4/fig. 18.13).
 *  - u* uit de wind op hoogte z: u* = κ·u / [ln(z/z0) − ψm(z/L) + ψm(z0/L)].
 *  - Wind op 10 m → bronhoogte met hetzelfde stabiliteitsafhankelijke profiel (`windProfileRatio`), zodat u*
 *    niet afhangt van de hoogte waarop de wind wordt opgegeven (review 2026, §3.3).
 *  - Ra(zr) = [ln(zr/z0) − ψh(zr/L) + ψh(z0/L)] / (κ·u*)   (OPS vgl. 5.3, receptorhoogte 4 m).
 *  - Rb = 2/(κ·u*)·(Sc/Pr)^(2/3)                             (OPS vgl. 5.7; NH3: ≈ 4,7/u*).
 *  - ψ: labiel Businger–Dyer/Paulson (1970), stabiel Beljaars & Holtslag (1991), zoals OPS.
 */
import type { Stability } from '../legacy/plume'

export const KARMAN = 0.4
/** Receptorhoogte voor Ra in OPS [m] */
export const RA_REFERENCE_HEIGHT_M = 4
/** Schmidt-getal NH3 (ν 1,5·10⁻⁵ / D 2,3·10⁻⁵ m²/s) en Prandtl-getal lucht */
const SC_NH3 = 1.5e-5 / 2.3e-5
const PR = 0.72
/** Ondergrens u* [m/s] (windstil) */
const USTAR_MIN = 0.05

/** Golder (1972): coëfficiënten a, b in 1/L = a + b·log10(z0) */
const GOLDER: Record<Stability, [number, number]> = {
  A: [-0.096, 0.029],
  B: [-0.037, 0.029],
  C: [-0.002, 0.018],
  D: [0, 0],
  E: [0.004, -0.018],
  F: [0.035, -0.036],
}

/** Monin–Obukhovlengte [m] (Infinity = neutraal) */
export function obukhovLength(k: Stability, z0_m: number): number {
  const [a, b] = GOLDER[k]
  const inv = a + b * Math.log10(z0_m)
  return Math.abs(inv) < 1e-9 ? Infinity : 1 / inv
}

/** Stabiliteitscorrectie voor impuls ψm(ζ), ζ = z/L */
export function psiM(zeta: number): number {
  if (!Number.isFinite(zeta) || zeta === 0) return 0
  if (zeta < 0) {
    const x = (1 - 16 * zeta) ** 0.25
    return 2 * Math.log((1 + x) / 2) + Math.log((1 + x * x) / 2) - 2 * Math.atan(x) + Math.PI / 2
  }
  const a = 1, b = 2 / 3, c = 5, d = 0.35
  return -(a * zeta + b * (zeta - c / d) * Math.exp(-d * zeta) + (b * c) / d)
}

/** Stabiliteitscorrectie voor warmte (en stof) ψh(ζ) */
export function psiH(zeta: number): number {
  if (!Number.isFinite(zeta) || zeta === 0) return 0
  if (zeta < 0) {
    const x = (1 - 16 * zeta) ** 0.25
    return 2 * Math.log((1 + x * x) / 2)
  }
  const a = 1, b = 2 / 3, c = 5, d = 0.35
  return -((1 + (2 * a * zeta) / 3) ** 1.5 + b * (zeta - c / d) * Math.exp(-d * zeta) + (b * c) / d - 1)
}

/** Hoogte waarop het profiel wordt geëvalueerd: minimaal 1 m en 2·z0 */
const zProfile = (z: number, z0: number) => Math.max(z, 1, 2 * z0)

/** Profielfunctie ln(z/z0) − ψm(z/L) + ψm(z0/L), zodat u(z) = u* · profiel / κ */
function momentumProfile(z: number, L: number, z0: number): number {
  const zz = zProfile(z, z0)
  return Math.log(zz / z0) - psiM(zz / L) + psiM(z0 / L)
}

/**
 * Verhouding u(z)/u(zRef) volgens het stabiliteitsafhankelijke windprofiel (Monin–Obukhov, ψm als hierboven).
 * Neutraal (D) is dit ln(z/z0)/ln(zRef/z0); stabiel is het profiel steiler, labiel vlakker.
 */
export function windProfileRatio(z_m: number, zRef_m: number, k: Stability, z0_m = 0.1): number {
  const L = obukhovLength(k, z0_m)
  return momentumProfile(z_m, L, z0_m) / momentumProfile(zRef_m, L, z0_m)
}

export interface Resistances {
  Ra_s_m: number
  Rb_s_m: number
  ustar_m_s: number
  L_m: number
}

/**
 * Ra (op 4 m) en Rb voor NH3 bij wind u [m/s] op hoogte z [m], stabiliteitsklasse k en ruwheid z0.
 */
export function stabilityResistances(u_m_s: number, z_m: number, k: Stability, z0_m = 0.1): Resistances {
  const L = obukhovLength(k, z0_m)
  const zr = RA_REFERENCE_HEIGHT_M
  const ustar = Math.max((KARMAN * Math.max(u_m_s, 0)) / momentumProfile(z_m, L, z0_m), USTAR_MIN)
  const Ra = (Math.log(zr / z0_m) - psiH(zr / L) + psiH(z0_m / L)) / (KARMAN * ustar)
  const Rb = (2 / (KARMAN * ustar)) * (SC_NH3 / PR) ** (2 / 3)
  return { Ra_s_m: Ra, Rb_s_m: Rb, ustar_m_s: ustar, L_m: L }
}

// ------------------------------------------------------------------------------------------
// Rc per landgebruik: vereenvoudigde DEPAC (RIVM, github.com/rivm-syso/DepAC; Van Zanten et al. 2010)
//
//  - Extern bladoppervlak (Sutton & Fowler 1993; m_gw_nh3_sutton.f90):
//      Rw = SAI_haarweg·2·exp((100 − RH)/12) / SAI, SAI_haarweg = 3,5; bevroren (T < 0): Rw = 200/SAI.
//  - Bodem (m_gsoil_default.f90): Rinc + Rsoil, Rinc = b·h·SAI/u* (b 14; h 1 m akker/boomgaard,
//    20 m bos); grasland en overige natuur: geen bodempad; water, bebouwd, kaal: Rinc = 0.
//    Rsoil NH3: 100 s/m (water 10); nat 10 s/m (OPS: nat als RH ≳ 87 %); bevroren 1000 s/m.
//  - Stomata: weggelaten. Bij de Nederlandse achtergrond is het stomataire compensatiepunt van DEPAC
//    (γ = 362·C_gem·4,7·e^(−0,071 T); ≈ 8 µg/m³ bij 7 µg/m³ en 15 °C) groter dan de concentratie,
//    zodat dit pad netto niet bijdraagt aan de depositie.
//  - Rc = 1/(1/Rw + 1/(Rinc + Rsoil))  (m_rc_tot.f90, zonder stomata).
// SAI per landgebruik is een aanname voor het groeiseizoen (DEPAC krijgt SAI van het aanroepende model).

export type LandUse = 'gras' | 'akker' | 'boomgaard' | 'naaldbos' | 'loofbos' | 'water' | 'bebouwd' | 'heide' | 'kaal'

interface LandUseParams { label: string; sai: number; soil: 'geen' | 'rinc' | 'direct'; h_m?: number; rsoil: number }

export const LAND_USE: Record<LandUse, LandUseParams> = {
  gras: { label: 'Grasland', sai: 3.5, soil: 'geen', rsoil: 100 },
  akker: { label: 'Akkerland', sai: 2, soil: 'rinc', h_m: 1, rsoil: 100 },
  boomgaard: { label: 'Boomgaard / blijvende teelt', sai: 3, soil: 'rinc', h_m: 1, rsoil: 100 },
  naaldbos: { label: 'Naaldbos', sai: 6, soil: 'rinc', h_m: 20, rsoil: 100 },
  loofbos: { label: 'Loofbos', sai: 6, soil: 'rinc', h_m: 20, rsoil: 100 },
  water: { label: 'Water', sai: 0, soil: 'direct', rsoil: 10 },
  bebouwd: { label: 'Bebouwd', sai: 0, soil: 'direct', rsoil: 100 },
  heide: { label: 'Heide en overige natuur', sai: 2.5, soil: 'geen', rsoil: 100 },
  kaal: { label: 'Kale grond', sai: 0, soil: 'direct', rsoil: 100 },
}

const SAI_HAARWEG = 3.5
const RINC_B = 14
const RSOIL_WET = 10
const RSOIL_FROZEN = 1000
/** OPS: het oppervlak geldt als nat boven RH ≈ 87 % (vgl. 5.33 zonder neerslag) */
export const RH_WET_PCT = 87

export interface RcSpec {
  landUse: LandUse
  /** Relatieve luchtvochtigheid [%] (NL-jaargemiddelde ≈ 83 %) */
  RH_pct: number
  /** Temperatuur [°C]; onder 0 °C bevroren */
  T_C?: number
  /** SAI overschrijven (anders de waarde per landgebruik) */
  sai?: number
}

export const RC_DEFAULTS: RcSpec = { landUse: 'gras', RH_pct: 83, T_C: 10 }

/** Rc [s/m] voor NH3 volgens de vereenvoudigde DEPAC, bij wrijvingssnelheid u* [m/s] */
export function depacRc(s: RcSpec, ustar_m_s: number): { Rc_s_m: number; Rw_s_m: number; Rsoil_s_m: number; wet: boolean } {
  const lu = LAND_USE[s.landUse]
  const sai = Math.max(s.sai ?? lu.sai, 0)
  const frozen = (s.T_C ?? 10) < 0
  const wet = s.RH_pct >= RH_WET_PCT
  const RH = Math.min(Math.max(s.RH_pct, 0), 100)
  const Rw = sai > 0 ? (frozen ? 200 : SAI_HAARWEG * 2 * Math.exp((100 - RH) / 12)) / sai : Infinity
  const rsoil = frozen ? RSOIL_FROZEN : s.landUse === 'water' ? lu.rsoil : wet ? RSOIL_WET : lu.rsoil
  const rinc = lu.soil === 'rinc' ? (RINC_B * (lu.h_m ?? 1) * sai) / Math.max(ustar_m_s, USTAR_MIN) : 0
  const Rsoil = lu.soil === 'geen' ? Infinity : rinc + rsoil
  const g = (Number.isFinite(Rw) ? 1 / Rw : 0) + (Number.isFinite(Rsoil) ? 1 / Rsoil : 0)
  return { Rc_s_m: g > 0 ? 1 / g : 1000, Rw_s_m: Rw, Rsoil_s_m: Rsoil, wet }
}
