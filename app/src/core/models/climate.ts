/**
 * Stalklimaat: buitentemperatuur → staltemperatuur, ventilatiedebiet en temperatuur van de keldermest.
 *
 * Warmtebalans van de stallucht (stationair per dag, transmissie verwaarloosd):
 *   ΔT = T_stal − T_buiten = q_s / (ρ·c_p·Q)
 * met q_s de voelbare warmteproductie per dier [W] en Q het ventilatiedebiet per dier [m³/s].
 *  - Natuurlijke ventilatie (open stal, gordijnen): Q loopt lineair op van Q_min (bij T_laag) naar
 *    Q_max (bij T_hoog); de stal is dus 's winters relatief warmer dan buiten en 's zomers bijna gelijk.
 *  - Mechanische ventilatie: de klimaatregeling houdt de streeftemperatuur aan. Q volgt uit de
 *    warmtebalans (begrensd tot [Q_min, Q_max]); onder de streeftemperatuur wordt bijverwarmd.
 * Keldermest: eerste-ordevolger van een mengtemperatuur (stal en bodem),
 *   dT_mest/dt = ((1 − w)·T_stal + w·T_bodem − T_mest) / τ
 * zodat de mest de seizoenen gedempt en vertraagd volgt en vrijwel niet reageert op dagweer.
 *
 * ⚠️ Warmteproductie en ventilatiebereik per diersoort zijn ordes van grootte (CIGR 2002, Heat and
 * moisture production at animal and house levels); voor melkvee zo gekozen dat het gemiddelde
 * temperatuurverschil en debiet overeenkomen met WLR 1286 (stal 3,5 °C warmer, ~1300 m³/h/dier).
 * τ, w en T_bodem zijn getoetst aan 23 keldertemperaturen in drie niet-gekoelde melkveekelders
 * (WLR 1419, WLR 1486; Groningen 2020–2022). Met τ ≈ 57 d, w = 0,3 en T_bodem = 11 °C bij het
 * KNMI-jaarprofiel: RMSE 1,07 °C met constante τ (stal) en 1,09 °C met τ afhankelijk van de mesthoogte
 * (keten met rekenregel mestafgiftes, pitHeightShare 0,5). Een sterkere hoogte-afhankelijkheid (τ ∝ h)
 * past slechter (1,17 °C): beton en bodem onder de mest hebben zelf warmtecapaciteit.
 * Zie docs/literatuur (Buitentemperatuur en drijfmesttemperatuur melkvee).
 */

export type VentMode = 'uit' | 'natuurlijk' | 'mechanisch'

export interface ClimateSpec {
  mode: VentMode
  /** Voelbare warmteproductie per dier [W] */
  sensibleHeat_W: number
  /** Ventilatie per dier [m³/h] */
  Qmin_m3_h: number
  Qmax_m3_h: number
  /** Natuurlijk: buitentemperatuur waarbij Q_min resp. Q_max bereikt wordt [°C] */
  T_low_C: number
  T_high_C: number
  /** Mechanisch: streeftemperatuur [°C] */
  T_set_C: number
  /** Keldermest: tijdconstante [dagen], gewicht bodem [0–1], bodemtemperatuur [°C] */
  pitTau_d: number
  groundWeight: number
  groundT_C: number
  /**
   * Mesthoogte in de kelder per kalenderdag 1..365 [m] (optioneel, uit de rekenregel mestafgiftes).
   * Dan schaalt τ met de hoogte: τ(h) = τ · h / h̄ (h̄ = jaargemiddelde), begrensd tot [0,1; 2,5]·τ.
   */
  pitHeight_m?: number[]
  /** Deel van τ dat met de mesthoogte meeschaalt (0 = constant, 1 = τ ∝ h); rest: beton en bodem. Ontbreekt = 0,5 */
  pitHeightShare?: number
}

/**
 * Uitwisseling kelderlucht ↔ stallucht door thermische opwaartse kracht (Monteny 2000, hoofdstuk 5):
 * gemeten in een melkveestal (32 koeien) Q = 1656 + 447·max(T_kelderlucht − T_buiten, 0) m³/h; bij
 * een negatief verschil blijft de kelderlucht stil liggen en is Q constant. Relatief: factor
 * 1 + s·max(ΔT, 0) op de basisuitwisseling, met s = 447/1656 ≈ 0,27 per °C. De kelderlucht volgt de
 * mest (Monteny 2000); we nemen de mesttemperatuur.
 */
export const slatExchangeFactor = (slope_per_K: number, T_pit_C: number, T_out_C: number) =>
  1 + Math.max(slope_per_K, 0) * Math.max(T_pit_C - T_out_C, 0)

/** Grenzen voor τ(h)/τ */
export const TAU_HEIGHT_RANGE = [0.1, 2.5] as const

/**
 * Tijdconstante van de keldermest op een (doorlopende) dag. Warmtecapaciteit per m² ∝ h, warmte-uitwisseling
 * met stallucht (boven) en bodem (onder) per m² onafhankelijk van h ⇒ τ ∝ h. Een dunne laag na het
 * uitrijden volgt de stal dus snel, een volle kelder traag (Rennie et al. 2018: management bepaalt de
 * mesttemperatuur). Gemiddeld over het jaar blijft τ ≈ de gekalibreerde waarde.
 */
