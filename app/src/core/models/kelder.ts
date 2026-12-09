/**
 * Keldermodel 2026 — fed-batch mestkelder met gekoppelde NH3-emissie en sluitende N-balans.
 *
 * Correcties ten opzichte van de legacy-versie (docs/01_Evaluatie §3.4–3.5):
 *  - Emissie volgt uit TAN, pH, T en het mestoppervlak (twee-filmtheorie + Henry, transfer.ts),
 *    via de kelderlucht en de roosterspleten naar de stallucht (serieschakeling, zie models/stal.ts).
 *  - Emissie in g N (niet g NH3) van de TAN-balans; cumulatieve N-emissie is een toestandsvariabele.
 *  - Michaelis-Menten met ureum in mmol UREUM/L (2 N per molecuul).
 *  - Leegpompmomenten (fractie van het volume) met registratie van de afgevoerde N.
 *
 * Toestand: [massa mest (kg), TAN, ureum-N, org-N (g N/kg), cumulatieve emissie (g N), cumulatief vloerverlies (g N)]
 *
 * Urease (Michaelis–Menten): Vmax is in de code de waarde bij 20 °C en optimale pH. De metingen zijn bij 25 °C
 * en de natuurlijke pH van de feces gedaan en daarom omgerekend (E_a 50 kJ/mol: × 0,709; pH-factor, zie
 * phEffectUrease):
 *  - rundvee: Dai & Karring 2014, 0,80 mmol ureum/kg/min bij 25 °C en pH ≈ 7,0 → 0,80 · 0,709 / 0,946 = 0,60;
 *    Km 15 mmol/L;
 *  - varkens: Hao et al. 2019, 26,9 bij 25 °C en pH 7 (= optimum) → 19; Km 80 (Hao: 99,7), zie PIG_UREASE.
 * Voor de kelder maakt dat weinig uit: ureum is in minuten tot uren omgezet (docs/05 §8.6).
 * Mineralisatie organisch N: k_min 0,005 d⁻¹ bij 20 °C met een eigen Ea van 71 kJ/mol (vloeibare
 * melkveemest: 0,013–0,096 per week bij 10–30 °C, Virginia Tech vtechworks 10919/101749). Zie
 * docs/literatuur/2026 - Literatuurstudie - Ureasekinetiek, weide-emissie, depositieweerstanden en
 * Rav-technieken.md, §1. Vmax wordt geïnterpreteerd als mmol ureum/kg mest/min.
 */
import { solveRK45 } from '../solvers/rk45'
import { surfaceTransfer } from '../transfer'
import { interp, linspace } from '../numeric'
import { MW, tan_gN_per_kg_to_mol_per_m3 } from '../units'
import { CALIBRATED } from './calibrated'

export interface KelderKinetics2026 {
  /** mmol ureum / kg mest / min bij 20 °C en optimale pH (metingen bij 25 °C omgerekend, zie kop) */
  urease_vmax: number
  /** mmol ureum / L */
  urease_km: number
  /** 1/dag bij 20 °C en optimale pH */
  k_min: number
  /** Activeringsenergie urease [J/mol] */
  Ea_J_per_mol: number
  /** Activeringsenergie mineralisatie [J/mol]; ontbreekt = Ea_J_per_mol */
  Ea_min_J_per_mol?: number
  /** pH-optimum urease; ontbreekt = 7,0 (rundvee 7,5, varkens 7,0; zie phEffectUrease) */
  urease_pHopt?: number
  /** Breedte (σ) van de pH-curve van urease; ontbreekt = 0,8 (rundvee 1,5: vlakke curve) */
  urease_pHsigma?: number
}

/**
 * Urease in varkensmest: Vmax 19 mmol/kg/min bij 20 °C (Hao et al. 2019: 26,9 bij 25 °C), Km 80; pH-optimum 7,0
 * (Dai & Karring 2014; Hao 2019: 7,0 in de eerste 5 min, 6,71 uit de response-surface) met σ 0,8 (compromis tussen
 * de steile basische en de vlakke zure kant, Hao 2019).
 */
