import { describe, expect, it } from 'vitest'
import { compareWithNema, NEMA, nemaStalFactor } from '../models/nema'
import { expectClose } from './helpers'

describe('NEMA-vergelijking (K3)', () => {
  it('stalfactor volgt het weidesysteem (WOt 264, tabel B10.2)', () => {
    expect(nemaStalFactor(false, 8).kg).toBe(13.0)
    expect(nemaStalFactor(true, 7).kg).toBe(11.9)
    expect(nemaStalFactor(true, 17).kg).toBe(10.33)
  })
  it('NEMA-factor × N-stroom van het model; modelfactor in dezelfde eenheid', () => {
    const rows = compareWithNema({
      n: 100, rav_kg: 13, grazing: { on: false, hoursPerDay: 0 },
      stal_kgNH3: 1300, stalTAN_kgN: 8000,
      storage: { on: true, cover: 'folie', inN_kgN: 20_000, emission_kgN: 200 },
      field: { on: true, method: 'os', tan_kgN: 10_000, emission_kgN: 1500 },
      pasture: { tan_kgN: 0, emission_kgN: 0 },
    })
    expect(rows.map((r) => r.post)).toEqual(['Stal', 'Opslag buiten', 'Uitrijden'])
    const [stal, opslag, veld] = rows
    expectClose(stal.nema_kgNH3, 1300, 1e-12)
    expectClose(stal.rav_kgNH3, 1300, 1e-12)
    expectClose(opslag.modelFactor, 1.0, 1e-12)
    expectClose(opslag.nema_kgNH3, (0.01 * 20_000 * 17.031) / 14.007, 1e-9)
    expectClose(veld.modelFactor, 15, 1e-12)
    expect(veld.nemaFactor).toBe(NEMA.toediening_pctTAN.os)
  })
  it('open opslag krijgt de NEMA-factor voor niet afgedekt; wei alleen bij TAN in de wei', () => {
    const rows = compareWithNema({
      n: 10, grazing: { on: true, hoursPerDay: 8 }, stal_kgNH3: 100, stalTAN_kgN: 800,
      storage: { on: true, cover: 'open', inN_kgN: 1000, emission_kgN: 20 },
      field: { on: false, method: 'os', tan_kgN: 0, emission_kgN: 0 },
      pasture: { tan_kgN: 500, emission_kgN: 20 },
    })
    expect(rows.find((r) => r.post === 'Opslag buiten')!.nemaFactor).toBe(4.8)
    expect(rows.find((r) => r.post === 'Wei')!.modelFactor).toBeCloseTo(4, 12)
    expect(Number.isNaN(rows[0].rav_kgNH3)).toBe(true)
    expect(rows[0].nemaFactor).toBe(11.9)
  })
})