export function pitTauAt(s: ClimateSpec, day: number): number {
  const h = s.pitHeight_m
  if (!h || h.length !== 365) return s.pitTau_d
  const mean = h.reduce((a, b) => a + b, 0) / 365
  if (!(mean > 0)) return s.pitTau_d
  const cal = ((((Math.round(day) - 1) % 365) + 365) % 365)
  const b = Math.min(Math.max(s.pitHeightShare ?? 0.5, 0), 1)
  const r = Math.min(Math.max(1 - b + (b * h[cal]) / mean, TAU_HEIGHT_RANGE[0]), TAU_HEIGHT_RANGE[1])
  return s.pitTau_d * r
}

/** ρ·c_p van lucht [J/m³/K] */
export const RHO_CP = 1.2 * 1005

export const CLIMATE_OFF: ClimateSpec = {
  mode: 'uit', sensibleHeat_W: 0, Qmin_m3_h: 0, Qmax_m3_h: 0, T_low_C: 0, T_high_C: 20, T_set_C: 20, pitTau_d: 55, groundWeight: 0.3, groundT_C: 11,
}

export interface IndoorClimate {
  T_in_C: number
  Q_m3_h: number
  /** Bijverwarming nodig (mechanisch, koud) */
  heated: boolean
}

const dT = (q_W: number, Q_m3_h: number) => (Q_m3_h > 0 ? q_W / (RHO_CP * (Q_m3_h / 3600)) : 0)

/** Staltemperatuur en ventilatie bij een gegeven buitentemperatuur */
export function indoorClimate(s: ClimateSpec, T_out: number): IndoorClimate {
  if (s.mode === 'natuurlijk') {
    const f = Math.min(Math.max((T_out - s.T_low_C) / (s.T_high_C - s.T_low_C || 1), 0), 1)
    const Q = s.Qmin_m3_h + f * (s.Qmax_m3_h - s.Qmin_m3_h)
    return { T_in_C: T_out + dT(s.sensibleHeat_W, Q), Q_m3_h: Q, heated: false }
  }
  if (s.mode === 'mechanisch') {
    // debiet dat precies de streeftemperatuur geeft
    const need = s.T_set_C > T_out ? (s.sensibleHeat_W / (RHO_CP * (s.T_set_C - T_out))) * 3600 : Infinity
    const Q = Math.min(Math.max(need, s.Qmin_m3_h), s.Qmax_m3_h)
    const T = T_out + dT(s.sensibleHeat_W, Q)
    return { T_in_C: Math.max(T, s.T_set_C), Q_m3_h: Q, heated: T < s.T_set_C - 1e-9 }
  }
  return { T_in_C: T_out, Q_m3_h: NaN, heated: false }
}

export interface ClimateSeries {
  T_in_C: number[]
  Q_m3_h: number[]
  T_pit_C: number[]
}

/**
 * Klimaat per dag voor een reeks buitentemperaturen. Beginwaarde van de keldermest:
 *  - met `T_before` (buitentemperatuur van de 365 dagen vóór de reeks): de mest warmt eerst een jaar op;
 *  - anders bij een (bijna) jaarreeks: periodiek evenwicht (de reeks twee keer doorlopen, de tweede telt);
 *  - anders (korte reeks zonder voorgeschiedenis): evenwicht met de eerste dag.
 */
export function climateSeries(s: ClimateSpec, days: number[], T_out: number[], T_before?: number[]): ClimateSeries {
  const ic = T_out.map((T) => indoorClimate(s, T))
  const T_in = ic.map((c) => c.T_in_C)
  const mixOf = (T: number) => (1 - s.groundWeight) * T + s.groundWeight * s.groundT_C
  const mix = T_in.map(mixOf)
  const n = days.length
  const tauOf = (day: number) => Math.max(pitTauAt(s, day), 1e-6)
  const T_pit = new Array<number>(n)
  let Tp: number
  let passes = 1
  // tijdstap naar de eerste dag: 1 dag na T_before, de periodesluiting bij twee doorlopen, anders 0
  let dt0 = 0
  if (T_before && T_before.length) {
    const pre = T_before.map((T) => mixOf(indoorClimate(s, T).T_in_C))
    Tp = pre.reduce((a, b) => a + b, 0) / pre.length
    pre.forEach((m, i) => { Tp += (m - Tp) * (1 - Math.exp(-1 / tauOf(days[0] - pre.length + i))) })
    dt0 = 1
  } else if (n > 1 && days[n - 1] - days[0] >= 300) {
    Tp = mix.reduce((a, b) => a + b, 0) / n
    passes = 2
    dt0 = Math.max(365 - (days[n - 1] - days[0]), 1)
  } else {
    Tp = mix[0] ?? s.groundT_C
  }
  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < n; i++) {
      const dt = i > 0 ? Math.max(days[i] - days[i - 1], 0) : dt0
      Tp += (mix[i] - Tp) * (1 - Math.exp(-dt / tauOf(days[i])))
      T_pit[i] = Tp
    }
  }
  return { T_in_C: T_in, Q_m3_h: ic.map((c) => c.Q_m3_h), T_pit_C: T_pit }
}
