import { describe, expect, it } from 'vitest'
import { animalById, applyAnimalToChain, OUTDOOR_NL } from '../models/animals'
import { CHAIN_DEFAULTS, runChain, type ChainConfig } from '../models/chain'
import { applyManurePlan, MANURE_PLAN_DEFAULTS } from '../models/manure'
import { applyStoragePlan, coverReduction, CRUST_DEFAULTS, crustActive, crustMax, STORAGE_DEFAULTS, type CrustSpec, type StorageCover } from '../models/opslag'
import { FIELD_DEFAULTS } from '../models/alfam2'
import { seasonalSeries } from '../inputs'

// heel jaar vanaf 1 september, melkvee, rekenregel met 3 giften
const START = 244
const N = 365
const days = Array.from({ length: N }, (_, i) => START + i)
const series = seasonalSeries(days, { ...OUTDOOR_NL, tan_start: 2.5, tan_end: 2.5, pH_mean: 7.6, pH_trend: 0 })
const base: ChainConfig = { ...applyAnimalToChain(CHAIN_DEFAULTS, animalById('melkkoe')!), field: { ...FIELD_DEFAULTS, on: true, pig: false } }

const NO_CRUST: CrustSpec = { ...CRUST_DEFAULTS, on: false }

function withStorage(cover: StorageCover, on = true, crust: CrustSpec = NO_CRUST) {
  if (!on) return runChain({ ...base, kelder: applyManurePlan(base.kelder, MANURE_PLAN_DEFAULTS, START, N, base.grazing) }, series)
  const p = applyStoragePlan(base.kelder, { ...STORAGE_DEFAULTS, on: true, cover, crust }, MANURE_PLAN_DEFAULTS, START, N, base.grazing)
  return runChain({ ...base, kelder: p.kelder, storage: p.storage }, series)
}

describe('M12: mestopslag buiten', () => {
  const open = withStorage('open')
  const tent = withStorage('tent')
  const none = withStorage('open', false)

  it('N-balans over kelder + opslag sluit', () => {
    for (const r of [open, tent]) {
      expect(r.success).toBe(true)
      const s = r.storage!
      expect(Math.abs(s.balance.closure_rel)).toBeLessThan(1e-9)
      // wat de kelder afvoert, komt in de opslag (overpompen binnen de periode)
      expect(s.balance.in_kgN).toBeCloseTo(r.nFlows.removed, 6)
      const f = r.nFlows
      const inN = f.initialPit + f.excreted + f.storageInitial
      const outN = f.floorEmission + f.pitEmission + f.finalPit + f.storageEmission + f.storageFinal + f.toField
      expect(Math.abs(inN - outN) / inN).toBeLessThan(2e-3)
    }
  })

  it('afdekking verlaagt de emissie evenredig; tent < open', () => {
    expect(tent.nFlows.storageEmission).toBeLessThan(open.nFlows.storageEmission)
    expect(tent.nFlows.storageEmission / open.nFlows.storageEmission).toBeGreaterThan(1 - coverReduction('tent') - 0.02)
    expect(tent.nFlows.storageEmission / open.nFlows.storageEmission).toBeLessThan(1 - coverReduction('tent') + 0.1)
  })

  it('plausibel: open opslag rundvee binnen 0,5–3× Kupper et al. (2020: 0,08 g NH₃/m²/h) en 1–5 % van de N (NEMA onafgedekt 4,8 %)', () => {
    const s = open.storage!
    const area = applyStoragePlan(base.kelder, { ...STORAGE_DEFAULTS, on: true }, MANURE_PLAN_DEFAULTS, START, N, base.grazing).storage.area_m2
    const flux = ((open.nFlows.storageEmission * 17) / 14 * 1000) / (area * 8760)
    expect(flux).toBeGreaterThan(0.04)
    expect(flux).toBeLessThan(0.24)
    const frac = open.nFlows.storageEmission / (open.nFlows.storageInitial + s.balance.in_kgN)
    expect(frac).toBeGreaterThan(0.01)
    expect(frac).toBeLessThan(0.05)
    // eerst in de opslag, dan het land: giften en uitrijden op dezelfde dagen als zonder opslag
    expect(open.field.map((x) => x.t)).toEqual(none.field.map((x) => x.t))
  })

  it('natuurlijke korst: open rundveeopslag naar Kupper et al. (2020: 0,08 g NH₃/m²/h); breekt bij mixen, groeit weer aan', () => {
    const k = withStorage('open', true, CRUST_DEFAULTS)
    const area = applyStoragePlan(base.kelder, { ...STORAGE_DEFAULTS, on: true }, MANURE_PLAN_DEFAULTS, START, N, base.grazing).storage.area_m2
    const flux = ((k.nFlows.storageEmission * 17) / 14 * 1000) / (area * 8760)
    expect(flux).toBeGreaterThan(0.05)
    expect(flux).toBeLessThan(0.1)
    expect(k.nFlows.storageEmission).toBeLessThan(0.5 * open.nFlows.storageEmission)
    expect(Math.abs(k.storage!.balance.closure_rel)).toBeLessThan(1e-9)
    // vóór de eerste gift volledig (8,5 % ds → c_max 1), direct erna gebroken, daarna weer aangroei
    const c = k.storage!.crust
    const g = k.storage!.removals[0].day
    expect(c[g - 1]).toBeGreaterThan(0.95)
    expect(c[g + 1]).toBeLessThan(0.2)
    expect(c[g + 40]).toBeGreaterThan(0.85)
    // aanvoer bovenop breekt de korst steeds: meer emissie
    const top = withStorage('open', true, { ...CRUST_DEFAULTS, fillBelowSurface: false })
    expect(top.nFlows.storageEmission).toBeGreaterThan(k.nFlows.storageEmission)
    // dunne mest: weinig korst
    expect(crustMax(1.5)).toBe(0)
    expect(crustMax(8.5)).toBe(1)
    // varkensmest: geen natuurlijke korst
    expect(crustActive({ crust: CRUST_DEFAULTS, cover: 'open', pig: true })).toBe(false)
    // alleen bij open opslag: onder een tent verandert niets
    expect(withStorage('tent', true, CRUST_DEFAULTS).nFlows.storageEmission).toBeCloseTo(tent.nFlows.storageEmission, 9)
  })

  it('uit = oud gedrag: geen opslagstromen, naar het land = kelderafvoer', () => {
    expect(none.storage).toBeUndefined()
    expect(none.nFlows.storageEmission).toBe(0)
    expect(none.nFlows.toField).toBe(none.nFlows.removed)
  })

  it('kelder blijft laag met overpompen; stalemissie daalt licht (kleinere mesthoogte, kortere verblijftijd)', () => {
    expect(Math.max(...open.kelder.mass_kg)).toBeLessThan(0.5 * Math.max(...none.kelder.mass_kg))
    expect(open.E_kgNH3_per_animal_year).toBeLessThanOrEqual(none.E_kgNH3_per_animal_year * 1.02)
  })
})
