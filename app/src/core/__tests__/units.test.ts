import { describe, expect, it } from 'vitest'
import * as U from '../units'
import { expectClose } from './helpers'

describe('units', () => {
  it('g N <-> g NH3 is omkeerbaar en heeft verhouding 17.031/14.007', () => {
    expectClose(U.gN_to_gNH3(14.007), 17.031)
    expectClose(U.gNH3_to_gN(U.gN_to_gNH3(3.3)), 3.3)
  })
  it('TAN g/kg <-> mol/m3', () => {
    expectClose(U.tan_gN_per_kg_to_mol_per_m3(14.007), 1000)
    expectClose(U.tan_mol_per_m3_to_gN_per_kg(U.tan_gN_per_kg_to_mol_per_m3(2.5)), 2.5)
  })
  it('ureum: 2 N-atomen per molecuul', () => {
    expectClose(U.urea_gN_per_kg_to_mmolUrea_per_L(28.014), 1000)
  })
  it('ppm <-> mg/m3 voor NH3 (1 ppm ≈ 0.708 mg/m3 bij 20 °C)', () => {
    expectClose(U.nh3_ppm_to_mg_per_m3(1, 20), 0.708, 2e-3)
    expectClose(U.nh3_mg_per_m3_to_ppm(U.nh3_ppm_to_mg_per_m3(12.3, 5), 5), 12.3)
  })
  it('12 kg/koe/jaar ≈ 0.00038 g/s (waarde uit de pluim-scenario’s)', () => {
    expectClose(U.kg_per_year_to_g_per_s(12), 0.00038, 0.01)
    expectClose(U.g_per_s_to_kg_per_year(U.kg_per_year_to_g_per_s(7)), 7)
  })
  it('depositie: 1 kg NH3/ha/jr ≈ 58.7 mol N/ha/jr', () => {
    const f = 1 / (U.SECONDS_PER_YEAR * 10) // g/m2/s die 1 kg/ha/jr geeft
    expectClose(U.flux_gNH3_per_m2_s_to_kgNH3_per_ha_year(f), 1)
    expect(U.flux_gNH3_per_m2_s_to_molN_per_ha_year(f)).toBeCloseTo(1000 / 17.031, 6)
  })
})
