import { describe, expect, it } from 'vitest'
import { animalById, applyAnimalToChain } from '../models/animals'
import { CHAIN_DEFAULTS, runChain } from '../models/chain'
import { APPLICATION_RULES, applyManurePlan, FIRST_SPREAD_DAY, LAST_SPREAD_DAY, manurePlan, MANURE_PLAN_DEFAULTS, slurryHeight_m } from '../models/manure'
import { seasonalSeries } from '../inputs'
import { animalSeries, OUTDOOR_NL } from '../models/animals'
import { climateSeries, pitTauAt } from '../models/climate'

describe('rekenregel mestafgiftes', () => {
  const c = applyAnimalToChain(CHAIN_DEFAULTS, animalById('melkkoe')!)
  it('2–4 giften binnen 16 feb – 31 aug, aandelen tellen op tot 1, aflopend', () => {
    for (const n of [2, 3, 4] as const) {
      const r = APPLICATION_RULES[n]
      expect(r).toHaveLength(n)
      expect(r.reduce((s, a) => s + a.share, 0)).toBeCloseTo(1, 10)
      for (const a of r) expect(a.day >= FIRST_SPREAD_DAY && a.day <= LAST_SPREAD_DAY).toBe(true)
      for (let i = 1; i < n; i++) expect(r[i].share).toBeLessThan(r[i - 1].share)
    }
  })
  it('evenwicht: na de laatste gift blijft de bodemlaag; jaarvolume = productie', () => {
    const k = c.kelder
    const p = manurePlan(k, { mode: 'regel', count: 3, residueDays: 14 }, 244, 180, c.grazing)
    const P = k.n_animals * k.production_kg_per_animal_day * 365
    expect(p.annualVolume_m3 * 1000).toBeCloseTo(P, 0)
    const last = p.applications[2]
    expect(last.massBefore_kg - last.volume_m3 * 1000).toBeCloseTo(14 * P / 365, 0)
    // 1 september: bodemlaag + mest sinds begin juli (dag 190 → 244)
    expect(p.initialMass_kg).toBeCloseTo((14 + 54) * P / 365, 0)
    // een winterperiode van 180 dagen (1 sep – 27 feb) bevat alleen de eerste gift (eind februari)
    expect(p.emptying).toHaveLength(1)
    expect(p.emptying[0].day).toBe(55 + 365 - 244)
  })
  it('keten: mesthoogte stijgt in de winter en daalt bij de gift; N-balans sluit', () => {
    const days = Array.from({ length: 180 }, (_, i) => 244 + i)
    const s = seasonalSeries(days, { ...OUTDOOR_NL, tan_start: 2.5, tan_end: 2.5, pH_mean: 7.6, pH_trend: 0 })
    const k = applyManurePlan(c.kelder, MANURE_PLAN_DEFAULTS, 244, 180, c.grazing)
    const r = runChain({ ...c, kelder: k }, s)
    expect(r.success).toBe(true)
    const h = r.kelder.mass_kg.map((m) => slurryHeight_m(k, m))
    const iMax = h.indexOf(Math.max(...h))
    expect(h[0]).toBeLessThan(1.5)
    expect(Math.max(...h)).toBeGreaterThan(3)
    expect(h[h.length - 1]).toBeLessThan(0.7 * h[iMax])
    expect(Math.abs(r.nFlows.closure_rel)).toBeLessThan(1e-3)
  })
})

