/**
 * Vloermodel 2026 — dynamische urineplassen (Monteny et al. 1998; Monteny 2000; Snoek 2016).
 *
 * Eén urineplas (oppervlak A_p, laagdikte d) na een urinering:
 *   dU/dt   = −S_m(T)·U / (K_m + U)                              ureum-N [mol N/m³]
 *   d·dTAN/dt = d·S_m(T)·U / (K_m + U) − K·(β·TAN − C_lucht)     TAN [mol N/m³]
 * met β = f(pH, T) / H_cc(T) (evenwichtsgasconcentratie per eenheid TAN) en K de
 * twee-film-overdrachtscoëfficiënt (transfer.ts). Een plas emitteert tot een nieuwe urinering
 * dezelfde plek bedekt; de rest (ureum + TAN) spoelt dan naar de kelder (Monteny 2000, H3).
 *
 * Urineringen vormen een Poissonproces over N_loc = A_vloer / A_p plekken. Een plas wordt
 * daarom na een exponentieel verdeelde tijd vervangen, met gemiddelde levensduur
 *   ed = 24 h · A_vloer,dier / (uf · A_p)            (Snoek 2016, vgl. 2.18: 10,5 h)
 * Bij constante condities is de verwachte vloeremissie dan exact
 *   E = n·uf · A_p · ∫₀^∞ w(a)·φ(a) da,   w(a) = e^{−a/ed} [· (1 − a/T_s) bij schuiven elke T_s]
 * zodat geen Monte Carlo over plassen nodig is (die zit er wel in als illustratie).
 *
 * Omdat de TAN-vergelijking lineair is in C_lucht, is de emissie affien in C_lucht:
 *   E(C) = E₀ − S·C        (superpositie; ψ(a) = K·e^{−K·β·a/d})
 * Daardoor blijft de stalluchtbalans algebraïsch (stal.ts).
 *
 * Parameterherkomst (zie docs/literatuur):
 *  - A_p = 0,8 m², d = 0,5 mm (Monteny 2000, tabel 3.1; Elzing & Monteny 1997: 0,48 mm)
 *  - uf = 10 per koe per dag (Hafez 1969 via Monteny 2000)
 *  - S_m = 2,7·10⁻³ kg ureum-N/m³/s, K_m = 0,056 kg/m³ (Monteny 2000; Elzing et al. 1992)
 *  - Temperatuurafhankelijkheid urease: Arrhenius met E_a = 58,9 kJ/mol (Braam & Van den Hoorn
 *    1996, via Snoek 2016 tabel 2.1); Monteny nam geen T-afhankelijkheid aan (zet E_a = 0).
 *  - Karakteristieke lengte 1,2 m (Snoek 2016).
 * Snoek (2016) vond dat pH, laagdikte, ureumconcentratie, plasoppervlak en temperatuur samen
 * ≥ 71 % van de variantie verklaren; S_m varieert in de literatuur over drie ordes van grootte.
 */
import { createRng } from '../inputs'
import { interp } from '../numeric'
import { solveRK45 } from '../solvers/rk45'
import { surfaceTransfer } from '../transfer'
import { MW, R_GAS, celsiusToKelvin } from '../units'
import type { SurfaceSpec } from './stal'
import { CALIBRATED } from './calibrated'

