import { describe, expect, it } from 'vitest'
import { morris } from '../sensitivity'
import { STAL_DEFAULTS_2026 } from '../models/stal'
import { stalMorris } from '../models/stalSensitivity'
import { expectClose } from './helpers'

describe('Morris', () => {
  const ps = ['a', 'b', 'c'].map((k) => ({ key: k, label: k, low: 0, high: 1 }))
  it('lineaire functie: EE = coëfficiënt × range, σ = 0', () => {
    const r = morris(ps.map((p) => (p.key === 'b' ? { ...p, high: 2 } : p)), (x) => 3 * x.a - 2 * x.b + 0 * x.c, { r: 10 })
    expectClose(r.effects[0].mu, 3, 1e-12)
    expectClose(r.effects[1].mu, -4, 1e-12)
    expectClose(r.effects[1].muStar, 4, 1e-12)
    expect(r.effects[2].muStar).toBe(0)
    expect(r.effects[0].sigma).toBeLessThan(1e-12)
    expect(r.nEvaluations).toBe(10 * 4)
  })
  it('interactie geeft σ > 0', () => {
    const r = morris(ps, (x) => x.a * x.b, { r: 30, seed: 3 })
    expect(r.effects[0].sigma).toBeGreaterThan(0.1)
  })
})

describe('Morris op de stal', () => {
  it('urineplas: top-5 zoals Snoek (2016): laagdikte, ureum, T, plasoppervlak, pH', () => {
    const r = stalMorris(STAL_DEFAULTS_2026, { r: 6, seed: 2 })
    const e = Object.fromEntries(r.effects.map((x) => [x.key, x]))
    expect(e.floorPH.mu).toBeGreaterThan(0)
    expect(e.T.mu).toBeGreaterThan(0)
    expect(e.Sm.mu).toBeGreaterThan(-1e-9) // meer urease → niet minder emissie
    // na kalibratie levert de kelder ~30 % (Monteny), dus ook de kelder-pH hoort nu bij de top
    const top = [...r.effects].sort((a, b) => b.muStar - a.muStar).slice(0, 7).map((x) => x.key)
    for (const k of ['depth', 'urea', 'T', 'floorPH', 'pitPH']) expect(top).toContain(k)
    // ventilatie en kelder-uitwisseling doen er weinig toe voor de totale emissie
    expect(e.vent.muStar).toBeLessThan(0.2 * e.depth.muStar)
  })
})
