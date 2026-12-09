import { describe, expect, it } from 'vitest'
import { henryNH3_cc } from '../chemistry'
import { KELDER_DEFAULTS_2026, PIG_UREASE, runKelder2026, seasonalEnv, transformRates } from '../models/kelder'
import { PLUME_DEFAULTS_2026, Plume2026 } from '../models/plume'
import { WET_DEFAULTS } from '../models/deposition'
import { STAL_DEFAULTS_2026, stalSteadyState, type StalConfig } from '../models/stal'
import { diffusivityNH3Air_m2_s, kG_flatPlate_m_s, kinematicViscosityAir_m2_s, overallK_m_s } from '../transfer'
import { expectClose } from './helpers'

describe('overdracht (transfer.ts)', () => {
  it('stofeigenschappen lucht bij 20 °C', () => {
    expectClose(kinematicViscosityAir_m2_s(20), 1.51e-5, 0.02)
    expectClose(diffusivityNH3Air_m2_s(0), 1.978e-5, 1e-12) // Massman 1998
    expectClose(diffusivityNH3Air_m2_s(20), 2.248e-5, 1e-3)
  })
  it('k_G ligt in het literatuurbereik (~1e-4 – 1e-2 m/s) en stijgt met luchtsnelheid', () => {
    const k1 = kG_flatPlate_m_s(0.1, 2, 15)
    const k2 = kG_flatPlate_m_s(1, 2, 15)
    expect(k1).toBeGreaterThan(1e-4)
    expect(k2).toBeLessThan(1e-2)
    expect(k2).toBeGreaterThan(k1)
  })
  it('NH3-overdracht is gaszijdig beperkt (K_ov ≈ k_G)', () => {
    const kG = 2e-3
    expect(overallK_m_s(kG, 2e-5, 15) / kG).toBeGreaterThan(0.95)
  })
})

describe('stalmodel 2026', () => {
  const r = stalSteadyState(STAL_DEFAULTS_2026)
  it('massabalans: emissie = vloer + kelder', () => {
    expectClose(r.E_total_gNH3_per_day, r.E_floor_gNH3_per_day + r.E_pit_gNH3_per_day, 1e-10)
  })
  it('lucht nooit boven Henry-evenwicht', () => {
    expect(r.C_barn_mol_per_m3).toBeLessThan(Math.max(r.Ceq_floor_mol_per_m3, r.Ceq_pit_mol_per_m3))
    expect(r.C_head_mol_per_m3).toBeLessThanOrEqual(r.Ceq_pit_mol_per_m3)
    expect(r.C_head_mol_per_m3).toBeGreaterThanOrEqual(r.C_barn_mol_per_m3)
  })
  it('stallucht in realistisch bereik (0.5–25 ppm) en emissie in orde van Rav (2–30 kg/dier/jaar)', () => {
    expect(r.C_barn_ppm).toBeGreaterThan(0.5)
    expect(r.C_barn_ppm).toBeLessThan(25)
    expect(r.E_kgNH3_per_animal_year).toBeGreaterThan(2)
    expect(r.E_kgNH3_per_animal_year).toBeLessThan(30)
  })
  it('meer ventilatie → lagere concentratie, emissie stijgt hooguit licht', () => {
    const hi = stalSteadyState({ ...STAL_DEFAULTS_2026, ventilation_m3_per_h_per_animal: 1500 })
    expect(hi.C_barn_ppm).toBeLessThan(r.C_barn_ppm)
    expect(hi.E_total_gNH3_per_day).toBeGreaterThanOrEqual(r.E_total_gNH3_per_day)
    expect(hi.E_total_gNH3_per_day / r.E_total_gNH3_per_day).toBeLessThan(1.2)
  })
  it('hogere pH en temperatuur verhogen de emissie', () => {
    const warm: StalConfig = { ...STAL_DEFAULTS_2026, floor: { ...STAL_DEFAULTS_2026.floor, T_C: 22 } }
    const basic: StalConfig = { ...STAL_DEFAULTS_2026, floor: { ...STAL_DEFAULTS_2026.floor, pH: 9 } }
    expect(stalSteadyState(warm).E_total_gNH3_per_day).toBeGreaterThan(r.E_total_gNH3_per_day)
    expect(stalSteadyState(basic).E_total_gNH3_per_day).toBeGreaterThan(r.E_total_gNH3_per_day)
    expect(henryNH3_cc(22)).toBeGreaterThan(henryNH3_cc(12))
  })
})

