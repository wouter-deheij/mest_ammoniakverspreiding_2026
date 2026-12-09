import { describe, expect, it } from 'vitest'
import { depositionOverRect, emission_gNH3_s_to_molN_yr } from '../models/area'
import { AnnualPlume, independentStats, NL_INDICATIVE } from '../models/meteo'
import { PLUME_DEFAULTS_2026, Plume2026 } from '../models/plume'
import { flux_gNH3_per_m2_s_to_molN_per_ha_year, molN_to_kgN } from '../units'
import { expectClose } from './helpers'

const { u_m_s: _u, stability: _s, ...BASE } = PLUME_DEFAULTS_2026
const STATS = independentStats(NL_INDICATIVE.sectorPct, NL_INDICATIVE.classPct, NL_INDICATIVE.uClass)

describe('depositie-integraal over een gebied', () => {
  it('constante depositie: totaal = waarde × oppervlak', () => {
    const r = depositionOverRect(() => 100, { cx_m: 0, cy_m: 0, width_m: 200, height_m: 500 }, 10)
    expectClose(r.area_ha, 10, 1e-12)
    expectClose(r.total_molN_yr, 1000, 1e-12)
    expectClose(r.total_kgN_yr, molN_to_kgN(1000), 1e-12)
    expectClose(r.mean_molN_ha_yr, 100, 1e-12)
  })
  it('vierkant rond de stal: tussen de cirkel erbinnen en de cirkel erom', () => {
    const ap = new AnnualPlume(BASE, STATS)
    const R = 1000
    const sq = depositionOverRect((x, y) => ap.deposition_molN_ha_yr(x, y), { cx_m: 0, cy_m: 0, width_m: 2 * R, height_m: 2 * R }, 120,
      emission_gNH3_s_to_molN_yr(BASE.Q_g_s))
    expect(sq.fractionOfEmission!).toBeGreaterThan(ap.depositedFractionWithin(R) * 0.98)
    expect(sq.fractionOfEmission!).toBeLessThan(ap.depositedFractionWithin(R * Math.SQRT2) * 1.02)
  })
  it('cumulatieve depositiecurve stijgt monotoon en eindigt op depositedFractionWithin', () => {
    const ap = new AnnualPlume(BASE, STATS)
    const c = ap.depositionCurve(2000, 80, 72)
    for (let i = 1; i < c.cumFraction.length; i++) expect(c.cumFraction[i]).toBeGreaterThanOrEqual(c.cumFraction[i - 1])
    expectClose(c.cumFraction[c.cumFraction.length - 1], ap.depositedFractionWithin(2000, 80, 72), 1e-12)
  })
})

