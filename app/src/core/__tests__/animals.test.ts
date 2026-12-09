import { describe, expect, it } from 'vitest'
import { ANIMALS, animalSeries, applyAnimalToChain, applyAnimalToStal, excretion_kgN_yr, manureComposition, ravFactor, ravSystems } from '../models/animals'
import { CHAIN_DEFAULTS, runChain } from '../models/chain'
import { STAL_DEFAULTS_2026, stalSteadyState } from '../models/stal'

describe('diersoorten en staltypen', () => {
  it('elk profiel heeft een excretienorm, een traditionele Rav-factor en Rav-stalsystemen', () => {
    for (const a of ANIMALS) {
      expect(excretion_kgN_yr(a), a.id).toBeGreaterThan(0)
      expect(ravFactor(a.ravTraditional), `${a.id} ${a.ravTraditional}`).toBeGreaterThan(0)
      expect(ravSystems(a).length, a.id).toBeGreaterThan(0)
      const m = manureComposition(a)
      expect(m.tan + m.urea + m.orgN).toBeCloseTo(m.total_gN_kg, 10)
    }
  })
  it('keten: N-balans sluit en de emissie ligt binnen een factor 4 van de Rav-referentie', () => {
    for (const a of ANIMALS) {
      const r = runChain(applyAnimalToChain(CHAIN_DEFAULTS, a), animalSeries(a))
      expect(r.success, a.id).toBe(true)
      expect(Math.abs(r.nFlows.closure_rel), a.id).toBeLessThan(1e-6)
      const ratio = r.E_kgNH3_per_animal_year / ravFactor(a.ravTraditional)!
      expect(ratio, `${a.id}: model ${r.E_kgNH3_per_animal_year.toFixed(2)} vs Rav ${ravFactor(a.ravTraditional)}`).toBeGreaterThan(0.25)
      expect(ratio, `${a.id}: model ${r.E_kgNH3_per_animal_year.toFixed(2)} vs Rav ${ravFactor(a.ravTraditional)}`).toBeLessThan(4)
    }
  })
  it('stal: emissie positief, zonder kelder geen kelderemissie', () => {
    for (const a of ANIMALS) {
      const s = stalSteadyState(applyAnimalToStal(STAL_DEFAULTS_2026, a))
      expect(s.E_total_gNH3_per_day, a.id).toBeGreaterThan(0)
      if (a.pitArea_m2 === 0) expect(Math.abs(s.E_pit_gNH3_per_day)).toBe(0)
    }
  })
})
