import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  addNoise, constantSeries, createRng, days1toN, noiseSeries, normal, parseSeriesCsv, resampleSeries,
  seasonalSeries, SEASONAL_PRESETS, seriesToCsv, truncatedNormal,
} from '../inputs'
import { bandsFrom, runMonteCarlo } from '../montecarlo'
import { expectClose } from './helpers'

const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length
const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((v) => (v - m) ** 2))) }

describe('RNG en verdelingen', () => {
  it('zelfde seed → zelfde reeks, andere seed → andere reeks', () => {
    const a = createRng(7); const b = createRng(7); const c = createRng(8)
    const ra = [a(), a(), a()]; expect([b(), b(), b()]).toEqual(ra); expect(c()).not.toBe(ra[0])
  })
  it('normaal: gemiddelde en std kloppen', () => {
    const r = createRng(1); const x = Array.from({ length: 20000 }, () => normal(r, 3, 2))
    expectClose(mean(x), 3, 0.02); expectClose(sd(x), 2, 0.02)
  })
  it('afgeknot normaal blijft binnen de grenzen', () => {
    const r = createRng(2); const x = Array.from({ length: 5000 }, () => truncatedNormal(r, 0.5, 2, 0.1, 3))
    expect(Math.min(...x)).toBeGreaterThanOrEqual(0.1); expect(Math.max(...x)).toBeLessThanOrEqual(3)
  })
  it('AR(1)-ruis: juiste std en lag-1 autocorrelatie', () => {
    const x = noiseSeries(createRng(3), 20000, 1.5, 0.8)
    expectClose(sd(x), 1.5, 0.05)
    const m = mean(x); let num = 0, den = 0
    for (let i = 1; i < x.length; i++) num += (x[i] - m) * (x[i - 1] - m)
    for (const v of x) den += (v - m) ** 2
    expectClose(num / den, 0.8, 0.03)
  })
})

describe('invoerreeksen', () => {
  it('optie 1/2: vast en vast + ruis (geklemd binnen fysisch bereik)', () => {
    const d = days1toN(1, 30)
    expect(constantSeries(d, 2.5, 7.8, 10).pH.every((v) => v === 7.8)).toBe(true)
    const n = constantSeries(d, 2.5, 7.8, 10, { tan: 0.3, pH: 5, T_C: 2, rho: 0, seed: 1 })
    expect(Math.max(...n.pH)).toBeLessThanOrEqual(9.5); expect(Math.min(...n.pH)).toBeGreaterThanOrEqual(6)
  })
  it('seizoen: start, piek halverwege en terug naar start (bug 2025-generator gecorrigeerd)', () => {
    const p = SEASONAL_PRESETS['Jaar (365 d)']
    const s = seasonalSeries(days1toN(1, 365), p.spec)
    expectClose(s.T_C[0], 7, 1e-12); expectClose(s.T_C[182], 22, 1e-9); expectClose(s.T_C[364], 7, 1e-9)
    expectClose(s.tan_gN_per_kg[364], 4.5, 1e-12)
  })
  it('CSV van 2025 inlezen, resamplen en terugschrijven', () => {
    const txt = readFileSync(new URL('../../../../Emissies_Boer_2025/Ammoniak_naar_Stal_Lucht/Data/zomer_realistisch_120dagen.csv', import.meta.url), 'utf8')
    const s = parseSeriesCsv(txt)
    expect(s.day.length).toBe(120)
    const r = resampleSeries(s, days1toN(10, 20))
    expect(r.day.length).toBe(11); expect(r.T_C[0]).toBe(s.T_C[9])
    const back = parseSeriesCsv(seriesToCsv(s))
    expectClose(back.pH[50], s.pH[50], 1e-3)
  })
  it('CSV met puntkomma en decimale komma', () => {
    const s = parseSeriesCsv('Dag;TAN_g_N_per_kg;pH;Temperatuur_C\n1;2,5;7,8;10\n3;3,5;7,6;12')
    expect(s.tan_gN_per_kg).toEqual([2.5, 3.5])
    expect(resampleSeries(s, [2]).T_C[0]).toBe(11)
  })
  it('ontbrekende kolom geeft duidelijke fout', () => {
    expect(() => parseSeriesCsv('Dag,pH\n1,7')).toThrow(/TAN_g_N_per_kg/)
  })
  it('ruis is reproduceerbaar via seed', () => {
    const base = constantSeries(days1toN(1, 10), 2, 7.5, 10)
    const nz = { tan: 0.2, pH: 0.1, T_C: 1, rho: 0.5, seed: 9 }
    expect(addNoise(base, nz)).toEqual(addNoise(base, nz))
  })
})

describe('Monte Carlo', () => {
  it('lineair model: banden kloppen met de theorie', () => {
    const r = runMonteCarlo({ a: { mean: 10, std: 2 } }, 20000, (p) => [p.a, 2 * p.a], 5)
    expectClose(r.bands.mean[0], 10, 0.01); expectClose(r.bands.std[1], 4, 0.03)
    expectClose(r.bands.p16[0], 8, 0.02); expectClose(r.bands.p97_5[0], 13.92, 0.02)
  })
  it('percentielen zoals numpy (lineaire interpolatie)', () => {
    const b = bandsFrom([[1], [2], [3], [4], [5]])
    expect(b.p50[0]).toBe(3); expectClose(b.p16[0], 1.64, 1e-12); expectClose(b.p2_5[0], 1.1, 1e-12)
  })
})
