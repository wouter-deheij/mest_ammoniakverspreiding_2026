import { describe, expect, it } from 'vitest'
import { CLIMATE_OFF, climateSeries, indoorClimate, RHO_CP, slatExchangeFactor, type ClimateSpec } from '../models/climate'
import { animalById, animalSeries, applyAnimalToStal, OUTDOOR_NL } from '../models/animals'
import { seasonalSeries } from '../inputs'
import { STAL_DEFAULTS_2026, seriesClimate, stalFromSeries } from '../models/stal'

const nat: ClimateSpec = { ...CLIMATE_OFF, mode: 'natuurlijk', sensibleHeat_W: 1600, Qmin_m3_h: 600, Qmax_m3_h: 2000, T_low_C: 0, T_high_C: 20 }
const mech: ClimateSpec = { ...CLIMATE_OFF, mode: 'mechanisch', sensibleHeat_W: 100, Qmin_m3_h: 8, Qmax_m3_h: 80, T_set_C: 23 }

describe('stalklimaat', () => {
  it('warmtebalans: ΔT = q/(ρ·c_p·Q); natuurlijk: ΔT daalt als het warmer wordt', () => {
    const c = indoorClimate(nat, 11.1)
    expect(c.T_in_C - 11.1).toBeCloseTo(1600 / (RHO_CP * (c.Q_m3_h / 3600)), 10)
    expect(c.T_in_C - 11.1).toBeGreaterThan(3) // WLR 1286: stal ~3,5 °C warmer
    expect(c.T_in_C - 11.1).toBeLessThan(4)
    expect(indoorClimate(nat, 0).T_in_C - 0).toBeGreaterThan(indoorClimate(nat, 20).T_in_C - 20)
  })
  it('mechanisch: streeftemperatuur bij koud weer (bijverwarming), Q_max bij warm weer', () => {
    const cold = indoorClimate(mech, -10)
    expect(cold.T_in_C).toBeCloseTo(23, 6)
    const mild = indoorClimate(mech, 10)
    expect(mild.T_in_C).toBeCloseTo(23, 6)
    expect(mild.Q_m3_h).toBeGreaterThan(8)
    const hot = indoorClimate(mech, 28)
    expect(hot.Q_m3_h).toBe(80)
    expect(hot.T_in_C).toBeGreaterThan(28)
  })
  it('keldermest volgt gedempt en vertraagd; periodiek evenwicht', () => {
    const days = Array.from({ length: 365 }, (_, i) => i + 1)
    const T = days.map((d) => 10 - 7 * Math.cos((2 * Math.PI * (d - 15)) / 365))
    const cs = climateSeries({ ...nat, pitTau_d: 60 }, days, T)
    const amp = (x: number[]) => (Math.max(...x) - Math.min(...x)) / 2
    expect(amp(cs.T_pit_C)).toBeLessThan(0.6 * amp(cs.T_in_C))
    const argmax = (x: number[]) => x.indexOf(Math.max(...x))
    expect(argmax(cs.T_pit_C)).toBeGreaterThan(argmax(cs.T_in_C) + 20)
    expect(Math.abs(cs.T_pit_C[0] - cs.T_pit_C[364])).toBeLessThan(0.3)
  })
  it('stal met klimaat: varkens (mechanisch) houden in de winter de streeftemperatuur', () => {
    const a = animalById('vleesvarken')!
    const c = applyAnimalToStal(STAL_DEFAULTS_2026, a)
    const s = animalSeries(a)
    expect(seriesClimate(c, s)!.T_in_C[10]).toBeCloseTo(23, 6) // januari
    const r = stalFromSeries(c, s)
    expect(r[10].E_total_gNH3_per_day).toBeGreaterThan(0)
  })
})

describe('keldermesttemperatuur getoetst aan metingen (docs/literatuur, 2026)', () => {
  // niet-gekoelde referentiekelders melkvee, Groningen: WLR 1419 (B1, B2; 2020–21) en WLR 1486 (Nieuw Beerta; 2021–22)
  const meas: [number, number, number][] = [
    [15, 1, 12.4], [4, 3, 11.5], [19, 5, 12.2], [21, 7, 15.0], [16, 9, 17.6], [3, 11, 15.5],
    [8, 1, 10.7], [12, 2, 9.4], [11, 3, 11.0], [20, 5, 12.3], [4, 8, 17.2], [17, 9, 16.5], [4, 11, 14.1], [27, 1, 8.6], [17, 3, 9.2], [23, 6, 15.2],
    [4, 8, 15.7], [15, 9, 17.9], [6, 10, 15.6], [8, 12, 12.2], [9, 2, 12.3], [2, 3, 11.8], [30, 3, 12.0],
  ]
  const doy = (d: number, m: number) => Math.round((Date.UTC(2021, m - 1, d) - Date.UTC(2021, 0, 1)) / 864e5) + 1
  it('melkkoe met KNMI-jaarprofiel: RMSE < 1,2 °C, bias < 0,5 °C; begint op 1 september warm', () => {
    const a = animalById('melkkoe')!
    const s = animalSeries(a)
    const cl = seriesClimate(applyAnimalToStal(STAL_DEFAULTS_2026, a), s)!
    const e = meas.map(([d, m, T]) => cl.T_pit_C[doy(d, m) - 1] - T)
    const rmse = Math.sqrt(e.reduce((q, x) => q + x * x, 0) / e.length)
    const bias = e.reduce((q, x) => q + x, 0) / e.length
    expect(rmse).toBeLessThan(1.2)
    expect(Math.abs(bias)).toBeLessThan(0.5)
    // een reeks van 180 dagen vanaf 1 september (dag 244) warmt vooraf op en begint op dezelfde mesttemperatuur
    const days = Array.from({ length: 180 }, (_, k) => 244 + k)
    const w = seasonalSeries(days, { ...OUTDOOR_NL, tan_start: 2.5, tan_end: 2.5, pH_mean: 7.6, pH_trend: 0 })
    expect(w.T_before_C?.length).toBe(365)
    const clW = seriesClimate(applyAnimalToStal(STAL_DEFAULTS_2026, a), w)!
    expect(Math.abs(clW.T_pit_C[0] - cl.T_pit_C[243])).toBeLessThan(0.2)
    expect(clW.T_pit_C[0]).toBeGreaterThan(15.5)
  })
})

describe('uitwisseling kelder ↔ stal door temperatuurverschil (Monteny 2000)', () => {
  it('constant bij kelder kouder dan buiten, lineair daarboven; 1656 + 447·ΔT', () => {
    expect(slatExchangeFactor(0.27, 10, 15)).toBe(1)
    expect(slatExchangeFactor(447 / 1656, 18, 8) * 1656).toBeCloseTo(1656 + 4470, 6)
    expect(slatExchangeFactor(-1, 18, 8)).toBe(1)
  })
  it('melkkoe: in de winter meer kelderemissie dan zonder het effect, in de zomer vrijwel gelijk', () => {
    const a = animalById('melkkoe')!
    const s = animalSeries(a)
    const on = applyAnimalToStal(STAL_DEFAULTS_2026, a)
    const off = { ...on, slatExchangeSlope_per_K: 0 }
    const pit = (c: typeof on, d: number) => stalFromSeries(c, s)[d - 1].E_pit_gNH3_per_day
    expect(pit(on, 15) / pit(off, 15)).toBeGreaterThan(1.08) // januari: kelder ~11 °C, buiten 3 °C; de overdracht aan het mestoppervlak beperkt
    expect(pit(on, 200) / pit(off, 200)).toBeLessThan(1.05) // juli: kelder ≈ buiten
  })
})
