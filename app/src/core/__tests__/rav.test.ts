import { describe, expect, it } from 'vitest'
import { animalById, animalSeries, applyAnimalToChain, ravSystems, type AnimalProfile, type RavCode } from '../models/animals'
import { CHAIN_DEFAULTS, runChain } from '../models/chain'
import { compareAllRav, compareRavSystems, summarizeRav } from '../models/ravCompare'
import { applyRavSystem, classifyRav, DRAIN_FAMILIES, DRYING_FAMILIES, PRACTICE_REALIZATION } from '../models/ravTechniques'

const melk = animalById('melkkoe')!
const varken = animalById('vleesvarken')!
const fake = (o: string): RavCode => ({ ...ravSystems(melk)[0], o })
const ids = (o: string, a: AnimalProfile = melk) => classifyRav(fake(o), a).map((d) => d.technique.id)

describe('Rav-systemen mechanistisch', () => {
  it('herkenning: luchtwasser-%, max. emitterend oppervlak, stankafsluiter, overige systemen', () => {
    const w = classifyRav(fake('Chemisch luchtwassysteem 95% emissiereductie'), melk)
    expect(w.map((d) => d.technique.id)).toEqual(['wasser'])
    expect(w[0].value).toBeCloseTo(0.95)
    const o = classifyRav(fake('emitterend oppervlak mestkanaal groter dan 0,5 m 2 , maar maximaal 0,67 m 2 per dierplaats'), varken)
    expect(o.find((d) => d.technique.id === 'oppervlak')?.value).toBeCloseTo(0.67)
    expect(ids('roostervloer zonder stankafsluiter')).not.toContain('afdichting')
    expect(ids('roostervloer met stankafsluiter')).toContain('afdichting')
    expect(ids('Overige huisvestingssystemen met mestschuif')).toEqual([])
    expect(classifyRav(ravSystems(melk).find((r) => r.c === melk.ravTraditional)!, melk).length).toBeLessThanOrEqual(1)
  })

  it('snelle urineafvoer per vloerfamilie: sleufvloer zwakker dan V-vloer of bolle rubber toplaag', () => {
    const fam = (o: string, a: AnimalProfile = melk) => {
      const d = classifyRav(fake(o), a).find((x) => x.technique.id === 'afvoer')
      return d && DRAIN_FAMILIES[d.value!].id
    }
    expect(fam('ligboxenstal met sleufvloer en mestschuif')).toBe('sleuf')
    expect(fam('ligboxenstal met v-vormige vloer van gietasfalt in combinatie met een gierafvoerbuis')).toBe('vvloer')
    expect(fam('ligboxenstal met roostervloer voorzien van een bolle rubber toplaag, met mestschuif')).toBe('bol')
    expect(fam('vloer met sterk hellende langssleuven en afdichtkleppen')).toBe('sterk')
    expect(fam('roostervloer voorzien van inlays met urineafvoergaatjes in de roosterspleten')).toBe('drain')
    expect(fam('met metalen driekantroosters', animalById('zeug')!)).toBe('driekant')
    // A 1.13 en A 1.28: cassettes/kleppen = afvoer (hellende groeven) én afdichting
    for (const o of ['ligboxenstal met roostervloer voorzien van cassettes in de roosterspleten en mestschuif', 'roostervloer met rubber toplaag, kunststof kleppen in de roosterspleten en met mestschuif']) {
      expect(fam(o)).toBe('cassette')
      expect(classifyRav(fake(o), melk).map((d) => d.technique.id)).toContain('afdichting')
    }
    const f = (id: string) => DRAIN_FAMILIES.find((x) => x.id === id)!.factor
    expect(f('sleuf')).toBeGreaterThan(f('vvloer'))
    expect(f('vvloer')).toBeGreaterThan(f('bol'))
  })

  it('praktijkvariant (WLR 1286): vloertechnieken rundvee deels gerealiseerd, wasser en varkens ongewijzigd', () => {
    const o = 'ligboxenstal met roostervloer voorzien van cassettes in de roosterspleten en mestschuif'
    const rav = compareRavSystems(melk).find((r) => r.code === 'A 1.13')!
    const pr = compareRavSystems(melk, 'praktijk').find((r) => r.code === 'A 1.13')!
    expect(pr.modelReduction).toBeLessThan(0.6 * rav.modelReduction)
    expect(pr.modelReduction).toBeGreaterThan(0)
    expect(classifyRav(fake(o), melk, 'praktijk').filter((d) => d.realization === PRACTICE_REALIZATION).map((d) => d.technique.id).sort()).toEqual(['afdichting', 'afvoer'])
    expect(classifyRav(fake('chemisch luchtwassysteem 70% emissiereductie'), melk, 'praktijk')[0].realization).toBeUndefined()
    expect(classifyRav(fake('met metalen driekantroosters'), animalById('zeug')!, 'praktijk')[0].realization).toBeUndefined()
  }, 60000)

  it('mestkoeling: koeldek koelt het oppervlak (niet onder het koelmiddel), leidingen vooral de bulk (WLR 1486)', async () => {
    const { pitTemperatures, COOLANT_T_C, PIT_SURFACE_COOLING_SHARE } = await import('../models/stal')
    expect(PIT_SURFACE_COOLING_SHARE).toBeCloseTo(1.3 / 3.8, 6)
    expect(pitTemperatures({ pitCooling_C: 3.8 }, 13.1)).toEqual({ bulk: expect.closeTo(9.3, 6), surface: expect.closeTo(11.8, 6) })
    expect(pitTemperatures({ pitSurfaceCooling_C: 12 }, 20)).toEqual({ bulk: 20, surface: COOLANT_T_C })
    expect(pitTemperatures({ pitSurfaceCooling_C: 12 }, 8).surface).toBe(8)
    const zeug = animalById('zeug')!
    const k = classifyRav(fake('115% koeloppervlak ( bij individuele huisvesting)'), zeug).find((d) => d.technique.id === 'koeling')!
    expect(k.value).toBeCloseTo(1.15, 6)
    expect(applyRavSystem({ stal: applyAnimalToChain(CHAIN_DEFAULTS, zeug).stal }, zeug, [k]).stal.pitSurfaceCooling_C).toBeGreaterThan(0)
    const m = classifyRav(fake('stal met mestkoeling'), melk).find((d) => d.technique.id === 'koeling')!
    expect(m.value).toBeUndefined()
    expect(applyRavSystem({ stal: applyAnimalToChain(CHAIN_DEFAULTS, melk).stal }, melk, [m]).stal.pitCooling_C).toBeCloseTo(3.8, 6)
  })

  it('droging per familie: deeppit verhoogt, zwevende vloer en beluchtingscapaciteit sterk, verwarming matig', () => {
    const hen = animalById('leghen')!
    const kuiken = animalById('vleeskuiken')!
    const fam = (o: string, a: AnimalProfile) => {
      const d = classifyRav(fake(o), a).find((x) => x.technique.id === 'droging')
      return d ? DRYING_FAMILIES[d.value!].id : null
    }
    expect(fam('batterij met geforceerde mestdroging (deeppitstal of highrisestal, kanalenstal)', hen)).toBe('deeppit')
    expect(fam('mestbandbatterij met geforceerde mestdroging', hen)).toBe('mestband')
    expect(fam('beluchtingcapaciteit minimaal 0,2 m³ per dier per uur', hen)).toBe('capaciteit')
    expect(fam('zwevende vloer met strooiseldroging', kuiken)).toBe('vloer')
    expect(fam('grondhuisvesting met mestbeluchting via buizen onder de beun', hen)).toBe('belucht')
    expect(fam('stal met luchtmengsysteem voor droging strooisellaag in combinatie met een warmtewisselaar', kuiken)).toBe('warmtewisselaar')
    expect(fam('stal met mixluchtventilatie', kuiken)).toBe('verwarming')
    const f = (id: string) => DRYING_FAMILIES.find((x) => x.id === id)!.factor
    expect(f('deeppit')).toBeGreaterThan(1)
    expect(f('vloer')).toBeLessThan(f('warmtewisselaar'))
    expect(f('warmtewisselaar')).toBeLessThan(f('verwarming'))
    const rows = compareRavSystems(kuiken).filter((r) => r.techniques.some((t) => t.id === 'droging'))
    const mae = rows.reduce((q, r) => q + Math.abs(r.modelReduction - r.ravReduction), 0) / rows.length
    expect(mae).toBeLessThan(8)
  }, 60000)

  it('verkleind emitterend oppervlak: bij varkens schaalt het bevuilde rooster mee, bij rundvee niet', () => {
    const big = animalById('big')!
    const rows = compareRavSystems(big).filter((r) => r.techniques.length === 1 && r.techniques[0].id === 'oppervlak')
    expect(rows.length).toBeGreaterThan(4)
    const bias = rows.reduce((q, r) => q + r.modelReduction - r.ravReduction, 0) / rows.length
    expect(Math.abs(bias)).toBeLessThan(5)
    // melkkoe: vloer (urineplassen) ongewijzigd, alleen de kelder kleiner
    const o = classifyRav(fake('emitterend mestoppervlak maximaal 1,2 m 2 per koe'), melk)
    const base = applyAnimalToChain(CHAIN_DEFAULTS, melk)
    const c = applyRavSystem({ stal: base.stal }, melk, o)
    expect(c.stal.puddle).toEqual(base.stal.puddle)
    expect(c.stal.pit.area_m2_per_animal).toBeLessThan(base.stal.pit.area_m2_per_animal)
  }, 60000)

  it('kelderluchtafzuiging met wasser: alleen de kelderemissie wordt afgevangen; spoelgoten apart', () => {
    const k = classifyRav(fake('natuurlijk geventileerde ligboxenstal met mechanische kelderluchtafzuiging met een chemisch luchtwassysteem (95% emissiereductie)'), melk)
    const w = k.find((d) => d.technique.id === 'wasser')!
    expect(w.value).toBeCloseTo(-0.95)
    const row = compareRavSystems(melk).find((r) => r.code === 'A 1.39')!
    // vloer blijft emitteren: veel meer dan 5 % van traditioneel over
    expect(row.model).toBeGreaterThan(0.2 * row.modelTraditional)
    expect(ids('spoelgotensysteem met dunne mest', varken)).toEqual(['spoelgoten'])
    expect(ids('loopstal met roostervloer met spoelsysteem')).toContain('spoelen')
  })

  it('vergelijking: alle systemen eindig; luchtwassers volgen de Rav; samenvatting', () => {
    const rows = compareAllRav()
    expect(rows.length).toBeGreaterThan(200)
    for (const r of rows) expect(Number.isFinite(r.model) && r.model >= 0).toBe(true)
    const washers = rows.filter((r) => r.techniques.length === 1 && r.techniques[0].id === 'wasser')
    expect(washers.length).toBeGreaterThan(20)
    // enkele luchtwassers bouwen voort op een ander basissysteem (E 2.5.1/2) of noemen geen %: tot ~10 %-punt
    const d = washers.map((r) => Math.abs(r.modelReduction - r.ravReduction)).sort((a, b) => a - b)
    expect(d[Math.floor(d.length / 2)]).toBeLessThan(1)
    expect(d[d.length - 1]).toBeLessThan(12)
    const s = summarizeRav(rows)
    expect(s.covered / s.n).toBeGreaterThan(0.8)
    expect(s.r).toBeGreaterThan(0.85)
    expect(s.mae).toBeLessThan(9)
  }, 60000)

  it('technieken verlagen de emissie (geen enkele techniek verhoogt, behalve volledig rooster)', () => {
    for (const r of compareRavSystems(varken)) {
      if (r.techniques.some((t) => t.id === 'volrooster')) continue
      expect(r.model).toBeLessThanOrEqual(r.modelTraditional * 1.0001)
    }
  }, 60000)

  it('keten met luchtwasser: emissie × (1 − η), N-balans sluit en afgevangen N > 0', () => {
    const s = animalSeries(melk)
    const c = applyAnimalToChain(CHAIN_DEFAULTS, melk)
    const base = runChain(c, s)
    const ts = classifyRav(fake('biologisch luchtwassysteem 70% emissiereductie'), melk)
    const r = runChain(applyRavSystem(c, melk, ts), s)
    expect(r.E_kgNH3_per_animal_year / base.E_kgNH3_per_animal_year).toBeCloseTo(0.3, 2)
    expect(Math.abs(r.nFlows.closure_rel)).toBeLessThan(1e-3)
    expect(r.nFlows.scrubbed).toBeGreaterThan(0)
  }, 60000)
})

