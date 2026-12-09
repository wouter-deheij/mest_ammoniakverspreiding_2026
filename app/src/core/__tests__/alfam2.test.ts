import { describe, expect, it } from 'vitest'
import { alfam2, applicationEmission, FIELD_DEFAULTS, wind10to2 } from '../models/alfam2'

describe('ALFAM2 parameterset 3 (Hafner et al. 2025)', () => {
  const run = (method: 'th' | 'ts' | 'os' | 'bc' | 'cs', o: Partial<{ T_C: number; wind2_m_s: number; rain_mm_h: number }> = {}, dm = 6, pH = 7.5) =>
    alfam2({ tan_kgN: 100, method, dm_pct: dm, pH, intervals: Array.from({ length: 168 }, () => ({ hours: 1, T_C: 13, wind2_m_s: 2.7, rain_mm_h: 0, ...o })) })
  it('referentie (sleepslang, rundvee, 6 % ds, pH 7,5, 13 °C, 2,7 m/s): f0 = 0,611, r1 = 0,0354/h, ~30 % in 168 h', () => {
    const r = run('th')
    expect(r.f0).toBeCloseTo(1 / (1 + Math.exp(-0.453)), 3)
    expect(r.fraction).toBeGreaterThan(0.25)
    expect(r.fraction).toBeLessThan(0.35)
  })
  it('volgorde technieken: breedwerpig > sleepslang > sleepvoet > zodebemester > gesloten sleuf', () => {
    const f = (['bc', 'th', 'ts', 'os', 'cs'] as const).map((m) => run(m).fraction)
    for (let i = 1; i < f.length; i++) expect(f[i]).toBeLessThan(f[i - 1])
  })
  it('warmer, winderiger, hogere pH en drogestof → meer emissie; regen → minder', () => {
    const b = run('th').fraction
    expect(run('th', { T_C: 20 }).fraction).toBeGreaterThan(b)
    expect(run('th', { wind2_m_s: 5 }).fraction).toBeGreaterThan(b)
    expect(run('th', {}, 8).fraction).toBeGreaterThan(b)
    expect(run('th', {}, 6, 8).fraction).toBeGreaterThan(b)
    expect(run('th', { rain_mm_h: 1 }).fraction).toBeLessThan(b)
  })
  it('intervallen: 7 × 24 h = 168 × 1 h bij constant weer (analytische oplossing); massabalans', () => {
    const d = alfam2({ tan_kgN: 100, method: 'th', dm_pct: 6, pH: 7.5, intervals: Array.from({ length: 7 }, () => ({ hours: 24, T_C: 13, wind2_m_s: 2.7, rain_mm_h: 0 })) })
    expect(d.fraction).toBeCloseTo(run('th').fraction, 10)
    expect(d.cumulative_kgN.every((x, i, a) => i === 0 || x >= a[i - 1])).toBe(true)
    expect(d.emission_kgN).toBeLessThan(100)
  })
  it('wind 10 m → 2 m en dagweer', () => {
    expect(wind10to2(4)).toBeCloseTo(4 * Math.log(2 / 0.03) / Math.log(10 / 0.03), 10)
    const r = applicationEmission(50, FIELD_DEFAULTS, 7.6, Array.from({ length: 7 }, () => ({ T_C: 6, wind10_m_s: 4, rain_mm: 1 })))
    expect(r.fraction).toBeGreaterThan(0.05)
    expect(r.fraction).toBeLessThan(0.25)
  })
})

import { plumeWindFromSeries, windAtHeight } from '../models/plume'
import { knmiSeries } from '../weather'
import { CHAIN_DEFAULTS, runChain } from '../models/chain'

describe('pluimwind uit KNMI', () => {
  it('logprofiel: 10 m blijft gelijk, 2 m lager (z0 0,1: ln20/ln100 = 0,65)', () => {
    expect(windAtHeight(5, 10)).toBeCloseTo(5, 10)
    expect(windAtHeight(5, 2) / 5).toBeCloseTo(Math.log(20) / Math.log(100), 10)
  })
  it('harmonisch gemiddelde ≤ rekenkundig; dagen onder 0,5 m/s tellen als 0,5', () => {
    const w = plumeWindFromSeries([2, 4, 8, 0], 10)!
    expect(w.u10_mean).toBeCloseTo(3.5, 10)
    expect(w.u10_harmonic).toBeCloseTo(4 / (1 / 2 + 1 / 4 + 1 / 8 + 2), 10)
    expect(w.u_m_s).toBeCloseTo(w.u10_harmonic, 10)
  })
  it('keten met KNMI-reeks gebruikt de KNMI-wind voor de pluim; zonder reeks de invoer', () => {
    const s = knmiSeries('260', '2023-09-01', 180, 7.6, 2.5)
    const r = runChain(CHAIN_DEFAULTS, s)
    expect(r.plumeWind).not.toBeNull()
    expect(r.plumeWind!.u10_mean).toBeGreaterThan(2)
    expect(r.plumeWind!.u10_mean).toBeLessThan(6)
    const { wind10_m_s: _w, ...noWind } = s
    const r2 = runChain(CHAIN_DEFAULTS, noWind)
    expect(r2.plumeWind).toBeNull()
    expect(r.plume.concentration_ug_m3(250, 0, 1.5, false)).not.toBeCloseTo(r2.plume.concentration_ug_m3(250, 0, 1.5, false), 3)
  })
})