export const PIG_UREASE = { urease_vmax: 19, urease_km: 80, urease_pHopt: 7.0, urease_pHsigma: 0.8 }
/**
 * pH-curve urease in rundveemest: optimum 7,5 en σ 1,5. Dai & Karring 2014: maximum tussen pH 7 en 8 met een vlak
 * verloop over pH 5–9; Muck 1982: plateau pH 6,8–7,6; Moraes et al. 2017: alleen pH-effect tussen 6 en 8 bij één
 * ureumconcentratie. Zie docs/literatuur/2026 - Literatuurstudie - pH-optimum urease in mest.md.
 */
export const CATTLE_UREASE_PH = { urease_pHopt: 7.5, urease_pHsigma: 1.5 }

export interface KelderConfig2026 {
  n_animals: number
  /** kg mest/dier/dag */
  production_kg_per_animal_day: number
  /** samenstelling verse mest [g N/kg] */
  tan_in: number
  urea_in: number
  orgN_in: number
  /** Mestoppervlak in de kelder per dier [m²] */
  pitArea_m2_per_animal: number
  /** Vloeroppervlak van de kelder per dier [m²] voor de mesthoogte (ontbreekt = mestoppervlak) */
  pitFloorArea_m2_per_animal?: number
  /** Luchtsnelheid boven de mest in de kelder [m/s] */
  headspaceAirVelocity_m_s: number
  /** Karakteristieke lengte mestoppervlak [m] */
  length_m: number
  kL_m_s: number
  /** Uitwisseling kelderlucht ↔ stallucht [m³/h per m² kelderoppervlak] */
  slatExchange_m3_per_h_per_m2: number
  /** NH3 in de stallucht boven de roosters [µg/m³] */
  barnAir_ug_per_m3: number
  /** pH aan het mestoppervlak minus de bulk-pH (CO₂-ontgassing; alleen voor de emissie). Ontbreekt = 0. */
  surfacePH_offset?: number
  kinetics: KelderKinetics2026
  /** Startinhoud [kg] en startconcentraties [g N/kg] */
  initial: { mass_kg: number; tan: number; urea: number; orgN: number }
  /** Mesthoogte per kalenderdag 1..365 [m] uit de rekenregel mestafgiftes (voor τ van de mesttemperatuur) */
  heightProfile_m?: number[]
  /** Leegpompen: op dag `day` gaat `fraction` (0–1) van de inhoud eruit */
  emptying: { day: number; fraction: number }[]
}

export const KELDER_DEFAULTS_2026: KelderConfig2026 = {
  n_animals: 120,
  production_kg_per_animal_day: 70,
  tan_in: 0.65,
  urea_in: 1.7,
  orgN_in: 1.6,
  pitArea_m2_per_animal: 3.5,
  headspaceAirVelocity_m_s: 0.05,
  length_m: 3,
  kL_m_s: 2e-5,
  slatExchange_m3_per_h_per_m2: CALIBRATED.slatExchange_m3_per_h_per_m2,
  barnAir_ug_per_m3: 1700,
  surfacePH_offset: CALIBRATED.pitSurfacePH_offset,
  kinetics: { urease_vmax: 0.6, urease_km: 15, k_min: 0.005, Ea_J_per_mol: 50_000, Ea_min_J_per_mol: 71_000, ...CATTLE_UREASE_PH },
  initial: { mass_kg: 50_000, tan: 2.5, urea: 0, orgN: 1.5 },
  emptying: [],
}

export interface EnvSeries2026 {
  day: number[]
  pH: number[]
  /** Temperatuur van de mest (bulk: hydrolyse, mineralisatie) */
  T_C: number[]
  /** Temperatuur van het mestoppervlak (emissie); ontbreekt = T_C. Verschilt bij mestkoeling */
  T_surface_C?: number[]
}