describe('keldermodel 2026', () => {
  it('urease: pH-curve per diersoort (rundvee 7,5/σ 1,5, varkens 7/σ 0,8) en Vmax omgerekend naar 20 °C', () => {
    const cattle = KELDER_DEFAULTS_2026.kinetics
    const pig = { ...cattle, ...PIG_UREASE }
    const h = (k: typeof cattle, pH: number, T = 20) => transformRates(k, 1e-3, 0, pH, T).hydrolysis
    expect(cattle.urease_pHopt).toBe(7.5)
    expect(h(cattle, 7.5)).toBeGreaterThan(h(cattle, 8.0))
    expect(h(pig, 7.0)).toBeGreaterThan(h(pig, 7.6))
    // vlakke curve rundvee: bij pH 6 en 9 nog 61 % van het maximum
    expectClose(h(cattle, 9) / h(cattle, 7.5), Math.exp(-0.5), 1e-12)
    // terug naar de meetcondities (25 °C, pH 7,0) geeft de gemeten Vmax 0,80 van Dai & Karring
    expectClose(h(cattle, 7.0, 25) / h({ ...cattle, urease_vmax: 0.8, urease_pHopt: 7.0, Ea_J_per_mol: 0 }, 7.0, 25), 1, 0.01)
  })

  const env = seasonalEnv(365, 7.6, 0.1, 13, 6)
  it('N-balans sluit (ook met leegpompen)', () => {
    const r = runKelder2026({ ...KELDER_DEFAULTS_2026, emptying: [{ day: 120, fraction: 0.8 }, { day: 250, fraction: 0.6 }] }, env, 365)
    expect(r.success).toBe(true)
    expect(Math.abs(r.balance.closure_rel)).toBeLessThan(1e-6)
    expect(r.balance.removed_kgN).toBeGreaterThan(0)
  })
  it('emissie hangt af van TAN: zonder TAN- en ureumaanvoer en startvoorraad geen emissie', () => {
    const r = runKelder2026({
      ...KELDER_DEFAULTS_2026, tan_in: 0, urea_in: 0, orgN_in: 0, barnAir_ug_per_m3: 0,
      initial: { mass_kg: 1000, tan: 0, urea: 0, orgN: 0 },
    }, env, 30)
    expect(r.cumEmission_kgNH3[r.cumEmission_kgNH3.length - 1]).toBeCloseTo(0, 10)
  })
  it('TAN-balans per dag (C2): ∫(aanvoer + hydrolyse + mineralisatie − emissie) = verandering TAN-voorraad', () => {
    const r = runKelder2026(KELDER_DEFAULTS_2026, env, 120)
    const f = r.tanFlux_kgN_per_day
    let net = 0
    for (let i = 1; i < r.time.length; i++) {
      const n = (j: number) => f.inflow[j] + f.hydrolysis[j] + f.mineralisation[j] - f.emission[j]
      net += 0.5 * (n(i) + n(i - 1)) * (r.time[i] - r.time[i - 1])
    }
    const L = r.time.length - 1
    const pool = (j: number) => (r.mass_kg[j] * r.tan[j]) / 1000
    expectClose(net, pool(L) - pool(0), 0.01)
    // emissie in de balans = emissie van het model
    expectClose(f.emission[10] * 1000 * 17.031 / 14.007, r.emission_gNH3_per_day[10], 1e-9)
    expect(Math.min(...f.hydrolysis, ...f.mineralisation)).toBeGreaterThanOrEqual(0)
  })
  it('TAN blijft niet-negatief en ureum wordt snel gehydrolyseerd', () => {
    const r = runKelder2026(KELDER_DEFAULTS_2026, env, 120)
    expect(Math.min(...r.tan)).toBeGreaterThanOrEqual(0)
    expect(r.urea[r.urea.length - 1]).toBeLessThan(0.05)
  })
  it('warmere kelder → meer emissie', () => {
    const cold = runKelder2026(KELDER_DEFAULTS_2026, seasonalEnv(90, 7.6, 0, 8, 0), 90)
    const warm = runKelder2026(KELDER_DEFAULTS_2026, seasonalEnv(90, 7.6, 0, 20, 0), 90)
    expect(warm.balance.emitted_kgN).toBeGreaterThan(cold.balance.emitted_kgN)
  })
})