describe('achtergrond', () => {
  it('achtergronddepositie = v_d · (C_achtergrond − χ_eff) + nat, optelbaar bij de bijdrage van de stal', () => {
    const p = new Plume2026({ ...PLUME_DEFAULTS_2026, background_ug_m3: 7 })
    // canopymodel: χ_eff = (R_c/R_s)·χ_s, in klasse D huidmondjes half open
    expect(p.chiEff_ug_m3).toBeGreaterThan(0)
    expectClose(p.chiEff_ug_m3, (p.Rc_s_m / p.Rs_s_m) * p.chiS_ug_m3, 1e-12)
    const dry = flux_gNH3_per_m2_s_to_molN_per_ha_year(p.vd_m_s * (7 - p.chiEff_ug_m3) * 1e-6)
    expectClose(p.backgroundDryDeposition_molN_ha_yr, dry, 1e-12)
    // natte depositie uit de concentratie: 245 + 11,1 · 7
    const wet = 245 + 11.1 * 7
    expectClose(p.wetDeposition_molN_ha_yr, wet, 1e-12)
    const bg = dry + wet
    expectClose(p.backgroundDeposition_molN_ha_yr, bg, 1e-12)
    expectClose(p.deposition_molN_ha_yr(300, 0, true) - p.deposition_molN_ha_yr(300, 0), bg, 1e-9)
    expectClose(p.concentration_ug_m3(300, 0, 1.5) - p.concentration_ug_m3(300, 0, 1.5, false), 7, 1e-9)
    const ap = new AnnualPlume({ ...BASE, background_ug_m3: 7 }, STATS)
    // jaargemiddeld: Σ f·v_d·(C − χ_eff) over sectoren en stabiliteitsklassen = v̄_d·(C − χ̄_eff) met χ̄ v_d-gewogen
    expectClose(ap.deposition_molN_ha_yr(-400, 100, true) - ap.deposition_molN_ha_yr(-400, 100), flux_gNH3_per_m2_s_to_molN_per_ha_year(ap.vd_m_s * (7 - ap.chiEff_ug_m3) * 1e-6) + 245 + 11.1 * 7, 1e-9)
  })
  it('typische achtergrond (9 µg/m³, canopymodel, gemiddeld over de KNMI-windrozen): droog 10–12 en nat 4–6 kg N/ha/jaar, bruto v_d 0,85–1,2 cm/s', async () => {
    const { statsFromRose } = await import('../models/meteo')
    const rose = (await import('../../data/knmi_windrozen.json')).default as unknown as { stations: Record<string, { years: Record<string, Parameters<typeof statsFromRose>[0][number]> }> }
    const aps = Object.values(rose.stations).map((st) => new AnnualPlume({ ...BASE, background_ug_m3: 9 }, statsFromRose(Object.values(st.years))))
    const mean = (f: (a: AnnualPlume) => number) => aps.reduce((q, a) => q + f(a), 0) / aps.length
    const dry = mean((a) => molN_to_kgN(a.backgroundDryDeposition_molN_ha_yr))
    const wet = mean((a) => molN_to_kgN(a.wetDeposition_molN_ha_yr))
    expect(dry).toBeGreaterThan(10)
    expect(dry).toBeLessThan(12)
    expect(mean((a) => a.vd_m_s)).toBeGreaterThan(0.0085)
    expect(mean((a) => a.vd_m_s)).toBeLessThan(0.012)
    expect(wet).toBeGreaterThan(4)
    expect(wet).toBeLessThan(6)
  }, 60_000)
  it('compensatiepunt: vast of uit Γ_s; oude configuratie zonder `mode` rekent met Γ_s', async () => {
    const { chiC_ug_m3, compensationPoint_ug_m3: cp } = await import('../models/deposition')
    expect(chiC_ug_m3({ on: true, mode: 'vast', chi_ug_m3: 5, gammaS: 190, T_C: 12 })).toBe(5)
    expect(chiC_ug_m3({ on: false, mode: 'vast', chi_ug_m3: 5, gammaS: 190, T_C: 12 })).toBe(0)
    expect(chiC_ug_m3({ on: true, gammaS: 416, T_C: 15 })).toBeCloseTo(cp(416, 15), 12)
  })
  it('natte depositie: uit = 0, verdamping verlaagt evenredig, stal ongewijzigd; oude configuratie zonder `wet` = uit', () => {
    const on = new Plume2026({ ...PLUME_DEFAULTS_2026, wet: { on: true, molN_ha_yr: 400, evaporation: 0.25 } })
    expectClose(on.wetDeposition_molN_ha_yr, 300, 1e-12)
    const off = new Plume2026({ ...PLUME_DEFAULTS_2026, wet: { on: false, molN_ha_yr: 400, evaporation: 0 } })
    expect(off.wetDeposition_molN_ha_yr).toBe(0)
    const { wet: _w, ...old } = PLUME_DEFAULTS_2026
    expect(new Plume2026(old).wetDeposition_molN_ha_yr).toBe(0)
    expectClose(on.deposition_molN_ha_yr(300, 0), off.deposition_molN_ha_yr(300, 0), 1e-12)
    // standaard: 245 + 11,1 · 9 = 345 mol ≈ 4,8 kg N/ha/jaar (F4I P2, fig. 5.8)
    expectClose(new Plume2026(PLUME_DEFAULTS_2026).wetDeposition_molN_ha_yr, 344.9, 1e-9)
    expectClose(molN_to_kgN(new Plume2026(PLUME_DEFAULTS_2026).wetDeposition_molN_ha_yr), 4.83, 0.01)
  })
  it('natte depositie uit de concentratie: lineair in C; voor de stal alleen als aangezet (v_wet ≈ 0,06 cm/s)', async () => {
    const { wetDeposition_molN_ha_yr, wetPlumeVelocity_m_s, WET_DEFAULTS } = await import('../models/deposition')
    expectClose(wetDeposition_molN_ha_yr(WET_DEFAULTS, 20), 245 + 222, 1e-12)
    expect(wetPlumeVelocity_m_s(WET_DEFAULTS)).toBe(0)
    const wPl = { ...WET_DEFAULTS, includePlume: true }
    const v = wetPlumeVelocity_m_s(wPl)
    expectClose(v, 6.0e-4, 0.01)
    // 1 µg/m³ gedurende een jaar met v geeft precies de helling
    expectClose(flux_gNH3_per_m2_s_to_molN_per_ha_year(v * 1e-6), 11.1, 1e-3)
    const a = new Plume2026(PLUME_DEFAULTS_2026)
    const b = new Plume2026({ ...PLUME_DEFAULTS_2026, wet: wPl })
    // flux = (v_d + v_nat)·C; de pluim raakt door de extra afvoer sneller leeg (massabehoud)
    expectClose(b.deposition_molN_ha_yr(300, 0) / a.deposition_molN_ha_yr(300, 0),
      ((a.vd_m_s + v) / a.vd_m_s) * (b.airborneFraction(300) / a.airborneFraction(300)), 1e-9)
    expect(b.airborneFraction(300)).toBeLessThan(a.airborneFraction(300))
    const apA = new AnnualPlume(BASE, STATS)
    const apB = new AnnualPlume({ ...BASE, wet: wPl }, STATS)
    expect(apB.deposition_molN_ha_yr(-300, 200)).toBeGreaterThan(apA.deposition_molN_ha_yr(-300, 200))
  })
})