export interface PuddleConfig {
  /** Belopen (rooster)vloeroppervlak per dier waarop urine terechtkomt [m²] */
  floorArea_m2_per_animal: number
  /** Oppervlak van één urineplas [m²] */
  puddleArea_m2: number
  /** Laagdikte die na afvloeien op de vloer blijft [mm] */
  puddleDepth_mm: number
  /** Urineringen per dier per dag */
  urinations_per_animal_day: number
  /** Ureum-N en TAN in verse urine [g N/L] */
  ureaN_gN_per_L: number
  tanN_gN_per_L: number
  /** Urineproductie [L/dier/dag] (alleen voor de N-boekhouding en koppeling met de excretie) */
  urineVolume_L_per_animal_day: number
  /** Maximale ureaseactiviteit bij T_ref [g ureum-N/L/s] en Michaelis-constante [g N/L] */
  Sm_gN_per_L_s: number
  Km_gN_per_L: number
  /** Activeringsenergie urease [J/mol]; 0 = geen T-afhankelijkheid (zoals Monteny 2000) */
  Ea_J_per_mol: number
  Tref_C: number
  /** Mestschuif/spoelen: interval [h], 0 = uit. Verwijdert plassen (naar de kelder). */
  scrapeInterval_h: number
  /**
   * Fractie van de plassen die bij schuiven/spoelen echt verdwijnt [0–1]; de rest blijft als
   * urinefilm liggen en emitteert door (Van Dooren et al. 2022). Ontbreekt = 1.
   */
  scrapeEfficiency?: number
  /** Karakteristieke lengte voor k_G [m] */
  length_m: number
}

export const PUDDLE_DEFAULTS: PuddleConfig = {
  floorArea_m2_per_animal: 3.5,
  puddleArea_m2: 0.8,
  puddleDepth_mm: CALIBRATED.puddleDepth_mm,
  urinations_per_animal_day: 10,
  ureaN_gN_per_L: 5,
  tanN_gN_per_L: 0,
  urineVolume_L_per_animal_day: 25,
  Sm_gN_per_L_s: 2.7e-3,
  Km_gN_per_L: 0.056,
  Ea_J_per_mol: CALIBRATED.ureaseEa_J_per_mol,
  Tref_C: 15,
  scrapeInterval_h: 0,
  scrapeEfficiency: 1,
  length_m: 1.2,
}

/**
 * Kans dat een plas van leeftijd a [s] nog niet is weggeschoven, bij schuiven elke Ts [s] met
 * willekeurige fase en per keer een kans η dat de plas verdwijnt. Voor a ∈ [m·Ts, (m+1)·Ts) is het
 * aantal schuifbeurten m (kans m+1−a/Ts) of m+1 (kans a/Ts−m); overleven per beurt: 1−η.
 */
export function scrapeSurvival(a: number, Ts: number, eta: number): number {
  if (!Number.isFinite(Ts) || eta <= 0) return 1
  const x = a / Ts
  const m = Math.floor(x)
  const q = 1 - Math.min(eta, 1)
  const pm = m === 0 ? 1 : q ** m
  return pm * (m + 1 - x) + pm * q * (x - m)
}

const gN_per_L_to_mol_m3 = (g: number) => (g * 1000) / MW.N

/** Gemiddelde levensduur van een plas tot hij bedekt wordt [h] */
export const puddleLifetime_h = (p: PuddleConfig) =>
  (24 * p.floorArea_m2_per_animal) / (p.urinations_per_animal_day * p.puddleArea_m2)

/** Ureaseactiviteit bij temperatuur T [mol N/m³/s] */
export function ureaseSm_mol_m3_s(p: PuddleConfig, T_C: number): number {
  const f = p.Ea_J_per_mol > 0
    ? Math.exp((-p.Ea_J_per_mol / R_GAS) * (1 / celsiusToKelvin(T_C) - 1 / celsiusToKelvin(p.Tref_C)))
    : 1
  return gN_per_L_to_mol_m3(p.Sm_gN_per_L_s) * f
}

export interface PuddleProfile {
  /** Leeftijd van de plas [h] */
  age_h: number[]
  /** Ureum-N en TAN in de plas [g N/L], bij C_lucht = 0 */
  urea_gN_per_L: number[]
  tan_gN_per_L: number[]
  /** Flux bij C_lucht = 0 [g N/m²/h] en gevoeligheid ψ = −∂flux/∂C [m/h] */
  phi0_gN_m2_h: number[]
  psi_m_h: number[]
  /** Cumulatief geëmitteerd als fractie van de N in de plas [-] (C_lucht = 0, plas niet bedekt) */
  cumFraction: number[]
}

