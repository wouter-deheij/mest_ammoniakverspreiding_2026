/**
 * KNMI-daggegevens (etmgeg) voor De Bilt (260) en Eelde (280), 2015 – december 2026.
 * Bron: https://www.knmi.nl/nederland-nu/klimatologie/daggegevens (openbaar). Omgerekend naar
 * compacte JSON in src/data (TG etmaalgemiddelde temperatuur, FG etmaalgemiddelde windsnelheid op
 * 10 m, RH etmaalsom neerslag, UG relatieve vochtigheid; KNMI-eenheden 0,1 °C, 0,1 m/s, 0,1 mm, %).
 */
import k260 from '../data/knmi_260.json'
import k280 from '../data/knmi_280.json'
import { annualCycleT, type DailySeries } from './inputs'

interface KnmiFile { station: number; name: string; start: string; end: string; source: string; TG: number[]; FG: number[]; RH: number[]; UG: number[] }

export const KNMI_STATIONS: Record<string, KnmiFile> = { '260': k260 as KnmiFile, '280': k280 as KnmiFile }

const DAY_MS = 86_400_000
const utc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))
export const isoDate = (t: number) => new Date(t).toISOString().slice(0, 10)
export const addDays = (iso: string, n: number) => isoDate(utc(iso) + n * DAY_MS)
/** Dag van het jaar (1 januari = 1) */
export const dayOfYear = (iso: string) => Math.round((utc(iso) - Date.UTC(+iso.slice(0, 4), 0, 1)) / DAY_MS) + 1

export interface DailyWeather {
  date: string[]
  T_C: number[]
  /** Windsnelheid op 10 m [m/s] */
  wind10_m_s: number[]
  rain_mm: number[]
  station: string
  name: string
}

/** Weer van `nDays` dagen vanaf `start` (ISO); buiten de reeks: NaN */
export function knmiWeather(station: string, start: string, nDays: number): DailyWeather {
  const f = KNMI_STATIONS[station]
  if (!f) throw new Error(`Onbekend KNMI-station ${station}`)
  const i0 = Math.round((utc(start) - utc(f.start)) / DAY_MS)
  const pick = (a: number[], s: number) => Array.from({ length: nDays }, (_, k) => {
    const v = a[i0 + k]
    return v === undefined || v === null ? NaN : v * s
  })
  return {
    date: Array.from({ length: nDays }, (_, k) => addDays(start, k)),
    T_C: pick(f.TG, 0.1), wind10_m_s: pick(f.FG, 0.1), rain_mm: pick(f.RH, 0.1),
    station, name: f.name,
  }
}

/** Beschikbare periode van een station */
export const knmiRange = (station: string) => ({ start: KNMI_STATIONS[station].start, end: KNMI_STATIONS[station].end })

/**
 * Dagreeks met KNMI-buitentemperatuur vanaf `start`. De dagnummers lopen door vanaf de kalenderdag van
 * `start` (1 september = 244; > 365 = volgend jaar), zodat weiden en mestafgiftes op kalenderdag werken.
 * De 365 dagen ervóór gaan mee als T_before_C (opwarmen keldermest); ontbreken die, dan de
 * KNMI-normaal (jaarcyclus 3 → 18 °C).
 */
export function knmiSeries(station: string, start: string, nDays: number, pH: number, tan: number): DailySeries & { weather: DailyWeather } {
  const w = knmiWeather(station, start, nDays)
  const missing = w.T_C.findIndex((x) => !Number.isFinite(x))
  if (missing >= 0) throw new Error(`Geen KNMI-gegevens voor ${w.date[missing]} (station ${w.name}: ${knmiRange(station).start} t/m ${knmiRange(station).end})`)
  const before = knmiWeather(station, addDays(start, -365), 365)
  const d0 = dayOfYear(start)
  const T_before_C = before.T_C.map((T, k) => (Number.isFinite(T) ? T : annualCycleT(d0 - 365 + k, 3, 18)))
  return {
    day: w.T_C.map((_, k) => d0 + k),
    T_C: w.T_C,
    pH: w.T_C.map(() => pH),
    tan_gN_per_kg: w.T_C.map(() => tan),
    T_before_C,
    wind10_m_s: w.wind10_m_s,
    rain_mm: w.rain_mm,
    date0: start,
    weather: w,
  }
}