/** Dwarswindse/verticale integraal u·∫∫C dy dz [g/s] op afstand x */
function crosswindFlux(p: Plume2026, x: number): number {
  const sy = p.sy(x)
  const sz = p.sz(x)
  const ny = 400
  const nz = 400
  const ymax = 8 * sy
  const zmax = p.c.H_m + 8 * sz
  const dy = (2 * ymax) / ny
  const dz = zmax / nz
  let s = 0
  for (let i = 0; i <= ny; i++) {
    const y = -ymax + i * dy
    const wy = i === 0 || i === ny ? 0.5 : 1
    for (let j = 0; j <= nz; j++) {
      const wz = j === 0 || j === nz ? 0.5 : 1
      s += wy * wz * p.concentration_g_m3(x, y, j * dz)
    }
  }
  return s * dy * dz * p.c.u_m_s
}

describe('pluimmodel 2026', () => {
  it('zonder depositie: massabehoud (u·∫∫C = Q) op elke afstand', () => {
    const p = new Plume2026({ ...PLUME_DEFAULTS_2026, depletion: false })
    for (const x of [50, 300, 2000]) expectClose(crosswindFlux(p, x), p.c.Q_g_s, 2e-3, 0, `x=${x}`)
  })
  it.each([
    ['droog', PLUME_DEFAULTS_2026],
    ['droog + nat voor de stal', { ...PLUME_DEFAULTS_2026, wet: { ...WET_DEFAULTS, includePlume: true } }],
  ])('met depositie (%s): in de lucht + gedeponeerd = Q', (_n, cfg) => {
    const p = new Plume2026(cfg)
    const x = 1500
    // gedeponeerd = ∫₀ˣ v_d ∫ C(x',y,0) dy dx' = Q·(1 − f(x)) volgens de depositievergelijking;
    // controleer onafhankelijk met numerieke integratie van de depositieflux
    let dep = 0
    const nx = 3000
    let prev = 0
    for (let i = 1; i <= nx; i++) {
      const xi = (x * i) / nx
      const sy = p.sy(xi)
      let line = 0
      const ny = 200
      for (let j = 0; j <= ny; j++) {
        const y = -8 * sy + (16 * sy * j) / ny
        line += (j === 0 || j === ny ? 0.5 : 1) * p.depositionFlux_g_m2_s(xi, y)
      }
      line *= (16 * sy) / ny
      dep += 0.5 * (line + prev) * (x / nx)
      prev = line
    }
    const airborne = crosswindFlux(p, x)
    expectClose(airborne + dep, p.c.Q_g_s, 5e-3)
    expect(p.airborneFraction(x)).toBeLessThan(1)
  })
  it('virtuele bron: σy(0) = W/4.3 en σz(0) = H/2.15', () => {
    const p = new Plume2026(PLUME_DEFAULTS_2026)
    expectClose(p.sy(0), 40 / 4.3, 1e-6)
    expectClose(p.sz(0), 8 / 2.15, 1e-6)
  })
  it('dimensioneel consistent: 2× windsnelheid ≈ ½× concentratie (zonder depositie)', () => {
    const a = new Plume2026({ ...PLUME_DEFAULTS_2026, depletion: false })
    const b = new Plume2026({ ...PLUME_DEFAULTS_2026, depletion: false, u_m_s: 10 })
    expectClose(b.concentration_g_m3(300, 0, 1), a.concentration_g_m3(300, 0, 1) / 2, 1e-12)
  })
  it('depositie in mol N/ha/jaar is positief en neemt af met afstand', () => {
    const p = new Plume2026(PLUME_DEFAULTS_2026)
    const d100 = p.deposition_molN_ha_yr(100, 0)
    const d1000 = p.deposition_molN_ha_yr(1000, 0)
    expect(d100).toBeGreaterThan(d1000)
    expect(d1000).toBeGreaterThan(0)
  })
})

import { CHAIN_DEFAULTS, runChain } from '../models/chain'
import { days1toN, seasonalSeries } from '../inputs'

