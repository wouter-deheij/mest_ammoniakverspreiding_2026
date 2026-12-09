import { describe, expect, it } from 'vitest'
import { obukhovLength, psiH, psiM, stabilityResistances, windProfileRatio } from '../models/resistances'
import { Plume2026, PLUME_DEFAULTS_2026 } from '../models/plume'
import { AnnualPlume, independentStats, NL_INDICATIVE } from '../models/meteo'

describe('Ra en Rb uit wind en stabiliteit (OPS)', () => {
  it('neutraal: logprofiel, Ra(4 m) = ln(4/z0)/(κu*), Rb ≈ 4,7/u*', () => {
    const r = stabilityResistances(3.9, 10, 'D', 0.1)
    expect(obukhovLength('D', 0.1)).toBe(Infinity)
    expect(r.ustar_m_s).toBeCloseTo((0.4 * 3.9) / Math.log(100), 6)
    expect(r.Ra_s_m).toBeCloseTo(Math.log(40) / (0.4 * r.ustar_m_s), 6)
    expect(r.Rb_s_m * r.ustar_m_s).toBeCloseTo(4.68, 1)
    expect(r.Ra_s_m).toBeGreaterThan(20)
    expect(r.Ra_s_m).toBeLessThan(35) // literatuurstudie §3: ≈ 27 s/m
  })
  it('Golder: labiel L < 0, stabiel L > 0; ψ = 0 bij ζ = 0', () => {
    expect(obukhovLength('A', 0.1)).toBeLessThan(0)
    expect(obukhovLength('F', 0.1)).toBeGreaterThan(0)
    expect(psiM(0)).toBe(0)
    expect(psiH(0)).toBe(0)
  })
  it('Ra loopt op van labiel naar stabiel bij dezelfde wind', () => {
    const ra = (['A', 'C', 'D', 'E', 'F'] as const).map((k) => stabilityResistances(3, 10, k, 0.1).Ra_s_m)
    for (let i = 1; i < ra.length; i++) expect(ra[i]).toBeGreaterThan(ra[i - 1])
    expect(ra[4]).toBeGreaterThan(80)
  })
  it('u* hangt niet af van de hoogte waarop de wind wordt opgegeven (één stabiliteitsprofiel)', () => {
    for (const k of ['A', 'C', 'D', 'E', 'F'] as const) {
      const u10 = 2
      const u2 = u10 * windProfileRatio(2, 10, k, 0.1)
      expect(stabilityResistances(u2, 2, k, 0.1).ustar_m_s).toBeCloseTo(stabilityResistances(u10, 10, k, 0.1).ustar_m_s, 10)
    }
    // neutraal = logaritmisch; stabiel steiler (minder wind op 2 m), labiel vlakker
    expect(windProfileRatio(2, 10, 'D', 0.1)).toBeCloseTo(Math.log(20) / Math.log(100), 12)
    expect(windProfileRatio(2, 10, 'F', 0.1)).toBeLessThan(windProfileRatio(2, 10, 'D', 0.1))
    expect(windProfileRatio(2, 10, 'A', 0.1)).toBeGreaterThan(windProfileRatio(2, 10, 'D', 0.1))
    // klasse F, u10 = 2 m/s: u* ≈ 0,103 m/s (review §3.3; was 0,142 via neutrale omrekening)
    expect(stabilityResistances(2, 10, 'F', 0.1).ustar_m_s).toBeCloseTo(0.103, 3)
  })
  it('pluim: vaste weerstanden ongewijzigd; jaargemiddelde v_d boven grasland 0,85–1,2 cm/s zoals gemeten', () => {
    const vast = new Plume2026({ ...PLUME_DEFAULTS_2026, resistances: 'vast', compensation: { on: true, mode: 'vast', chi_ug_m3: 5, gammaS: 190, T_C: 12 } })
    expect(vast.vd_m_s).toBeCloseTo(1 / (116 + 10 + PLUME_DEFAULTS_2026.Rc_s_m), 10)
    const stats = independentStats(NL_INDICATIVE.sectorPct, NL_INDICATIVE.classPct, NL_INDICATIVE.uClass)
    const ap = new AnnualPlume(PLUME_DEFAULTS_2026, stats)
    expect(ap.vd_m_s).toBeGreaterThan(0.0085)
    expect(ap.vd_m_s).toBeLessThan(0.012)
    // depositie = Σ f·v_d·C: tussen min en max v_d × concentratie
    const C = ap.concentration_g_m3(300, 200, 0)
    const D = ap.depositionFlux_g_m2_s(300, 200)
    expect(D).toBeGreaterThan(0.003 * C)
    expect(D).toBeLessThan(0.02 * C)
  })
})

import { depacRc, LAND_USE } from '../models/resistances'

describe('Rc per landgebruik (vereenvoudigde DEPAC)', () => {
  it('grasland: alleen extern pad, Rw = 2·e^((100−RH)/12) bij SAI 3,5', () => {
    expect(depacRc({ landUse: 'gras', RH_pct: 100 }, 0.3).Rc_s_m).toBeCloseTo(2, 6)
    expect(depacRc({ landUse: 'gras', RH_pct: 83 }, 0.3).Rc_s_m).toBeCloseTo(2 * Math.exp(17 / 12), 6)
    expect(depacRc({ landUse: 'gras', RH_pct: 60 }, 0.3).Rc_s_m).toBeGreaterThan(50)
    expect(depacRc({ landUse: 'gras', RH_pct: 83, T_C: -2 }, 0.3).Rc_s_m).toBeCloseTo(200 / 3.5, 6)
  })
  it('water: Rsoil 10; bebouwd droog 100, nat 10; bos: bodempad met Rinc = 14·h·SAI/u*', () => {
    expect(depacRc({ landUse: 'water', RH_pct: 70 }, 0.3).Rc_s_m).toBeCloseTo(10, 6)
    expect(depacRc({ landUse: 'bebouwd', RH_pct: 70 }, 0.3).Rc_s_m).toBeCloseTo(100, 6)
    expect(depacRc({ landUse: 'bebouwd', RH_pct: 90 }, 0.3).wet).toBe(true)
    expect(depacRc({ landUse: 'bebouwd', RH_pct: 90 }, 0.3).Rc_s_m).toBeCloseTo(10, 6)
    const b = depacRc({ landUse: 'loofbos', RH_pct: 70 }, 0.5)
    expect(b.Rsoil_s_m).toBeCloseTo((14 * 20 * LAND_USE.loofbos.sai) / 0.5 + 100, 6)
    expect(b.Rc_s_m).toBeLessThan(b.Rw_s_m)
  })
  it('pluim: Rc uit DEPAC wordt gebruikt; vaste Rc blijft standaard', () => {
    const p = new Plume2026({ ...PLUME_DEFAULTS_2026, rcMode: 'depac', rc: { landUse: 'water', RH_pct: 80 } })
    expect(p.Rns_s_m).toBeCloseTo(10, 6)
    expect(p.Rc_s_m).toBeCloseTo(1 / (1 / 10 + 1 / 200), 6) // klasse D: huidmondjes half open (R_s 2·100)
    expect(new Plume2026(PLUME_DEFAULTS_2026).Rns_s_m).toBe(80)
  })
})
