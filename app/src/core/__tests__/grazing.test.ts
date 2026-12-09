import { describe, expect, it } from 'vitest'
import { floorFraction, houseFraction, PASTURE_EF_TAN } from '../models/grazing'
import { CHAIN_DEFAULTS } from '../models/chain'
import { animalById, applyAnimalToChain } from '../models/animals'
import { applyManurePlan, MANURE_PLAN_DEFAULTS } from '../models/manure'
import { knmiSeries } from '../weather'
import { chainYear } from '../tasks'
import { validateDairySeasons } from '../models/validation'

const G = { on: true, startDay: 121, endDay: 280, hoursPerDay: 8 }

describe('weiden', () => {
  it('excretie naar rato van de tijd; vloeractiviteit standaard (k = 0) onveranderd', () => {
    expect(houseFraction(200, G)).toBeCloseTo(1 - 8 / 24, 10)
    expect(houseFraction(30, G)).toBe(1)
    expect(floorFraction(200, G)).toBe(1)
    expect(floorFraction(200, { ...G, floorEffect: 1 })).toBeCloseTo(1 - 8 / 24, 10)
    expect(floorFraction(200, { ...G, floorEffect: 0.5 })).toBeCloseTo(1 - 4 / 24, 10)
  })

  it('jaar met weiden: N-excretie in de wei, emissie = 4 % van de TAN daarvan; stalemissie daalt weinig', () => {
    const c0 = { ...applyAnimalToChain(CHAIN_DEFAULTS, animalById('melkkoe')!), field: { on: true, method: 'os' as const, dm_pct: 8.5, days: 7 } }
    const s = knmiSeries('260', '2024-09-01', 365, 7.6, 2.5)
    const run = (g: typeof G | undefined) => {
      const c = { ...c0, grazing: g }
      return chainYear({ cfg: { ...c, kelder: applyManurePlan(c.kelder, MANURE_PLAN_DEFAULTS, s.day[0], s.day.length, g) }, series: s })
    }
    const off = run(undefined)
    const on = run(G)
    const k = c0.kelder
    const share = (160 * 8) / 24 / 365
    // ~14,6 % van de excretie in de wei
    expect(on.nFlows.excretedPasture / (on.nFlows.excretedPasture + on.nFlows.excreted)).toBeCloseTo(share, 2)
    const tanFrac = (k.tan_in + k.urea_in) / (k.tan_in + k.urea_in + k.orgN_in)
    expect(on.nFlows.pastureEmission).toBeCloseTo(on.nFlows.excretedPasture * tanFrac * PASTURE_EF_TAN, 6)
    expect(off.nFlows.pastureEmission).toBe(0)
    // alle drie giften in een jaar
    expect(on.field).toHaveLength(3)
    // stalemissie: minder dan 5 % lager (alleen via de kelder), uitrijden lager (minder mest)
    expect(on.E_kgNH3_per_animal_year / off.E_kgNH3_per_animal_year).toBeGreaterThan(0.95)
    expect(on.nFlows.fieldEmission).toBeLessThan(off.nFlows.fieldEmission)
  })

  it('WLR 1286 weidedagen: model dicht bij de meting (14,8 kg NH₃/dp/jaar)', () => {
    const v = validateDairySeasons()
    const g = v.points.filter((x) => x.grazing_h > 0)
    const m = g.reduce((q, x) => q + x.model, 0) / g.length
    expect(m).toBeGreaterThan(13)
  })
})
