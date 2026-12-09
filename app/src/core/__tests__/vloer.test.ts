import { describe, expect, it } from 'vitest'
import { solveRK45 } from '../solvers/rk45'
import { surfaceTransfer } from '../transfer'
import { MW } from '../units'
import { STAL_DEFAULTS_2026, stalSteadyState, type StalConfig } from '../models/stal'
import { PUDDLE_DEFAULTS, puddleFloor, puddleLifetime_h, simulatePuddles, ureaseSm_mol_m3_s, type PuddleConfig } from '../models/vloer'
import { expectClose } from './helpers'

const FLOOR = { ...STAL_DEFAULTS_2026.floor, pH: 8.6, T_C: 15 }
const N = 120

describe('urineplas (vloer.ts)', () => {
  const r = puddleFloor(PUDDLE_DEFAULTS, FLOOR, N)

  it('levensduur plas = 24·A_vloer/(uf·A_p) = 10,5 h (Monteny 1998; Snoek 2016)', () => {
    expectClose(puddleLifetime_h(PUDDLE_DEFAULTS), 10.5, 1e-12)
    expectClose(r.lifetime_h, 10.5, 1e-12)
  })

  it('N-balans van één plas: ureum + TAN + cumulatief geëmitteerd = begin-N', () => {
    const p = r.profile
    const N0 = PUDDLE_DEFAULTS.ureaN_gN_per_L + PUDDLE_DEFAULTS.tanN_gN_per_L
    for (const i of [0, 10, 50, 150, p.age_h.length - 1]) {
      expectClose((p.urea_gN_per_L[i] + p.tan_gN_per_L[i]) / N0 + p.cumFraction[i], 1, 1e-6, 1e-9, `a=${p.age_h[i]} h`)
    }
  })

  it('ureum is binnen 2 uur vrijwel volledig omgezet (S_m Monteny 2000)', () => {
    const i = r.profile.age_h.findIndex((a) => a >= 2)
    expect(r.profile.urea_gN_per_L[i]).toBeLessThan(0.01 * PUDDLE_DEFAULTS.ureaN_gN_per_L)
  })

  it('superpositie: E(C) = E0 − S·C klopt met directe oplossing bij C > 0', () => {
    const p = PUDDLE_DEFAULTS
    const d = p.puddleDepth_mm / 1000
    const tr = surfaceTransfer({ ...FLOOR, length_m: p.length_m, tan_mol_per_m3: 1 })
    const Sm = ureaseSm_mol_m3_s(p, FLOOR.T_C)
    const Km = (p.Km_gN_per_L * 1000) / MW.N
    const U0 = (p.ureaN_gN_per_L * 1000) / MW.N
    const lam = 1 / (puddleLifetime_h(p) * 3600)
    const C = 2e-4 // mol/m³ ≈ 3,4 mg/m³
    const sol = solveRK45((a, y) => {
      const rr = (Sm * y[0]) / (Km + y[0])
      const flux = tr.K_m_s * (tr.cEq_mol_per_m3 * y[1] - C)
      return [-rr, rr - flux / d, Math.exp(-lam * a) * flux]
    }, [0, 14 / lam], [U0, 0, 0], { rtol: 1e-8, atol: 1e-12 })
    const direct = (N * p.urinations_per_animal_day / 86_400) * p.puddleArea_m2 * sol.y[2][sol.y[2].length - 1]
    expectClose(r.E0_molN_s - r.S_m3_s * C, direct, 1e-4)
  })

  it('stochastische simulatie (Poisson-urineringen) convergeert naar de verwachting', () => {
    const sim = simulatePuddles(PUDDLE_DEFAULTS, r, N, 24 * 20, 15, 7)
    expect(sim.nLocations).toBe(525)
    const expected = (r.E0_molN_s * MW.NH3 * 3600)
    expectClose(sim.mean_gNH3_per_h, expected, 0.03)
    expect(Math.max(...sim.E_gNH3_per_h)).toBeGreaterThan(expected) // er is variatie
  })

  it('ook met mestschuif: simulatie ≈ verwachting en minder emissie dan zonder', () => {
    const p: PuddleConfig = { ...PUDDLE_DEFAULTS, scrapeInterval_h: 4 }
    const rs = puddleFloor(p, FLOOR, N)
    expect(rs.E0_molN_s).toBeLessThan(r.E0_molN_s)
    const sim = simulatePuddles(p, rs, N, 24 * 20, 15, 11)
    expectClose(sim.mean_gNH3_per_h, rs.E0_molN_s * MW.NH3 * 3600, 0.03)
  })

  it('gedeeltelijk schuiven (η = 0,5): simulatie ≈ verwachting; η = 0 is gelijk aan niet schuiven', () => {
    const p: PuddleConfig = { ...PUDDLE_DEFAULTS, scrapeInterval_h: 3, scrapeEfficiency: 0.5 }
    const rh = puddleFloor(p, FLOOR, N)
    const rFull = puddleFloor({ ...p, scrapeEfficiency: 1 }, FLOOR, N)
    expect(rh.E0_molN_s).toBeLessThan(r.E0_molN_s)
    expect(rh.E0_molN_s).toBeGreaterThan(rFull.E0_molN_s)
    const sim = simulatePuddles(p, rh, N, 24 * 20, 15, 13)
    expectClose(sim.mean_gNH3_per_h, rh.E0_molN_s * MW.NH3 * 3600, 0.03)
    expectClose(puddleFloor({ ...p, scrapeEfficiency: 0 }, FLOOR, N).E0_molN_s, r.E0_molN_s, 1e-4)
  })

  it('gevoeligheden: pH, temperatuur, laagdikte en ureum ↑ → emissie ↑; urease-remming → emissie ↓', () => {
    const E = (p: Partial<PuddleConfig>, f: Partial<typeof FLOOR> = {}) => puddleFloor({ ...PUDDLE_DEFAULTS, ...p }, { ...FLOOR, ...f }, N).E0_molN_s
    expect(E({}, { pH: 9 })).toBeGreaterThan(r.E0_molN_s)
    expect(E({}, { T_C: 22 })).toBeGreaterThan(r.E0_molN_s)
    expect(E({ puddleDepth_mm: 1 })).toBeGreaterThan(r.E0_molN_s)
    expect(E({ ureaN_gN_per_L: 8 })).toBeGreaterThan(r.E0_molN_s)
    expect(E({ Sm_gN_per_L_s: 2.7e-5 })).toBeLessThan(0.7 * r.E0_molN_s)
  })

  it('zonder E_a is de ureaseactiviteit temperatuuronafhankelijk', () => {
    const p = { ...PUDDLE_DEFAULTS, Ea_J_per_mol: 0 }
    expectClose(ureaseSm_mol_m3_s(p, 5), ureaseSm_mol_m3_s(p, 25), 1e-12)
    expect(ureaseSm_mol_m3_s(PUDDLE_DEFAULTS, 25)).toBeGreaterThan(2 * ureaseSm_mol_m3_s(PUDDLE_DEFAULTS, 15))
  })

  it('vervluchtigde fractie ligt tussen 0 en 1', () => {
    expect(r.fractionVolatilised0).toBeGreaterThan(0.05)
    expect(r.fractionVolatilised0).toBeLessThan(1)
  })
})

