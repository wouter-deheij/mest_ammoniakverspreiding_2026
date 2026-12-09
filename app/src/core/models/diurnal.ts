/**
 * Dagritme: uurlijkse stalberekening (quasi-stationair per uur) binnen één dag.
 *  - Luchttemperatuur: cosinus rond het daggemiddelde met piek om T_piek (standaard 15 h).
 *  - Ventilatie: relatieve cosinus in fase met de temperatuur (natuurlijke ventilatie).
 *  - Urineringen: overdag actiever dan 's nachts; tijdens het melken geen urineringen in de stal.
 *    Het aantal urineringen per dag blijft gelijk (genormaliseerd).
 *  - Luchtsnelheid op vloerniveau optioneel uit de temperatuur (Monteny 2000, vgl. 3.12):
 *      v = 0.05 + 0.0125·(T − 5 °C)   [m/s], minimaal 0.05.
 * De kelder (mesttemperatuur en TAN) volgt het dagritme niet. Een plas gaat ~10 uur mee, dus de
 * vloer 'onthoudt' de urineringen van de voorgaande uren. Daarom gebruikt de vloer per uur een
 * effectief urineringstempo: het exponentieel gewogen gemiddelde over de voorgaande uren met de
 * levensduur van een plas als tijdconstante (periodiek over de dag). Het daggemiddelde blijft gelijk.
 */
import { stalSteadyState, type StalConfig, type StalSteadyState } from './stal'
import { puddleLifetime_h } from './vloer'

/** Exponentieel gewogen (periodiek) voortschrijdend gemiddelde met tijdconstante tau [h] */
export function smoothPeriodic(f: number[], tau_h: number): number[] {
  if (!(tau_h > 0)) return f.slice()
  const n = f.length
  const w = Array.from({ length: 10 * n }, (_, j) => Math.exp(-j / tau_h))
  const W = w.reduce((a, b) => a + b, 0)
  return f.map((_, i) => w.reduce((acc, wj, j) => acc + wj * f[(((i - j) % n) + n) % n], 0) / W)
}

export interface DiurnalSpec {
  T_amplitude_C: number
  T_peak_h: number
  /** Relatieve amplitude van de ventilatie (0.3 = ±30 %) */
  vent_amplitude_rel: number
  /** Begin van de melkbeurten [h] en duur [h] */
  milkingStart_h: number[]
  milkingDuration_h: number
  /** Verhouding urineeractiviteit dag (7–19 h) t.o.v. nacht */
  dayNightActivity: number
  /** Luchtsnelheid op vloerniveau uit de temperatuur (Monteny 2000) */
  airVelocityFromT: boolean
}

export const DIURNAL_DEFAULTS: DiurnalSpec = {
  T_amplitude_C: 3,
  T_peak_h: 15,
  vent_amplitude_rel: 0.3,
  milkingStart_h: [6, 17],
  milkingDuration_h: 1.5,
  dayNightActivity: 1.5,
  airVelocityFromT: false,
}

export const airVelocityMonteny_m_s = (T_C: number) => Math.max(0.05 + 0.0125 * (T_C - 5), 0.05)

/** Profielen per uur (midden van het uur) */
export function diurnalProfile(s: DiurnalSpec) {
  const hours = Array.from({ length: 24 }, (_, h) => h + 0.5)
  const cos = hours.map((h) => Math.cos((2 * Math.PI * (h - s.T_peak_h)) / 24))
  const milking = (h: number) => s.milkingStart_h.some((m) => {
    const d = (((h - m) % 24) + 24) % 24
    return d < s.milkingDuration_h
  })
  const raw = hours.map((h) => (milking(h) ? 0 : h >= 7 && h < 19 ? s.dayNightActivity : 1))
  const mean = raw.reduce((a, b) => a + b, 0) / 24
  return {
    hours,
    dT: cos.map((c) => s.T_amplitude_C * c),
    ventFactor: cos.map((c) => Math.max(1 + s.vent_amplitude_rel * c, 0.05)),
    urinationFactor: raw.map((r) => (mean > 0 ? r / mean : 1)),
  }
}

export interface DiurnalResult {
  hours: number[]
  T_C: number[]
  /** Urineringen per uur (relatief) en het effectieve tempo voor de vloer (relatief) */
  urinationFactor: number[]
  urinationFactorEff: number[]
  ventFactor: number[]
  hourly: StalSteadyState[]
  /** Emissie per uur [g NH3/h] */
  E_floor_g_h: number[]
  E_pit_g_h: number[]
  /** Dagtotaal uit de uurwaarden, uitgaande lucht [g NH3/dag] (vloer/kelder per uur zijn de bronnen, vóór een luchtwasser) */
  E_total_g_day: number
}

/**
 * @param c stalconfiguratie voor de dag (daggemiddelde condities)
 */
export function stalDiurnal(c: StalConfig, s: DiurnalSpec): DiurnalResult {
  const p = diurnalProfile(s)
  const T = p.dT.map((d) => c.airT_C + d)
  const tau = c.puddle ? puddleLifetime_h(c.puddle) : 0
  const uf = smoothPeriodic(p.urinationFactor, tau)
  const hourly = p.hours.map((_, i) => {
    const Th = T[i]
    const cfg: StalConfig = {
      ...c,
      airT_C: Th,
      ventilation_m3_per_h_per_animal: c.ventilation_m3_per_h_per_animal * p.ventFactor[i],
      floor: { ...c.floor, T_C: Th, airVelocity_m_s: s.airVelocityFromT ? airVelocityMonteny_m_s(Th) : c.floor.airVelocity_m_s },
      puddle: c.puddle && { ...c.puddle, urinations_per_animal_day: c.puddle.urinations_per_animal_day * uf[i] },
    }
    return stalSteadyState(cfg)
  })
  const E_floor_g_h = hourly.map((h) => h.E_floor_gNH3_per_day / 24)
  const E_pit_g_h = hourly.map((h) => h.E_pit_gNH3_per_day / 24)
  return {
    hours: p.hours,
    T_C: T,
    urinationFactor: p.urinationFactor,
    urinationFactorEff: uf,
    ventFactor: p.ventFactor,
    hourly,
    E_floor_g_h,
    E_pit_g_h,
    // uitgaande lucht (na een eventuele luchtwasser); zonder wasser = vloer + kelder (stationaire massabalans)
    E_total_g_day: hourly.reduce((a, h) => a + h.E_total_gNH3_per_day / 24, 0),
  }
}