describe('keten 2026 (kelder ↔ stal → pluim)', () => {
  const series = seasonalSeries(days1toN(1, 365), { T_start: 6, T_middle: 18, tan_start: 2.5, tan_end: 2.5, pH_mean: 7.6, pH_trend: 0 })
  const cfg = { ...CHAIN_DEFAULTS, kelder: { ...CHAIN_DEFAULTS.kelder, emptying: [{ day: 120, fraction: 0.8 }, { day: 250, fraction: 0.8 }] } }
  const r = runChain(cfg, series)
  it('convergeert', () => {
    expect(r.success).toBe(true)
    expect(r.converged).toBe(true)
    expect(r.iterations).toBeLessThanOrEqual(6)
  })
  it('N-balans van de hele keten sluit', () => {
    expect(Math.abs(r.nFlows.closure_rel)).toBeLessThan(1e-6)
    expect(r.nFlows.floorEmission).toBeGreaterThan(0)
  })
  it('vloerverlies vermindert de N-aanvoer naar de kelder', () => {
    const alone = runKelder2026(cfg.kelder, { day: series.day.map((d) => d - 1), pH: series.pH, T_C: series.T_C }, 365)
    expect(r.kelder.balance.inPit_kgN + r.kelder.balance.removed_kgN).toBeLessThan(alone.balance.inPit_kgN + alone.balance.removed_kgN)
  })
  it('pluim krijgt de gemiddelde stalemissie als bronsterkte', () => {
    expect(r.plume.c.Q_g_s).toBeCloseTo(r.Q_mean_g_s, 12)
    const perYear = (r.Q_mean_g_s * 86_400 * 365) / 1000 / cfg.kelder.n_animals
    expect(perYear).toBeCloseTo(r.E_kgNH3_per_animal_year, 6)
  })
})

import { houseFraction } from '../models/grazing'

describe('weiden', () => {
  const g = { on: true, startDay: 121, endDay: 280, hoursPerDay: 8 }
  it('fractie binnen: 1 buiten de weideperiode, 1 − uren/24 erin; ook over de jaargrens', () => {
    expect(houseFraction(100, g)).toBe(1)
    expectClose(houseFraction(200, g), 2 / 3, 1e-12)
    expect(houseFraction(200, { ...g, on: false })).toBe(1)
    expectClose(houseFraction(10, { on: true, startDay: 330, endDay: 30, hoursPerDay: 12 }), 0.5, 1e-12)
  })
  it('keten met weiden: N-balans sluit, wei-N klopt, emissie daalt', () => {
    const series = seasonalSeries(days1toN(1, 365), { T_start: 6, T_middle: 18, tan_start: 2.5, tan_end: 2.5, pH_mean: 7.6, pH_trend: 0 })
    const base = runChain(CHAIN_DEFAULTS, series)
    const r = runChain({ ...CHAIN_DEFAULTS, grazing: g }, series)
    expect(r.success).toBe(true)
    expect(Math.abs(r.nFlows.closure_rel)).toBeLessThan(1e-6)
    const total = base.nFlows.excreted
    expectClose(r.nFlows.excretedPasture, total * (160 / 365) * (8 / 24), 0.01)
    expectClose(r.nFlows.excreted + r.nFlows.excretedPasture, total, 1e-4)
    expect(r.E_kgNH3_per_animal_year).toBeLessThan(base.E_kgNH3_per_animal_year)
  })
})

import { applyMeasures, MEASURES } from '../models/measures'

describe('maatregelen', () => {
  const series = seasonalSeries(days1toN(1, 365), { T_start: 6, T_middle: 18, tan_start: 2.5, tan_end: 2.5, pH_mean: 7.6, pH_trend: 0 })
  const ref = runChain(CHAIN_DEFAULTS, series)
  it('elke maatregel verlaagt de emissie (mestschuif: gekalibreerd op ~0) en de N-balans blijft sluiten', () => {
    for (const m of MEASURES) {
      const r = runChain(applyMeasures(CHAIN_DEFAULTS, [m.id]), series)
      expect(r.success, m.id).toBe(true)
      if (m.id === 'schuif') expect(r.E_kgNH3_per_animal_year, m.id).toBeLessThanOrEqual(ref.E_kgNH3_per_animal_year * (1 + 1e-9))
      else expect(r.E_kgNH3_per_animal_year, m.id).toBeLessThan(ref.E_kgNH3_per_animal_year)
      expect(Math.abs(r.nFlows.closure_rel), m.id).toBeLessThan(1e-6)
    }
  })
  it('maatregelen zijn combineerbaar (combinatie ≤ elk afzonderlijk)', () => {
    const a = runChain(applyMeasures(CHAIN_DEFAULTS, ['urease']), series).E_kgNH3_per_animal_year
    const ab = runChain(applyMeasures(CHAIN_DEFAULTS, ['urease', 'kleppen']), series).E_kgNH3_per_animal_year
    expect(ab).toBeLessThan(a)
  })
})
