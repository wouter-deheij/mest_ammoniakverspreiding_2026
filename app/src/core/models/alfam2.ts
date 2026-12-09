/**
 * ALFAM2: NH₃-emissie na het uitrijden van drijfmest (Hafner et al. 2019; parameterset 3: Hafner et al.
 * 2025, Atmos. Environ. 340:120910; R-pakket ALFAM2 v4, alfam2pars03).
 *
 * Twee TAN-pools op het veld:
 *   F (snel, aan het oppervlak) en S (langzaam, in de bodem/gewas),
 *   dF/dt = −(r1 + r2)·F,   dS/dt = r2·F − (r3 + r5)·S,   emissie j = r1·F + r3·S,
 *   F(0) = f0·TAN, S(0) = (1 − f0)·TAN.
 * Elke primaire parameter volgt uit secundaire parameters β en gecentreerde voorspellers x:
 *   r = 10^(β0 + Σ β·x),  f = 1/(1 + e^−(β0 + Σ β·x)).
 * Centreringsgemiddelden (R-pakket): drogestof 6 %, pH 7,5, luchttemperatuur 13 °C, wind op 2 m 2,7 m/s
 * (als √wind). Referentie: sleepslang (trailing hose), rundveemest.
 *
 * De parameters hieronder zijn uit alfam2pars03.rda gelezen (de tekstversie van tabel 1 in het artikel
 * heeft verschoven regels bij f4 en r5; r5 = 10^−1,8 is vast).
 */

export const ALFAM2_PARS3 = {
  'int.f0': 0.453054505861782,
  'app.mthd.os.f0': -2.89718048754159,
  'app.mthd.cs.f0': -7.09642527728471,
  'man.source.pig.f0': -0.952138037391517,
  'man.dm.f0': 0.499561755333794,
  'int.r1': -1.45119861922659,
  'app.mthd.bc.r1': 0.737141108114668,
  'app.mthd.ts.r1': -0.0739366212617491,
  'man.dm.r1': -0.0330093114494041,
  'man.ph.r1': 0.421212798651476,
  'air.temp.r1': 0.0332118621779895,
  'wind.sqrt.r1': 0.461048696214307,
  'int.r2': -1.16953266153963,
  'rain.rate.r2': 0.601638646982885,
  'int.r3': -2.68829766491157,
  'app.mthd.cs.r3': -0.384396372165378,
  'man.ph.r3': 0.11776977404841,
  'int.r5': -1.8,
  'rain.rate.r5': 0.48425409398828,
} as const

export const ALFAM2_CENTER = { man_dm: 6.0, man_ph: 7.5, air_temp: 13, wind_sqrt: Math.sqrt(2.7) }

/** Toedieningstechniek: bc breedwerpig, th sleepslang (referentie), ts sleepvoet, os zodebemesting (open sleuf), cs gesloten sleuf */
export type AppMethod = 'bc' | 'th' | 'ts' | 'os' | 'cs'
export const APP_METHOD_LABELS: Record<AppMethod, string> = {
  bc: 'Breedwerpig (niet toegestaan in NL)',
  th: 'Sleepslang',
  ts: 'Sleepvoet',
  os: 'Zodebemester (open sleuf)',
  cs: 'Gesloten sleuf (bouwland)',
}

export interface Alfam2Input {
  /** TAN uitgereden [kg N] (ook ureum-N telt mee: dat hydrolyseert op het veld snel) */
  tan_kgN: number
  method: AppMethod
  /** Drogestof mest [%] en pH */
  dm_pct: number
  pH: number
  pig?: boolean
  /** Weer per uur-interval of per dag: temperatuur [°C], wind op 2 m [m/s], neerslag [mm/h]; constant binnen een interval */
  intervals: { hours: number; T_C: number; wind2_m_s: number; rain_mm_h: number }[]
}

export interface Alfam2Result {
  /** Cumulatieve emissie [kg N] en als fractie van de TAN */
  emission_kgN: number
  fraction: number
  /** Cumulatief per interval-eind [kg N] */
  cumulative_kgN: number[]
  f0: number
}

const logistic = (y: number) => 1 / (1 + Math.exp(-y))

