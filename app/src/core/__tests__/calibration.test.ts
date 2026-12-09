import { describe, expect, it } from 'vitest'
import { goldenSection, nelderMead } from '../optimize'
import { scrapeSurvival } from '../models/vloer'
import { CALIBRATED } from '../models/calibrated'
import { ALL_TARGETS, CURRENT, PARAM_SPECS, calibrate, currentEvaluation, evalDairy, UNCALIBRATED } from '../models/calibration'

describe('optimalisatie', () => {
  it('Nelder–Mead vindt het minimum van Rosenbrock', () => {
    const r = nelderMead(([x, y]) => (1 - x) ** 2 + 100 * (y - x * x) ** 2, [-1.2, 1], { maxIter: 2000, tolF: 1e-14, tolX: 1e-8 })
    expect(r.x[0]).toBeCloseTo(1, 4)
    expect(r.x[1]).toBeCloseTo(1, 4)
  })
  it('gulden snede vindt het minimum van een parabool', () => {
    expect(goldenSection((x) => (x - 0.3) ** 2, 0, 1, 1e-8).x).toBeCloseTo(0.3, 6)
  })
})

describe('schuiven met achterblijvende film', () => {
  it('overlevingskans: η = 1 → 1 − a/Ts; η = 0 → 1; daalt monotoon', () => {
    expect(scrapeSurvival(1, 4, 1)).toBeCloseTo(0.75, 12)
    expect(scrapeSurvival(5, 4, 1)).toBe(0)
    expect(scrapeSurvival(7, 4, 0)).toBe(1)
    let prev = 1
    for (let a = 0; a <= 20; a += 0.5) {
      const s = scrapeSurvival(a, 4, 0.4)
      expect(s).toBeLessThanOrEqual(prev + 1e-12)
      prev = s
    }
    // continu op de schuifgrenzen
    expect(scrapeSurvival(4 - 1e-9, 4, 0.4)).toBeCloseTo(scrapeSurvival(4, 4, 0.4), 6)
  })
})

describe('kalibratie (docs/03 M1)', () => {
  const ev = currentEvaluation()
  const z = (id: string) => ev.find((e) => e.id === id)!

  it('de opgeslagen waarden (calibrated.ts) reproduceren de doelen', { timeout: 60_000 }, () => {
    expect(Math.abs(z('dairy_E').z)).toBeLessThan(1) // binnen 1 standaardfout van WLR 1286
    expect(Math.abs(z('dairy_floor').z)).toBeLessThan(1.5)
    expect(Math.abs(z('water').z)).toBeLessThan(0.2)
    expect(Math.abs(z('scraper').z)).toBeLessThan(0.2)
    for (const e of ev.filter((e) => e.group === 'diersoort')) {
      expect(Math.abs(e.model / e.value - 1), `${e.id}: ${e.model.toFixed(3)} vs ${e.value}`).toBeLessThan(0.03)
    }
    // temperatuureffect (regressie op dagweer, met stalklimaat) binnen 1,5 σ van WLR 744
    expect(Math.abs(z('dairy_T').z)).toBeLessThan(1.5)
    const chi2 = ev.reduce((s, e) => s + e.z * e.z, 0)
    expect(chi2).toBeCloseTo(CALIBRATED.chi2, 0)
  })

  it('parameters liggen binnen hun grenzen en elk doel heeft een bron', () => {
    for (const s of PARAM_SPECS) {
      expect(CURRENT[s.key], s.key).toBeGreaterThanOrEqual(s.lo)
      expect(CURRENT[s.key], s.key).toBeLessThanOrEqual(s.hi)
    }
    for (const t of ALL_TARGETS) expect(t.source.length, t.id).toBeGreaterThan(10)
  })

  it('kalibratie verbetert de melkveedoelen ten opzichte van de startwaarden', () => {
    const r = calibrate({ targets: ['dairy_E', 'dairy_floor'], maxIter: 150 }, UNCALIBRATED)
    expect(r.chi2After).toBeLessThan(r.chi2Before / 10)
    const d = evalDairy(r.params)
    expect(Math.abs(d.E - 13.9)).toBeLessThan(0.5)
    expect(d.floorShare_pct).toBeLessThan(80)
  }, 60_000)
})

import { dairyPosterior, fitSummary } from '../models/calibration'

describe('vrijheidsgraden en posterior (review §3.2)', () => {
  it('melkvee onderbepaald (3 doelen, 6 parameters); maatregelen en diersoorten één parameter per doel', () => {
    const fs = fitSummary()
    const g = Object.fromEntries(fs.map((x) => [x.group, x]))
    expect(g.melkvee.dof).toBe(3 - PARAM_SPECS.length)
    expect(g.maatregel.dof).toBe(0)
    expect(g.diersoort.dof).toBe(0)
  })
  it('Laplace-posterior: de doelen leggen laagdikte en pH-verschuiving vast, de rest volgt de prior', () => {
    const p = dairyPosterior(CURRENT)
    expect(p.ok).toBe(true)
    const info = Object.fromEntries(p.params.map((x) => [x.key, x.dataInfo]))
    expect(info.puddleDepth_mm).toBeGreaterThan(0.8)
    expect(info.pitSurfacePH_offset).toBeGreaterThan(0.8)
    expect(Math.abs(info.ureaseEa_J_per_mol)).toBeLessThan(0.2)
    expect(p.effectiveParams).toBeGreaterThan(1.5)
    expect(p.effectiveParams).toBeLessThan(3) // nooit meer dan het aantal doelen
    for (const x of p.params) { expect(x.lo95).toBeLessThan(x.value); expect(x.hi95).toBeGreaterThan(x.value) }
    for (let i = 0; i < p.corr.length; i++) expect(p.corr[i][i]).toBeCloseTo(1, 10)
  }, 60_000)
})
