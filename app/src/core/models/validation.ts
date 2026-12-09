/**
 * Toetsing per seizoen met echt weer (KNMI-dagwaarden), los van de kalibratie (docs/03 G12).
 *
 * 1. Keldermesttemperatuur: 23 metingen in drie niet-gekoelde melkveekelders in Groningen
 *    (WLR 1419, 2020–21; WLR 1486, 2021–22) tegen het klimaatmodel met het weer van Eelde (280).
 * 2. Stalemissie: 83 meetdagen in 11 ligboxenstallen met roostervloer (WLR 1286, Mosquera et al.
 *    2021; nov 2018 – feb 2020) tegen het stalmodel met het weer van De Bilt (260). Per meetdag
 *    de weide-uren uit het rapport. De bedrijven liggen verspreid over Nederland; De Bilt is een
 *    benadering. Vergeleken worden seizoensgemiddelden en het temperatuureffect (log-lineair).
 */
import kelderData from '../../data/keldertemperaturen.json'
import wlrData from '../../data/wlr1286_metingen.json'
import stalKlimaat from '../../data/wlr1286_stalklimaat.json'
import { addDays, dayOfYear, knmiSeries } from '../weather'
import { climateSeries, indoorClimate } from './climate'
import { animalById, applyAnimalToStal } from './animals'
import { CURRENT, dairyConfig, tempEffect, type CalibParams } from './calibration'
import { GRAZING_FLOOR_EFFECT } from './grazing'
import { dayConfig, seriesConditions, stalSteadyState } from './stal'

export const SEASONS = ['winter', 'lente', 'zomer', 'herfst'] as const
export type Season = (typeof SEASONS)[number]
export const seasonOf = (iso: string): Season => {
  const m = +iso.slice(5, 7)
  return m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'lente' : m <= 8 ? 'zomer' : 'herfst'
}
const daysBetween = (a: string, b: string) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86_400_000)

export interface PitTempValidation {
  points: { site: string; date: string; measured: number; model: number }[]
  rmse: number
  bias: number
  /** Modelreeks voor de grafiek */
  series: { date: string[]; T_out: number[]; T_pit: number[] }
}

/** Keldermesttemperatuur met het weer van Eelde (constante τ, zoals op de Stal-pagina) */
export function validatePitTemperature(p: CalibParams = CURRENT, station = '280'): PitTempValidation {
  const start = '2019-09-01'
  const n = daysBetween(start, '2022-04-30') + 1
  const s = knmiSeries(station, start, n, 7.6, 2.5)
  const a = animalById('melkkoe')!
  const clim = { ...applyAnimalToStal(dairyConfig(p), a, 1, undefined, p.pitTau_d).climate! }
  const cl = climateSeries(clim, s.day, s.T_C, s.T_before_C)
  const points = (kelderData as { site: string; date: string; T_pit: number }[]).map((m) => ({
    site: m.site, date: m.date, measured: m.T_pit, model: cl.T_pit_C[daysBetween(start, m.date)],
  }))
  const e = points.map((x) => x.model - x.measured)
  return {
    points,
    rmse: Math.sqrt(e.reduce((q, x) => q + x * x, 0) / e.length),
    bias: e.reduce((q, x) => q + x, 0) / e.length,
    series: { date: s.weather.date, T_out: s.T_C, T_pit: cl.T_pit_C },
  }
}

export interface EmissionValidation {
  points: { loc: string; date: string; season: Season; T_out: number; T_out_knmi: number; grazing_h: number; measured: number; model: number }[]
  seasons: { season: Season; n: number; T_out: number; measured: number; model: number }[]
  /** Temperatuureffect [%/°C] (log-lineair op de buitentemperatuur van de meetdag) */
  Teffect: { measured: number; model: number }
  mean: { measured: number; model: number }
}

/** Stalemissie melkvee op de meetdagen van WLR 1286, met het weer van De Bilt */
export function validateDairySeasons(p: CalibParams = CURRENT, station = '260'): EmissionValidation {
  const meas = wlrData as { loc: string; date: string; T_out: number; grazing_h: number; E: number }[]
  const start = '2018-09-01'
  const n = daysBetween(start, '2020-03-31') + 1
  const s = knmiSeries(station, start, n, 7.6, 2.5)
  const cfg = dairyConfig(p)
  const points = meas.map((m) => {
    const i = daysBetween(start, m.date)
    const d = seriesConditions(cfg, s, i)
    const r = stalSteadyState(dayConfig(cfg, { ...d, houseFraction: 1 - GRAZING_FLOOR_EFFECT * m.grazing_h / 24 }))
    return { loc: m.loc, date: m.date, season: seasonOf(m.date), T_out: m.T_out, T_out_knmi: s.T_C[i], grazing_h: m.grazing_h, measured: m.E, model: r.E_kgNH3_per_animal_year }
  })
  const mean = (a: number[]) => a.reduce((q, x) => q + x, 0) / Math.max(a.length, 1)
  const seasons = SEASONS.map((season) => {
    const sel = points.filter((x) => x.season === season)
    return { season, n: sel.length, T_out: mean(sel.map((x) => x.T_out)), measured: mean(sel.map((x) => x.measured)), model: mean(sel.map((x) => x.model)) }
  })
  return {
    points, seasons,
    Teffect: { measured: tempEffect(points.map((x) => x.T_out), points.map((x) => x.measured)), model: tempEffect(points.map((x) => x.T_out), points.map((x) => x.model)) },
    mean: { measured: mean(points.map((x) => x.measured)), model: mean(points.map((x) => x.model)) },
  }
}

export interface BarnClimateValidation {
  points: { loc: string; date: string; T_out: number; T_in: number; Q: number; T_in_model: number; Q_model: number }[]
  rmse: number
  bias: number
  /** Lineaire regressie T_binnen = a·T_buiten + b, gemeten en model */
  fit: { measured: [number, number]; model: [number, number] }
}

/**
 * Staltemperatuur en ventilatie: 83 meetdagen in 11 roostervloerstallen (WLR 1286, tabellen WLRx.3/x.4;
 * rapport: T_binnen = 0,81·T_buiten + 5,60, R² 0,93 over alle locaties) tegen indoorClimate.
 */
export function validateBarnClimate(): BarnClimateValidation {
  const cl = animalById('melkkoe')!.climate
  const points = (stalKlimaat as { loc: string; date: string; T_in: number; T_out: number; Q: number }[]).map((p) => {
    const m = indoorClimate(cl, p.T_out)
    return { ...p, T_in_model: m.T_in_C, Q_model: m.Q_m3_h }
  })
  const e = points.map((p) => p.T_in_model - p.T_in)
  const reg = (y: number[]): [number, number] => {
    const x = points.map((p) => p.T_out)
    const mx = x.reduce((q, v) => q + v, 0) / x.length
    const my = y.reduce((q, v) => q + v, 0) / y.length
    const a = x.reduce((q, v, i) => q + (v - mx) * (y[i] - my), 0) / x.reduce((q, v) => q + (v - mx) ** 2, 0)
    return [a, my - a * mx]
  }
  return {
    points,
    rmse: Math.sqrt(e.reduce((q, x) => q + x * x, 0) / e.length),
    bias: e.reduce((q, x) => q + x, 0) / e.length,
    fit: { measured: reg(points.map((p) => p.T_in)), model: reg(points.map((p) => p.T_in_model)) },
  }
}

/** Kalenderdag van een ISO-datum (hulp voor de UI) */
export const calendarDayOf = (iso: string) => dayOfYear(iso)
export { addDays }