/** ALFAM2-rekenkern: pools analytisch per interval met constante voorspellers */
export function alfam2(inp: Alfam2Input): Alfam2Result {
  const P = ALFAM2_PARS3
  const C = ALFAM2_CENTER
  const m = inp.method
  const dm = inp.dm_pct - C.man_dm
  const ph = inp.pH - C.man_ph
  const f0 = logistic(P['int.f0'] + (m === 'os' ? P['app.mthd.os.f0'] : 0) + (m === 'cs' ? P['app.mthd.cs.f0'] : 0) + (inp.pig ? P['man.source.pig.f0'] : 0) + P['man.dm.f0'] * dm)
  let F = f0 * inp.tan_kgN
  let S = (1 - f0) * inp.tan_kgN
  let E = 0
  const cum: number[] = []
  for (const iv of inp.intervals) {
    const ws = Math.sqrt(Math.max(iv.wind2_m_s, 0)) - C.wind_sqrt
    const T = iv.T_C - C.air_temp
    const rain = Math.max(iv.rain_mm_h, 0)
    const r1 = 10 ** (P['int.r1'] + (m === 'bc' ? P['app.mthd.bc.r1'] : 0) + (m === 'ts' ? P['app.mthd.ts.r1'] : 0) + P['man.dm.r1'] * dm + P['man.ph.r1'] * ph + P['air.temp.r1'] * T + P['wind.sqrt.r1'] * ws)
    const r2 = 10 ** (P['int.r2'] + P['rain.rate.r2'] * rain)
    const r3 = 10 ** (P['int.r3'] + (m === 'cs' ? P['app.mthd.cs.r3'] : 0) + P['man.ph.r3'] * ph)
    const r5 = 10 ** (P['int.r5'] + P['rain.rate.r5'] * rain)
    const t = iv.hours
    // analytische oplossing over het interval
    const a = r1 + r2
    const b = r3 + r5
    const eA = Math.exp(-a * t)
    const eB = Math.exp(-b * t)
    const F1 = F * eA
    // S(t) = S0·e^{−bt} + r2·F0·(e^{−at} − e^{−bt})/(b − a)
    const g = Math.abs(b - a) > 1e-12 ? (eA - eB) / (b - a) : t * eA
    const S1 = S * eB + r2 * F * g
    // ∫F = F0(1 − e^{−at})/a ; ∫S = S0(1 − e^{−bt})/b + r2·F0/(b − a)·[(1 − e^{−at})/a − (1 − e^{−bt})/b]
    const intF = (F * (1 - eA)) / a
    const intS = (S * (1 - eB)) / b + (Math.abs(b - a) > 1e-12 ? ((r2 * F) / (b - a)) * ((1 - eA) / a - (1 - eB) / b) : r2 * F * ((1 - eA * (1 + a * t)) / (a * a)))
    E += r1 * intF + r3 * intS
    F = F1
    S = S1
    cum.push(E)
  }
  return { emission_kgN: E, fraction: inp.tan_kgN > 0 ? E / inp.tan_kgN : 0, cumulative_kgN: cum, f0 }
}

/** Wind op 10 m → 2 m (logaritmisch profiel boven gras, z0 = 0,03 m) */
export const wind10to2 = (u10: number) => (u10 * Math.log(2 / 0.03)) / Math.log(10 / 0.03)

export interface FieldSpec {
  on: boolean
  method: AppMethod
  /** Drogestof drijfmest [%] (rundvee ~8–9 %, varkens ~5–7 %) */
  dm_pct: number
  /** Dagen na het uitrijden waarover de emissie telt (ALFAM2: tot 168 h) */
  days: number
}

export const FIELD_DEFAULTS: FieldSpec = { on: true, method: 'os', dm_pct: 8.5, days: 7 }

/** Standaardweer bij het uitrijden als er geen KNMI-reeks is: KNMI-normaal per maand (De Bilt 1991–2020, afgerond) */
export const NORMAL_WEATHER = {
  T_C: [3.6, 3.9, 6.5, 9.8, 13.4, 16.2, 18.4, 18.0, 14.9, 11.1, 7.1, 4.2],
  wind10_m_s: [4.4, 4.3, 4.1, 3.6, 3.4, 3.2, 3.1, 3.0, 3.2, 3.5, 3.9, 4.2],
  rain_mm_day: [2.3, 2.0, 1.8, 1.4, 1.9, 2.3, 2.6, 2.6, 2.6, 2.6, 2.6, 2.6],
}

const MONTH_START = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335]
export const monthOfDay = (calDay: number) => {
  let m = 0
  for (let i = 0; i < 12; i++) if (calDay >= MONTH_START[i]) m = i
  return m
}

/** Emissie van één gift met dagweer (dag 0 = uitrijdag), intervallen van 24 h */
export function applicationEmission(tan_kgN: number, field: FieldSpec, pH: number, weather: { T_C: number; wind10_m_s: number; rain_mm: number }[], pig = false): Alfam2Result {
  return alfam2({
    tan_kgN, method: field.method, dm_pct: field.dm_pct, pH, pig,
    intervals: weather.slice(0, Math.max(field.days, 1)).map((w) => ({ hours: 24, T_C: w.T_C, wind2_m_s: wind10to2(w.wind10_m_s), rain_mm_h: w.rain_mm / 24 })),
  })
}