export interface KelderResult2026 {
  success: boolean
  message: string
  time: number[]
  mass_kg: number[]
  tan: number[]
  urea: number[]
  orgN: number[]
  pH: number[]
  T_C: number[]
  /** Emissiesnelheid [g NH3/dag] */
  emission_gNH3_per_day: number[]
  /** Cumulatieve emissie [kg NH3] */
  cumEmission_kgNH3: number[]
  /**
   * TAN-balans van de hele kelder [kg N/dag] (C2): aanvoer van TAN met de mest (na vloerverlies), ureumhydrolyse en
   * mineralisatie erbij, emissie eraf. d(M·TAN)/dt = aanvoer + hydrolyse + mineralisatie − emissie (behalve bij leegpompen).
   */
  tanFlux_kgN_per_day: { inflow: number[]; hydrolysis: number[]; mineralisation: number[]; emission: number[] }
  /** Leegpompmomenten: modeldag, afgevoerde mest [kg] en samenstelling [g N/kg] */
  removals: { day: number; mass_kg: number; tan: number; urea: number; orgN: number }[]
  /** N-balans aan het eind [kg N] */
  balance: { in_kgN: number; inPit_kgN: number; emitted_kgN: number; removed_kgN: number; floorLost_kgN: number; closure_rel: number }
}

const R = 8.314
/**
 * pH-afhankelijkheid (Gaussisch, relatief t.o.v. het optimum), per diersoort (docs/literatuur/2026 - Literatuurstudie -
 * pH-optimum urease in mest.md): rundvee optimum 7,5 en σ 1,5 (CATTLE_UREASE_PH), varkens 7,0 en σ 0,8 (PIG_UREASE).
 * Kleinvee en paarden volgen rundvee (herbivoren; aanname), pluimvee 7,0 en σ 0,8 (geen bron). Het
 * mineralisatie-optimum (6,8; σ 0,7) is een aanname zonder bron. Effect op de emissie is verwaarloosbaar (< 0,01 %):
 * ureum in de kelder is vrijwel direct omgezet, dus de hydrolysesnelheid is niet beperkend (docs/05 §8.6).
 */
const phEffectUrease = (ph: number, opt = 7.0, sigma = 0.8) => Math.exp(-0.5 * ((ph - opt) / sigma) ** 2)
const phEffectMin = (ph: number) => Math.exp(-0.5 * ((ph - 6.8) / 0.7) ** 2)
const tempEffect = (T_C: number, Ea: number) => Math.exp((-Ea / R) * (1 / (T_C + 273.15) - 1 / 293.15))

/**
 * Omzettingen in de mest [g N/kg/dag]: ureumhydrolyse (Michaelis–Menten) en mineralisatie van
 * organische N (eerste orde), met pH- en temperatuureffect. Ook gebruikt voor de opslag buiten.
 */
export function transformRates(k: KelderKinetics2026, urea_gN_per_kg: number, orgN_gN_per_kg: number, pH: number, T_C: number): { hydrolysis: number; mineralisation: number } {
  const fT = tempEffect(T_C, k.Ea_J_per_mol)
  const urea_mmol_L = (Math.max(urea_gN_per_kg, 0) * 1000) / (2 * MW.N)
  const v = ((k.urease_vmax * urea_mmol_L) / (k.urease_km + urea_mmol_L)) * phEffectUrease(pH, k.urease_pHopt, k.urease_pHsigma) * fT // mmol ureum/kg/min
  return {
    hydrolysis: (v * 2 * MW.N) / 1000 * 1440,
    mineralisation: k.k_min * Math.max(orgN_gN_per_kg, 0) * phEffectMin(pH) * (k.Ea_min_J_per_mol !== undefined ? tempEffect(T_C, k.Ea_min_J_per_mol) : fT),
  }
}

/** Emissie uit de kelder [g N/dag] bij gegeven TAN, pH, T. */
export function pitEmission_gN_per_day(c: KelderConfig2026, tan_gN_per_kg: number, pH: number, T_C: number, barnAir_ug_per_m3 = c.barnAir_ug_per_m3, exchangeFactor = 1): number {
  const A = c.pitArea_m2_per_animal * c.n_animals
  const t = surfaceTransfer({
    tan_mol_per_m3: tan_gN_per_kg_to_mol_per_m3(Math.max(tan_gN_per_kg, 0)),
    pH: pH + (c.surfacePH_offset ?? 0), T_C, airVelocity_m_s: c.headspaceAirVelocity_m_s, length_m: c.length_m, kL_m_s: c.kL_m_s,
  })
  const a = A * t.K_m_s
  const Qx = (c.slatExchange_m3_per_h_per_m2 * exchangeFactor * A) / 3600
  const b = a + Qx > 0 ? (a * Qx) / (a + Qx) : 0
  const C_barn = barnAir_ug_per_m3 / 1e6 / MW.NH3
  return b * (t.cEq_mol_per_m3 - C_barn) * MW.N * 86_400
}