describe('controles na de code-review', () => {
  it('twee-film: vloeistofzijdige weerstand H·α/k_L (TAN diffundeert), α = 1 geeft de oude formule', async () => {
    const { overallK_m_s, surfaceTransfer } = await import('../transfer')
    const { henryNH3_cc, fractionNH3 } = await import('../chemistry')
    const kG = 2e-3, kL = 2e-5, T = 15
    expect(overallK_m_s(kG, kL, T, 1)).toBeCloseTo(1 / (1 / kG + henryNH3_cc(T) / kL), 12)
    const s = surfaceTransfer({ tan_mol_per_m3: 100, pH: 8.5, T_C: T, airVelocity_m_s: 0.3, length_m: 1.2, kL_m_s: kL })
    expect(s.K_m_s).toBeCloseTo(1 / (1 / s.kG_m_s + (henryNH3_cc(T) * fractionNH3(T, 8.5)) / kL), 12)
    expect(s.K_m_s / s.kG_m_s).toBeGreaterThan(0.99) // vrijwel gaszijdig beperkt
  })

  it('vloermaatregelen doen niets bij vaste mest (geen urineplassen van een melkkoe)', async () => {
    const { applyMeasures, measureApplies, MEASURES } = await import('../models/measures')
    const c = applyAnimalToChain(CHAIN_DEFAULTS, animalById('leghen')!)
    const m = applyMeasures(c, ['water', 'urease', 'schuif', 'vloer'])
    expect(m.stal.floorModel).toBe('vast')
    expect(m.stal.puddle).toBeUndefined()
    expect(MEASURES.filter((x) => measureApplies(x, c)).map((x) => x.id)).toEqual(['voer'])
  })

  it('mestopvang in water verdunt: zelfde N-aanvoer en zelfde urine op de vloer', () => {
    const a = animalById('big')!
    const c = applyAnimalToChain(CHAIN_DEFAULTS, a)
    const ts = classifyRav(fake('mestopvang in water in combinatie met een mestafvoersysteem'), a)
    expect(ts.map((d) => d.technique.id)).toContain('water')
    const d = applyRavSystem(c, a, ts)
    const N = (k: typeof c.kelder) => k.production_kg_per_animal_day * (k.tan_in + k.urea_in + k.orgN_in)
    expect(N(d.kelder)).toBeCloseTo(N(c.kelder), 10)
    expect(d.kelder.production_kg_per_animal_day * d.kelder.urea_in).toBeCloseTo(c.kelder.production_kg_per_animal_day * c.kelder.urea_in, 10)
    expect(d.kelder.tan_in).toBeLessThan(c.kelder.tan_in)
  })
})
