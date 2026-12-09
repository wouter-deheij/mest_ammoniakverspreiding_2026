import { describe, expect, it } from 'vitest'
import { alphaLegacy, fractionNH3, henryNH3_cc, pKaEmerson, equilibriumGasNH3_mol_per_m3 } from '../chemistry'
import golden from '../__golden__/chemistry_alpha_legacy.json'
import { expectClose } from './helpers'

describe('chemistry', () => {
  it('pKa(25 °C) volgens Emerson = 9.246', () => {
    expect(pKaEmerson(298.15)).toBeCloseTo(9.246, 3)
  })
  it('bij pH = pKa is de helft NH3', () => {
    const T = 20
    expectClose(fractionNH3(T, pKaEmerson(T + 273.15)), 0.5)
  })
  it('α legacy is identiek aan Python (calculate_alpha_improved)', () => {
    for (const c of golden) expectClose(alphaLegacy(c.T_C, c.pH, c.EC), c.alpha, 1e-12, 0, `T=${c.T_C} pH=${c.pH} EC=${c.EC}`)
  })
  it('Henry H_cc ligt in het literatuurbereik en stijgt met T', () => {
    expect(henryNH3_cc(10)).toBeGreaterThan(3e-4)
    expect(henryNH3_cc(10)).toBeLessThan(4.5e-4)
    expect(henryNH3_cc(25)).toBeGreaterThan(6e-4)
    expect(henryNH3_cc(25)).toBeLessThan(8e-4)
    expect(henryNH3_cc(30)).toBeGreaterThan(henryNH3_cc(20))
  })
  it('evenwichtsconcentratie standaard melkvee (10 °C, pH 7.8, 2.5 g TAN/kg) is ~mg/m3, niet g/m3', () => {
    const c = equilibriumGasNH3_mol_per_m3((2.5 * 1000) / 14.007, 10, 7.8)
    const mg_per_m3 = c * 17.031 * 1000
    expect(mg_per_m3).toBeGreaterThan(1)
    expect(mg_per_m3).toBeLessThan(100)
  })
})