describe('stal met urineplasmodel', () => {
  const cfg: StalConfig = { ...STAL_DEFAULTS_2026, floorModel: 'urineplas', puddle: PUDDLE_DEFAULTS, floor: FLOOR }
  const s = stalSteadyState(cfg)
  it('massabalans en tegendruk', () => {
    expectClose(s.E_total_gNH3_per_day, s.E_floor_gNH3_per_day + s.E_pit_gNH3_per_day, 1e-10)
    expect(s.C_barn_mol_per_m3).toBeLessThan(s.Ceq_floor_mol_per_m3)
    expect(s.E_floor_gNH3_per_day).toBeGreaterThan(0)
    // tegendruk verlaagt de vloeremissie t.o.v. C = 0
    expect(s.E_floor_gNH3_per_day).toBeLessThan(s.puddle!.E0_molN_s * MW.NH3 * 86_400)
  })
  it('vloeremissie kan niet groter zijn dan de N die op de vloer achterblijft', () => {
    const max = (s.puddle!.retainedN_gN_per_animal_day * N * MW.NH3) / MW.N
    expect(s.E_floor_gNH3_per_day).toBeLessThan(max)
  })
})

describe('stochastische simulatie met tegendruk en grof profiel', () => {
  it('gemiddelde = E0 − S·C, ook met het profiel van de stal-cache (200 punten)', () => {
    const r = puddleFloor(PUDDLE_DEFAULTS, FLOOR, N, 200)
    const C = 1.5e-4
    const sim = simulatePuddles(PUDDLE_DEFAULTS, r, N, 24 * 20, 15, 5, C)
    expectClose(sim.mean_gNH3_per_h, (r.E0_molN_s - r.S_m3_s * C) * MW.NH3 * 3600, 0.03)
  })
})