export interface PuddleFloorResult {
  /** Gemiddelde levensduur plas [h] */
  lifetime_h: number
  /** Vloeremissie bij C_lucht = 0 [mol N/s] en gevoeligheid S [m³/s]: E(C) = E0 − S·C */
  E0_molN_s: number
  S_m3_s: number
  /** Op de vloer achtergebleven urine-N [g N/dier/dag] en totale urine-N [g N/dier/dag] */
  retainedN_gN_per_animal_day: number
  urineN_gN_per_animal_day: number
  /** Fractie van de achtergebleven N die vervluchtigt (bij C_lucht = 0) */
  fractionVolatilised0: number
  profile: PuddleProfile
}

/**
 * Rekent één plas door (leeftijd 0 → a_max) en tegelijk de gewogen integralen voor de verwachte
 * vloeremissie van `n` dieren. `floor` levert pH, T, luchtsnelheid en k_L.
 */
export function puddleFloor(p: PuddleConfig, floor: SurfaceSpec, n_animals: number, nOut = 400): PuddleFloorResult {
  const d = p.puddleDepth_mm / 1000
  const ed_s = puddleLifetime_h(p) * 3600
  const lambda = 1 / ed_s
  const Ts = p.scrapeInterval_h > 0 ? p.scrapeInterval_h * 3600 : Infinity
  const tr = surfaceTransfer({ ...floor, length_m: p.length_m, tan_mol_per_m3: 1 })
  const K = tr.K_m_s
  const beta = tr.cEq_mol_per_m3 // per mol/m³ TAN
  const Sm = ureaseSm_mol_m3_s(p, floor.T_C)
  const Km = gN_per_L_to_mol_m3(p.Km_gN_per_L)
  const U0 = gN_per_L_to_mol_m3(p.ureaN_gN_per_L)
  const T0 = gN_per_L_to_mol_m3(p.tanN_gN_per_L)
  const k = (K * beta) / d

  const eta = p.scrapeEfficiency ?? 1
  const w = (a: number) => Math.exp(-lambda * a) * scrapeSurvival(a, Ts, eta)
  // integratiehorizon: tot het gewicht verwaarloosbaar is, maar minstens 48 h voor het profiel
  const aMax = Math.max(Math.min(Number.isFinite(Ts) && eta >= 1 ? Ts : Infinity, 14 * ed_s), 48 * 3600)
  // kwadratisch grid: fijn rond de emissiepiek in het eerste uur, grof in de staart
  const tEval = Array.from({ length: nOut + 1 }, (_, i) => aMax * (i / nOut) ** 2)

  // y = [U, TAN0, I (∫w·φ0), J (∫w·ψ), Ecum (∫φ0)]
  const sol = solveRK45((a, y) => {
    const r = (Sm * Math.max(y[0], 0)) / (Km + Math.max(y[0], 0))
    const phi0 = K * beta * y[1]
    const psi = K * Math.exp(-k * a)
    return [-r, r - phi0 / d, w(a) * phi0, w(a) * psi, phi0]
  }, [0, aMax], [U0, T0, 0, 0, 0], { tEval, rtol: 1e-7, atol: 1e-10, maxStep: 3600 })
  if (!sol.success) throw new Error(`Plasmodel: ${sol.message}`)

  const last = sol.t.length - 1
  const I = sol.y[2][last]
  const J = sol.y[3][last]
  const uf_s = p.urinations_per_animal_day / 86_400
  const N0 = (U0 + T0) * d // mol N/m² in een verse plas
  const toG = (mol_m3: number) => (mol_m3 * MW.N) / 1000

  return {
    lifetime_h: ed_s / 3600,
    E0_molN_s: n_animals * uf_s * p.puddleArea_m2 * I,
    S_m3_s: n_animals * uf_s * p.puddleArea_m2 * J,
    retainedN_gN_per_animal_day: p.urinations_per_animal_day * p.puddleArea_m2 * N0 * MW.N,
    urineN_gN_per_animal_day: p.urineVolume_L_per_animal_day * (p.ureaN_gN_per_L + p.tanN_gN_per_L),
    fractionVolatilised0: N0 > 0 ? I / N0 : 0,
    profile: {
      age_h: sol.t.map((a) => a / 3600),
      urea_gN_per_L: sol.y[0].map(toG),
      tan_gN_per_L: sol.y[1].map(toG),
      phi0_gN_m2_h: sol.y[1].map((t) => K * beta * t * MW.N * 3600),
      psi_m_h: sol.t.map((a) => K * Math.exp(-k * a) * 3600),
      cumFraction: sol.y[4].map((e) => (N0 > 0 ? e / N0 : 0)),
    },
  }
}