/** Tijdsafhankelijke koppeling met de stal (gebruikt door de keten). */
export interface KelderForcing {
  /** NH3 in de stallucht [µg/m³] als functie van de tijd (dag) */
  barnAir_ug_per_m3?: (t: number) => number
  /** N dat al op de vloer vervluchtigt vóór het de kelder bereikt [g N/dag]; gaat eerst van ureum, dan van TAN af */
  floorLoss_gN_per_day?: (t: number) => number
  /** Fractie van de excretie die in de stal terechtkomt (weiden), als functie van de tijd */
  houseFraction?: (t: number) => number
  /** Factor op de uitwisseling kelder ↔ stal (thermische opwaartse kracht), als functie van de tijd */
  slatExchangeFactor?: (t: number) => number
}

export function runKelder2026(c: KelderConfig2026, env: EnvSeries2026, days: number, forcing: KelderForcing = {}): KelderResult2026 {
  const F0 = c.n_animals * c.production_kg_per_animal_day
  const k = c.kinetics
  const ph = (t: number) => interp(t, env.day, env.pH)
  const temp = (t: number) => interp(t, env.day, env.T_C)
  const tempS = env.T_surface_C ? (t: number) => interp(t, env.day, env.T_surface_C!) : temp
  const barnAir = forcing.barnAir_ug_per_m3 ?? (() => c.barnAir_ug_per_m3)

  const hf = forcing.houseFraction ?? (() => 1)
  const xf = forcing.slatExchangeFactor ?? (() => 1)
  const rhs = (t: number, y: Float64Array): number[] => {
    const [M, tan, urea, org] = y
    const F = F0 * hf(t)
    const pH = ph(t)
    const T = temp(t)
    const { hydrolysis, mineralisation: mineral } = transformRates(k, urea, org, pH, T) // g N/kg/dag
    const E = pitEmission_gN_per_day(c, tan, pH, tempS(t), barnAir(t), xf(t)) // g N/dag (totaal)
    // aanvoer [g N/dag] na aftrek van het vloerverlies (eerst ureum, dan TAN)
    const loss = Math.max(forcing.floorLoss_gN_per_day?.(t) ?? 0, 0)
    const ureaIn = Math.max(F * c.urea_in - loss, 0)
    const tanIn = Math.max(F * c.tan_in - Math.max(loss - F * c.urea_in, 0), 0)
    return [
      F,
      (tanIn - F * tan) / M + hydrolysis + mineral - E / M,
      (ureaIn - F * urea) / M - hydrolysis,
      (F * (c.orgN_in - org)) / M - mineral,
      E,
      F * (c.tan_in + c.urea_in) - tanIn - ureaIn,
      F * (c.tan_in + c.urea_in + c.orgN_in),
    ]
  }

  const events = [...c.emptying].filter((e) => e.day > 0 && e.day < days).sort((a, b) => a.day - b.day)
  const bounds = [0, ...events.map((e) => e.day), days]
  let y = [c.initial.mass_kg, c.initial.tan, c.initial.urea, c.initial.orgN, 0, 0, 0]
  const N0 = c.initial.mass_kg * (c.initial.tan + c.initial.urea + c.initial.orgN)
  let removed_gN = 0
  const removals: KelderResult2026['removals'] = []
  const out = { t: [] as number[], y: [[], [], [], [], [], [], []] as number[][] }

  for (let s = 0; s < bounds.length - 1; s++) {
    const [a, b] = [bounds[s], bounds[s + 1]]
    const nPts = Math.max(2, Math.round(b - a) + 1)
    const sol = solveRK45(rhs, [a, b], y, { tEval: linspace(a, b, nPts), rtol: 1e-6, atol: 1e-8, maxStep: 1 })
    if (!sol.success) return emptyResult(sol.message)
    const skipFirst = s > 0 ? 1 : 0
    for (let i = skipFirst; i < sol.t.length; i++) {
      out.t.push(sol.t[i])
      for (let j = 0; j < 7; j++) out.y[j].push(sol.y[j][i])
    }
    y = sol.y.map((row) => row[row.length - 1])
    if (s < events.length) {
      const f = Math.min(Math.max(events[s].fraction, 0), 1)
      removed_gN += f * y[0] * (y[1] + y[2] + y[3])
      removals.push({ day: events[s].day, mass_kg: f * y[0], tan: y[1], urea: y[2], orgN: y[3] })
      y[0] *= 1 - f
      // registreer de toestand direct na leegpompen
      out.t.push(events[s].day)
      for (let j = 0; j < 7; j++) out.y[j].push(y[j])
    }
  }

  const [M, tan, urea, org, cum, floorLoss, cumIn] = out.y
  const last = out.t.length - 1
  const in_gN = N0 + cumIn[last]
  const inPit = M[last] * (tan[last] + urea[last] + org[last])
  const emitted = cum[last]
  const floorLost = floorLoss[last]
  const closure = (in_gN - inPit - emitted - removed_gN - floorLost) / in_gN

  const flux = { inflow: [] as number[], hydrolysis: [] as number[], mineralisation: [] as number[], emission: [] as number[] }
  out.t.forEach((t, i) => {
    const F = F0 * hf(t)
    const loss = Math.max(forcing.floorLoss_gN_per_day?.(t) ?? 0, 0)
    const r = transformRates(k, urea[i], org[i], ph(t), temp(t))
    flux.inflow.push(Math.max(F * c.tan_in - Math.max(loss - F * c.urea_in, 0), 0) / 1000)
    flux.hydrolysis.push((r.hydrolysis * M[i]) / 1000)
    flux.mineralisation.push((r.mineralisation * M[i]) / 1000)
    flux.emission.push(pitEmission_gN_per_day(c, tan[i], ph(t), tempS(t), barnAir(t), xf(t)) / 1000)
  })

  return {
    success: true,
    message: 'Oplossing succesvol',
    tanFlux_kgN_per_day: flux,
    time: out.t,
    mass_kg: M,
    tan, urea, orgN: org,
    pH: out.t.map(ph),
    T_C: out.t.map(temp),
    emission_gNH3_per_day: flux.emission.map((kg) => (kg * 1000 * MW.NH3) / MW.N),
    cumEmission_kgNH3: cum.map((g) => (g * MW.NH3) / MW.N / 1000),
    removals,
    balance: { in_kgN: in_gN / 1000, inPit_kgN: inPit / 1000, emitted_kgN: emitted / 1000, removed_kgN: removed_gN / 1000, floorLost_kgN: floorLost / 1000, closure_rel: closure },
  }
}

function emptyResult(message: string): KelderResult2026 {
  return {
    success: false, message, time: [], mass_kg: [], tan: [], urea: [], orgN: [], pH: [], T_C: [],
    emission_gNH3_per_day: [], cumEmission_kgNH3: [], removals: [],
    tanFlux_kgN_per_day: { inflow: [], hydrolysis: [], mineralisation: [], emission: [] },
    balance: { in_kgN: NaN, inPit_kgN: NaN, emitted_kgN: NaN, removed_kgN: NaN, floorLost_kgN: NaN, closure_rel: NaN },
  }
}

/** Seizoensverloop (sinus) voor pH en temperatuur, dag 1..N. Fase: maximum rond `peakDay`. */
export function seasonalEnv(days: number, pH_mean: number, pH_amp: number, T_mean: number, T_amp: number, peakDay = 200): EnvSeries2026 {
  const day = Array.from({ length: Math.max(days, 1) + 1 }, (_, i) => i)
  const s = (d: number) => Math.cos((2 * Math.PI * (d - peakDay)) / 365)
  return { day, pH: day.map((d) => pH_mean + pH_amp * s(d)), T_C: day.map((d) => T_mean + T_amp * s(d)) }
}