describe('mesthoogte → tijdconstante keldermest', () => {
  const meas: [number, number, number][] = [
    [15, 1, 12.4], [4, 3, 11.5], [19, 5, 12.2], [21, 7, 15.0], [16, 9, 17.6], [3, 11, 15.5],
    [8, 1, 10.7], [12, 2, 9.4], [11, 3, 11.0], [20, 5, 12.3], [4, 8, 17.2], [17, 9, 16.5], [4, 11, 14.1], [27, 1, 8.6], [17, 3, 9.2], [23, 6, 15.2],
    [4, 8, 15.7], [15, 9, 17.9], [6, 10, 15.6], [8, 12, 12.2], [9, 2, 12.3], [2, 3, 11.8], [30, 3, 12.0],
  ]
  const doy = (d: number, m: number) => Math.round((Date.UTC(2021, m - 1, d) - Date.UTC(2021, 0, 1)) / 864e5) + 1
  const a = animalById('melkkoe')!
  const c0 = applyAnimalToChain(CHAIN_DEFAULTS, a)
  const k = applyManurePlan(c0.kelder, MANURE_PLAN_DEFAULTS, 1, 365, c0.grazing)
  const spec = { ...c0.stal.climate!, pitHeight_m: k.heightProfile_m }
  it('τ is klein na het uitrijden en groot bij een volle kelder; jaargemiddelde = τ̄', () => {
    const taus = Array.from({ length: 365 }, (_, i) => pitTauAt(spec, i + 1))
    expect(pitTauAt(spec, 56)).toBeLessThan(0.85 * spec.pitTau_d) // net na de gift eind februari (70 % eruit)
    expect(pitTauAt(spec, 54)).toBeGreaterThan(1.3 * spec.pitTau_d) // volle kelder vlak ervoor
    expect(taus.reduce((s, x) => s + x, 0) / 365).toBeCloseTo(spec.pitTau_d, 6)
    expect(pitTauAt({ ...spec, pitHeightShare: 0 }, 56)).toBe(spec.pitTau_d)
  })
  it('keten met mestafgiftes reproduceert de keldermetingen (RMSE < 1,2 °C, |bias| < 0,5 °C)', () => {
    const s = animalSeries(a)
    const cl = climateSeries(spec, s.day, s.T_C, s.T_before_C)
    const e = meas.map(([d, m, T]) => cl.T_pit_C[doy(d, m) - 1] - T)
    const rmse = Math.sqrt(e.reduce((q, x) => q + x * x, 0) / e.length)
    const bias = e.reduce((q, x) => q + x, 0) / e.length
    expect(rmse).toBeLessThan(1.2)
    expect(Math.abs(bias)).toBeLessThan(0.5)
    // de keten geeft het hoogteprofiel door aan het klimaat
    const r = runChain({ ...c0, kelder: k }, s)
    const rOff = runChain({ ...c0, stal: { ...c0.stal, pitHeightTau: false }, kelder: k }, s)
    expect(r.E_pit_kg.reduce((q, x) => q + x, 0)).not.toBeCloseTo(rOff.E_pit_kg.reduce((q, x) => q + x, 0), 3)
  })
})

describe('keten met KNMI-weer en emissie bij het uitrijden (ALFAM2)', () => {
  it('1 sep 2025 + 200 dagen, De Bilt: gift eind februari, zodebemester 5–25 % van de TAN, deel van de afvoer', async () => {
    const { knmiSeries } = await import('../weather')
    const { FIELD_DEFAULTS } = await import('../models/alfam2')
    const a = animalById('melkkoe')!
    const c0 = applyAnimalToChain(CHAIN_DEFAULTS, a)
    const s = knmiSeries('260', '2025-09-01', 200, 7.6, 2.5)
    const c = { ...c0, field: FIELD_DEFAULTS, kelder: applyManurePlan(c0.kelder, MANURE_PLAN_DEFAULTS, s.day[0], s.day.length, c0.grazing) }
    const r = runChain(c, s)
    expect(r.success).toBe(true)
    expect(r.field).toHaveLength(1)
    const g = r.field[0]
    expect(g.day).toBe(365 + 55)
    expect(g.weatherSource).toBe('KNMI')
    expect(g.fraction).toBeGreaterThan(0.05)
    expect(g.fraction).toBeLessThan(0.25)
    expect(r.nFlows.fieldEmission).toBeLessThan(r.nFlows.removed)
    expect(Math.abs(r.nFlows.closure_rel)).toBeLessThan(1e-3)
    const ts = runChain({ ...c, field: { ...FIELD_DEFAULTS, method: 'ts' } }, s)
    expect(ts.field[0].fraction).toBeGreaterThan(g.fraction)
  })
})