import { compensationPoint_ug_m3 } from '../models/deposition'

describe('compensatiepunt (DEPAC)', () => {
  it('χ_s ≈ 0,39 µg/m³ bij Γ = 190 en 15 °C; stijgt met T en Γ', () => {
    expectClose(compensationPoint_ug_m3(190, 15), 0.385, 0.01)
    expect(compensationPoint_ug_m3(190, 25)).toBeGreaterThan(2.5 * compensationPoint_ug_m3(190, 15))
    expectClose(compensationPoint_ug_m3(380, 15), 2 * compensationPoint_ug_m3(190, 15), 1e-12)
  })
  it('canopymodel: verlaagt alleen het achtergronddeel v_d·(C_bg − χ_eff); bijdrage stal ongewijzigd', () => {
    const comp = { on: true, gammaS: 3000, T_C: 20 } // oude configuratie zonder `mode`: canopy met vaste Γ_s
    const off = { ...comp, on: false }
    const a = new Plume2026({ ...PLUME_DEFAULTS_2026, background_ug_m3: 7, compensation: off })
    const b = new Plume2026({ ...PLUME_DEFAULTS_2026, background_ug_m3: 7, compensation: comp })
    const chiS = compensationPoint_ug_m3(3000, 20)
    expectClose(b.chiS_ug_m3, chiS, 1e-12)
    // klasse D: huidmondjes half open, R_s = 2·100 s/m; R_c = R_s ‖ R_ns
    expectClose(b.Rs_s_m, 200, 1e-12)
    expectClose(b.Rc_s_m, 1 / (1 / 200 + 1 / PLUME_DEFAULTS_2026.Rc_s_m), 1e-12)
    expectClose(b.chiEff_ug_m3, (b.Rc_s_m / 200) * chiS, 1e-12)
    expectClose(b.backgroundDryDeposition_molN_ha_yr, flux_gNH3_per_m2_s_to_molN_per_ha_year(b.vd_m_s * (7 - b.chiEff_ug_m3) * 1e-6), 1e-12)
    expect(b.backgroundDeposition_molN_ha_yr).toBeLessThan(a.backgroundDeposition_molN_ha_yr)
    // stomataal pad telt ook zonder compensatiepunt mee in v_d; stal ongewijzigd
    expectClose(a.vd_m_s, b.vd_m_s, 1e-12)
    expectClose(b.deposition_molN_ha_yr(300, 0), a.deposition_molN_ha_yr(300, 0), 1e-12)
    // overdag (A) volledig open, 's nachts (F) dicht: dan alleen het niet-stomatale pad en χ_eff = 0
    const night = new Plume2026({ ...PLUME_DEFAULTS_2026, stability: 'F', u_m_s: 2, background_ug_m3: 7, compensation: comp })
    expect(night.Rs_s_m).toBe(Infinity)
    expectClose(night.Rc_s_m, PLUME_DEFAULTS_2026.Rc_s_m, 1e-12)
    expect(night.chiEff_ug_m3).toBe(0)
    const low = new Plume2026({ ...PLUME_DEFAULTS_2026, stability: 'B', u_m_s: 3, background_ug_m3: 1, compensation: { on: true, gammaS: 5000, T_C: 25 } })
    expect(low.backgroundDryDeposition_molN_ha_yr).toBeLessThan(0) // netto emissie uit de vegetatie
  })
  it('canopymodel is exact het tweelaags compensatiepuntmodel: F = (C − χ_c)/(R_a + R_b)', () => {
    const p = new Plume2026({ ...PLUME_DEFAULTS_2026, stability: 'B', u_m_s: 3, background_ug_m3: 9 })
    const ga = 1 / (p.Ra_s_m + p.Rb_s_m)
    const gs = 1 / p.Rs_s_m
    const gns = 1 / p.Rns_s_m
    const chiC = (ga * 9 + gs * p.chiS_ug_m3) / (ga + gs + gns)
    expectClose(p.vd_m_s * (9 - p.chiEff_ug_m3), ga * (9 - chiC), 1e-12)
  })
  it('oude rekenwijze (effectief χ_c): totale R_c zonder huidmondjes', () => {
    const p = new Plume2026({ ...PLUME_DEFAULTS_2026, background_ug_m3: 7, compensation: { on: true, mode: 'vast', chi_ug_m3: 5, gammaS: 190, T_C: 12 } })
    expect(p.Rc_s_m).toBe(PLUME_DEFAULTS_2026.Rc_s_m)
    expect(p.chiEff_ug_m3).toBe(5)
  })
  it('Γ_s volgens DEPAC (Wichink Kruit 2010): 362·C·4,7·e^(−0,071·T)', async () => {
    const { gammaS_wk2010, stomatalChi_ug_m3, COMPENSATION_DEFAULTS } = await import('../models/deposition')
    expectClose(gammaS_wk2010(9, 12), 362 * 9 * 4.7 * Math.exp(-0.071 * 12), 1e-12)
    expectClose(stomatalChi_ug_m3(COMPENSATION_DEFAULTS, 9), compensationPoint_ug_m3(gammaS_wk2010(9, 20), 20), 1e-12)
  })
})

import { depositionOverArea } from '../models/area'

describe('cirkel', () => {
  it('constante depositie: oppervlak π·R², totaal = waarde × oppervlak, kg NH3 = kg N·17/14', () => {
    const r = depositionOverArea(() => 50, { kind: 'circle', cx_m: 100, cy_m: -50, width_m: 0, height_m: 0, radius_m: 300 }, 30)
    expectClose(r.area_ha, (Math.PI * 300 * 300) / 10_000, 1e-12)
    expectClose(r.mean_molN_ha_yr, 50, 1e-9)
    expectClose(r.total_kgNH3_yr, (r.total_kgN_yr * 17.031) / 14.007, 1e-12)
  })
  it('cirkel rond de stal = cumulatief gedeponeerde fractie binnen R', () => {
    const ap = new AnnualPlume(BASE, STATS)
    const R = 800
    const c = depositionOverArea((x, y) => ap.deposition_molN_ha_yr(x, y), { kind: 'circle', cx_m: 0, cy_m: 0, width_m: 0, height_m: 0, radius_m: R }, 120,
      emission_gNH3_s_to_molN_yr(BASE.Q_g_s))
    expectClose(c.fractionOfEmission!, ap.depositedFractionWithin(R), 0.03)
  })
})