import { airVelocityMonteny_m_s, DIURNAL_DEFAULTS, diurnalProfile, smoothPeriodic, stalDiurnal } from '../models/diurnal'

describe('dagritme', () => {
  it('profielen: urineringen genormaliseerd, nul tijdens melken; T-piek op T_piek', () => {
    const p = diurnalProfile(DIURNAL_DEFAULTS)
    expectClose(p.urinationFactor.reduce((a, b) => a + b, 0), 24, 1e-12)
    expect(p.urinationFactor[6]).toBe(0) // 6:30, melken
    expect(p.urinationFactor[12]).toBeGreaterThan(p.urinationFactor[2])
    expectClose(p.dT[14], DIURNAL_DEFAULTS.T_amplitude_C * Math.cos((2 * Math.PI * -0.5) / 24), 1e-12)
    expectClose(p.dT.reduce((a, b) => a + b, 0), 0, 1e-9)
  })
  it('zonder variatie is het uurtotaal gelijk aan de daggemiddelde berekening', () => {
    const flat = { ...DIURNAL_DEFAULTS, T_amplitude_C: 0, vent_amplitude_rel: 0, milkingStart_h: [], dayNightActivity: 1 }
    const cfg = { ...STAL_DEFAULTS_2026 }
    expectClose(stalDiurnal(cfg, flat).E_total_g_day, stalSteadyState(cfg).E_total_gNH3_per_day, 1e-9)
  })
  it('met dagritme: middag hoger dan nacht, dagtotaal binnen ±15 % van daggemiddeld', () => {
    const cfg = { ...STAL_DEFAULTS_2026 }
    const r = stalDiurnal(cfg, DIURNAL_DEFAULTS)
    const E = r.E_floor_g_h.map((f, i) => f + r.E_pit_g_h[i])
    expect(E[14]).toBeGreaterThan(E[3])
    expectClose(r.E_total_g_day, stalSteadyState(cfg).E_total_gNH3_per_day, 0.15)
  })
  it('effectief urineringstempo: zelfde gemiddelde, nooit nul, gladder', () => {
    const f = diurnalProfile(DIURNAL_DEFAULTS).urinationFactor
    const g = smoothPeriodic(f, 10.5)
    expectClose(g.reduce((a, b) => a + b, 0), 24, 1e-9)
    expect(Math.min(...g)).toBeGreaterThan(0.5)
    expect(Math.max(...g) - Math.min(...g)).toBeLessThan(Math.max(...f) - Math.min(...f))
  })
  it('luchtsnelheid uit temperatuur (Monteny 2000)', () => {
    expectClose(airVelocityMonteny_m_s(25), 0.3, 1e-12)
    expect(airVelocityMonteny_m_s(0)).toBe(0.05)
  })
})