/**
 * Stochastische simulatie van individuele plassen (Monteny 2000: Poisson-urineringen over
 * N_loc plekken), ter illustratie van de variatie binnen een dag. Bij constante condities;
 * het gemiddelde convergeert naar de verwachting van `puddleFloor`.
 * @param C_mol_m3 NH3 in de stallucht [mol/m³]
 * @returns vloeremissie [g NH3/h] op tijdstippen t [h]
 */
export function simulatePuddles(
  p: PuddleConfig, r: PuddleFloorResult, n_animals: number, hours: number, dt_min = 10, seed = 1, C_mol_m3 = 0,
): { t_h: number[]; E_gNH3_per_h: number[]; mean_gNH3_per_h: number; nLocations: number } {
  const rng = createRng(seed)
  const nLoc = Math.max(1, Math.round((n_animals * p.floorArea_m2_per_animal) / p.puddleArea_m2))
  const rate_h = n_animals * p.urinations_per_animal_day / 24
  const Ts = p.scrapeInterval_h > 0 ? p.scrapeInterval_h : Infinity
  const eta = p.scrapeEfficiency ?? 1
  const scrape = (birth: Float64Array) => { for (let i = 0; i < birth.length; i++) if (rng() < eta) birth[i] = NaN }
  const prof = r.profile
  const aMax = prof.age_h[prof.age_h.length - 1]
  // flux per plas [g NH3/h] als functie van de leeftijd
  const flux = (a: number) => {
    if (a > aMax) return 0
    const phi = interp(a, prof.age_h, prof.phi0_gN_m2_h) - C_mol_m3 * MW.N * interp(a, prof.age_h, prof.psi_m_h)
    return (phi * p.puddleArea_m2 * MW.NH3) / MW.N
  }
  // inloopperiode vanaf een lege vloer, zodat de leeftijdsverdeling stationair is (ook met schuiven)
  const warm = aMax
  const birth = new Float64Array(nLoc).fill(NaN) // NaN = geen plas
  const events: number[] = []
  for (let t = -warm - Math.log(1 - rng()) / rate_h; t < hours; t += -Math.log(1 - rng()) / rate_h) events.push(t)
  const nOut = Math.round((hours * 60) / dt_min)
  const t_h: number[] = []
  const E: number[] = []
  let ev = 0
  let nextScrape = Number.isFinite(Ts) ? -warm + Ts * rng() : Infinity
  for (let j = 0; j <= nOut; j++) {
    const t = (j * dt_min) / 60
    while (ev < events.length && events[ev] <= t) {
      while (nextScrape <= events[ev]) {
        scrape(birth)
        nextScrape += Ts
      }
      birth[Math.floor(rng() * nLoc)] = events[ev]
      ev++
    }
    while (nextScrape <= t) {
      scrape(birth)
      nextScrape += Ts
    }
    let s = 0
    for (let i = 0; i < nLoc; i++) if (!Number.isNaN(birth[i])) s += flux(t - birth[i])
    t_h.push(t)
    E.push(s)
  }
  return { t_h, E_gNH3_per_h: E, mean_gNH3_per_h: E.reduce((a, b) => a + b, 0) / E.length, nLocations: nLoc }
}
