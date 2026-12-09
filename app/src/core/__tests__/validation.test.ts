import { describe, expect, it } from 'vitest'
import { validateBarnClimate, validateDairySeasons, validatePitTemperature } from '../models/validation'
import { knmiSeries, knmiWeather, dayOfYear } from '../weather'

describe('KNMI-dagwaarden', () => {
  it('De Bilt en Eelde: reeks 2015 – dec 2026, eenheden °C, m/s, mm', () => {
    const w = knmiWeather('260', '2019-07-25', 1)
    expect(w.T_C[0]).toBeGreaterThan(25) // hittegolf juli 2019
    const s = knmiSeries('280', '2025-09-01', 180, 7.6, 2.5)
    expect(s.day[0]).toBe(244)
    expect(dayOfYear('2025-09-01')).toBe(244)
    expect(s.T_before_C).toHaveLength(365)
    expect(s.wind10_m_s!.every((x) => x >= 0 && x < 25)).toBe(true)
    expect(() => knmiSeries('260', '2014-12-01', 10, 7.6, 2.5)).toThrow()
  })
})

describe('toetsing per seizoen met echt weer (G12)', () => {
  it('staltemperatuur WLR 1286 (83 meetdagen): RMSE < 1,3 °C, |bias| < 0,5 °C, helling 0,7–0,95', () => {
    const v = validateBarnClimate()
    expect(v.points).toHaveLength(83)
    expect(v.rmse).toBeLessThan(1.3)
    expect(Math.abs(v.bias)).toBeLessThan(0.5)
    expect(v.fit.model[0]).toBeGreaterThan(0.7)
    expect(v.fit.model[0]).toBeLessThan(0.95)
  })
  it('keldermesttemperatuur met het weer van Eelde: RMSE < 1,3 °C, |bias| < 0,5 °C', () => {
    const v = validatePitTemperature()
    expect(v.points).toHaveLength(23)
    expect(v.rmse).toBeLessThan(1.3)
    expect(Math.abs(v.bias)).toBeLessThan(0.5)
  })
  it('WLR 1286 zonder weiden: winter het laagst, herfst boven lente (keldermest warm), gemiddeld binnen 15 %', () => {
    const v = validateDairySeasons()
    expect(v.points).toHaveLength(83)
    const pts = v.points.filter((p) => p.grazing_h === 0)
    const m = (s: string, k: 'measured' | 'model') => { const x = pts.filter((p) => p.season === s); return x.reduce((q, p) => q + p[k], 0) / x.length }
    for (const k of ['measured', 'model'] as const) {
      expect(m('winter', k)).toBeLessThan(m('lente', k))
      expect(m('winter', k)).toBeLessThan(m('herfst', k))
    }
    expect(m('herfst', 'model')).toBeGreaterThan(m('lente', 'model'))
    const mean = (k: 'measured' | 'model') => pts.reduce((q, p) => q + p[k], 0) / pts.length
    expect(Math.abs(mean('model') / mean('measured') - 1)).toBeLessThan(0.15)
  })
})
