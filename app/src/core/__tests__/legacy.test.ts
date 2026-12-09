import { describe, expect, it } from 'vitest'
import { simulateDailyEmissionLegacy, type AnimalLegacy, type StalModelParams } from '../legacy/stal'
import { runFedBatchLegacy, type KelderParams } from '../legacy/kelder'
import { concentrationLegacy, depositionFluxLegacy, emissionInfoLegacy, type PlumeModelType, type PlumeParams } from '../legacy/plume'
import { tan_gN_per_kg_to_mol_per_m3 } from '../units'
import stalGolden from '../__golden__/stal_legacy.json'
import kelderGolden from '../__golden__/kelder_legacy.json'
import plumeGolden from '../__golden__/plume_legacy.json'
import { expectAllClose, expectClose } from './helpers'

describe('legacy stal (Ammoniak_uit_Mest_v1_4) = Python', () => {
  for (const g of stalGolden) {
    it(`${g.animal} TAN=${g.TAN_g_per_kg} pH=${g.pH} T=${g.T_C}`, () => {
      const r = simulateDailyEmissionLegacy(
        tan_gN_per_kg_to_mol_per_m3(g.TAN_g_per_kg), g.pH, g.T_C, g.params as StalModelParams, g.EC, g.animal as AnimalLegacy,
      )
      expectClose(r.alpha, g.alpha, 1e-12)
      expectClose(r.emission_g_NH3_per_day, g.emission_g_NH3_per_day, 1e-6)
    })
  }
})

describe('legacy kelder (mestkelder_app_v1_5) = Python', () => {
  for (const g of kelderGolden) {
    it(`${g.animal}, ${g.days} dagen`, () => {
      const r = runFedBatchLegacy(g.params as KelderParams, { day: g.env.day, pH: g.env.pH, T_C: g.env.T_C }, [0, g.days], g.result.time, g.initial)
      expect(r.success).toBe(true)
      const keys = ['volume', 'tan_concentration', 'urea_concentration', 'organic_n_concentration', 'total_tan', 'total_organic_n', 'cumulative_emissions'] as const
      for (const k of keys) expectAllClose(r[k], g.result[k], 1e-5, 1e-6, k)
      // ureum is ~0 na de eerste dag: alleen absolute tolerantie zinvol
      expectAllClose(r.urea_concentration, g.result.urea_concentration, 1e-3, 1e-6, 'urea')
    })
  }
})

describe('legacy pluim (gaussian_models v2.2) = Python', () => {
  it('lijndata voor alle modellen en stabiliteitsklassen', () => {
    for (const g of plumeGolden.lines) {
      const p = g.params as PlumeParams
      for (const z of [0, 1, 3] as const) {
        const exp = g[`z_${z}` as 'z_0' | 'z_1' | 'z_3']
        const act = g.x.map((x: number) => concentrationLegacy(g.model as PlumeModelType, x, p.y_position, z, p))
        expectAllClose(act, exp, 1e-10, 1e-300, `${g.model}/${p.stability_class}/z${z}`)
      }
    }
  })
  it('losse punten met achtergrond en y ≠ 0', () => {
    for (const g of plumeGolden.points) {
      const act = g.xyz.map(([x, y, z]: number[]) => concentrationLegacy(g.model as PlumeModelType, x, y, z, g.params as PlumeParams))
      expectAllClose(act, g.c, 1e-10, 1e-300, g.model)
    }
  })
  it('depositieflux-grid', () => {
    const g = plumeGolden.deposition_flux
    const r = depositionFluxLegacy(g.params as PlumeParams, [50, 1000], [-200, 200], 6)
    expectClose(r.vd, g.vd, 1e-14)
    g.flux.forEach((row: number[], j: number) => expectAllClose(r.flux[j], row, 1e-10, 1e-300, `flux[${j}]`))
  })
  it('emissie-info', () => {
    const g = plumeGolden.emission_info
    const r = emissionInfoLegacy(g.params as PlumeParams)
    expectClose(r.total_emission_gs, g.total_emission_gs, 1e-14)
    expectClose(r.yearly_emission_kg, g.yearly_emission_kg, 1e-12)
  })
})
