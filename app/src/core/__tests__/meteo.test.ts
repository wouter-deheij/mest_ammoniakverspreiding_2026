import { describe, expect, it } from 'vitest'
import { erf } from '../numeric'
import {
  AnnualPlume, CLASSES, independentStats, isTurnerDay, NL_INDICATIVE, parseMeteoCsv, pasquillTurner, sectorOf, statsFromHours, sunTimesUT, type MeteoStats,
} from '../models/meteo'
import { PLUME_DEFAULTS_2026, Plume2026, windAtHeight } from '../models/plume'
import { expectClose } from './helpers'

const { u_m_s: _u, stability: _s, ...BASE } = PLUME_DEFAULTS_2026

/** Alles uit één sector en één klasse */
function single(nSectors: number, fromDeg: number, k: string, u: number): MeteoStats {
  const s0 = sectorOf(fromDeg, nSectors)
  return {
    nSectors,
    freq: Array.from({ length: nSectors }, (_, s) => CLASSES.map((c) => (s === s0 && c === k ? 1 : 0))),
    u: Array.from({ length: nSectors }, () => CLASSES.map(() => u)),
    source: 'test',
  }
}

describe('hulpfuncties meteo', () => {
  it('erf klopt met tabelwaarden', () => {
    expectClose(erf(0.5), 0.5204998778, 1e-6)
    expectClose(erf(1), 0.8427007929, 1e-6)
    expectClose(erf(-2), -0.9953222650, 1e-6)
  })
  it('sectorindeling: 12 sectoren, noord = 0, randen naar de volgende sector', () => {
    expect(sectorOf(0, 12)).toBe(0)
    expect(sectorOf(350, 12)).toBe(0)
    expect(sectorOf(15, 12)).toBe(1)
    expect(sectorOf(270, 12)).toBe(9)
    expect(sectorOf(-90, 12)).toBe(9)
  })
  it('Pasquill–Turner', () => {
    expect(pasquillTurner(1.5, 800, 0)).toBe('A')
    expect(pasquillTurner(4, 400, 3)).toBe('C')
    expect(pasquillTurner(10, 800, 0)).toBe('C')
    expect(pasquillTurner(2.5, 0, 2)).toBe('F')
    expect(pasquillTurner(4, 0, 6)).toBe('D')
    expect(pasquillTurner(1, 0, 8)).toBe('D')
  })
  it('Turner: nacht van 1 uur vóór zonsondergang tot 1 uur na zonsopgang (zonsstand, niet Q > 0)', () => {
    // 21 juni, De Bilt: zon op ≈ 3:20 UT, onder ≈ 20:00 UT
    const { rise, set } = sunTimesUT(172)
    expect(rise).toBeGreaterThan(3.1)
    expect(rise).toBeLessThan(3.6)
    expect(set).toBeGreaterThan(19.8)
    expect(set).toBeLessThan(20.3)
    expect(isTurnerDay('20240621', 4)).toBe(false) // 3–4 UT: net na zonsopgang → nacht
    expect(isTurnerDay('20240621', 6)).toBe(true)
    expect(isTurnerDay('20240621', 20)).toBe(false) // 19–20 UT: laatste uur vóór zonsondergang → nacht
    // schemeruur met wat straling: nacht-tabel (helder, 2,5 m/s → F) in plaats van dag-tabel (zwak → C)
    expect(pasquillTurner(2.5, 20, 2, false)).toBe('F')
    expect(pasquillTurner(2.5, 20, 2)).toBe('C')
    // 21 december, 12 UT: dag
    expect(isTurnerDay('20241221', 12)).toBe(true)
  })
})

describe('frequentietabel', () => {
  it('indicatieve NL-klimatologie telt op tot 1', () => {
    const st = independentStats(NL_INDICATIVE.sectorPct, NL_INDICATIVE.classPct, NL_INDICATIVE.uClass)
    expectClose(st.freq.flat().reduce((a, b) => a + b, 0), 1, 1e-12)
  })
  it('uit uurdata: harmonisch gemiddelde u, windstilte gelijk verdeeld', () => {
    const st = statsFromHours([
      { dir_deg: 270, u_m_s: 2, stability: 'D' },
      { dir_deg: 265, u_m_s: 6, stability: 'D' },
      { dir_deg: NaN, u_m_s: 0, stability: 'F' },
      { dir_deg: 90, u_m_s: 4, stability: 'B' },
    ], 12)
    expectClose(st.freq.flat().reduce((a, b) => a + b, 0), 1, 1e-12)
    expectClose(st.freq[9][3], 0.5, 1e-12)
    expectClose(st.u[9][3], 3, 1e-12) // 1/((1/2+1/6)/2)
    expectClose(st.freq[4][5], 0.25 / 12, 1e-12)
    expectClose(st.u[4][5], 0.5, 1e-12) // windstil → u_min
  })
  it('leest KNMI-uurgegevens', () => {
    const txt = [
      'BRON: KONINKLIJK NEDERLANDS METEOROLOGISCH INSTITUUT (KNMI)',
      '# STN,YYYYMMDD,   HH,   DD,   FH,   FF,   FX,    T,    Q,    N',
      '  260,20240601,   13,  270,   40,   40,   60,  200,  250,    2',
      '  260,20240601,   23,  200,   25,   20,   40,  150,    0,    1',
      '  260,20240602,    3,  990,   10,   10,   20,  120,    0,    8',
      '  260,20240602,    4,     ,     ,     ,     ,  120,    0,    8',
    ].join('\n')
    const r = parseMeteoCsv(txt)
    expect(r.kind).toBe('knmi')
    expect(r.station).toBe('260')
    expect(r.hours).toHaveLength(3)
    expect(r.hours[0]).toEqual({ dir_deg: 270, u_m_s: 4, stability: 'B' }) // 250 J/cm² ≈ 694 W/m², 4 m/s → B
    expect(r.hours[1].stability).toBe('F')
    expect(Number.isNaN(r.hours[2].dir_deg)).toBe(true)
    expect(r.hours[2].stability).toBe('D')
  })
  it('leest een eenvoudige CSV (richting; snelheid; klasse)', () => {
    const r = parseMeteoCsv('richting;u;klasse\n270;5,5;D\n90;2;f\n')
    expect(r.kind).toBe('simpel')
    expect(r.hours).toEqual([{ dir_deg: 270, u_m_s: 5.5, stability: 'D' }, { dir_deg: 90, u_m_s: 2, stability: 'F' }])
  })
})

describe('jaargemiddelde pluim', () => {
  it('smalle sector → gewone Gaussische pluim', () => {
    const ap = new AnnualPlume(BASE, single(360, 270, 'D', 5), 20_000, BASE.H_m) // wind uit het westen → pluim naar het oosten
    const p = new Plume2026({ ...BASE, stability: 'D', u_m_s: 5 })
    expectClose(ap.concentration_g_m3(300, 0, 1.5), p.concentration_g_m3(300, 0, 1.5), 0.02)
    expectClose(ap.concentration_g_m3(300, 20, 1.5), p.concentration_g_m3(300, 20, 1.5), 0.03)
    expect(ap.concentration_g_m3(-300, 0, 1.5)).toBeLessThan(1e-12)
  })
  it('massabehoud: uniforme windroos, u·∮∫ C r dφ dz = Q (zonder depositie)', () => {
    const n = 12
    const st: MeteoStats = {
      nSectors: n,
      freq: Array.from({ length: n }, () => CLASSES.map((c) => (c === 'D' ? 1 / n : 0))),
      u: Array.from({ length: n }, () => CLASSES.map(() => 4)),
      source: 'test',
    }
    const ap = new AnnualPlume({ ...BASE, depletion: false }, st, 20_000, BASE.H_m)
    const r = 500
    const nPhi = 720
    const nz = 400
    const zMax = 400
    let s = 0
    for (let i = 0; i < nPhi; i++) {
      const a = (2 * Math.PI * i) / nPhi
      for (let j = 0; j <= nz; j++) {
        const w = j === 0 || j === nz ? 0.5 : 1
        s += w * ap.concentration_g_m3(r * Math.sin(a), r * Math.cos(a), (j * zMax) / nz)
      }
    }
    const flux = s * ((2 * Math.PI) / nPhi) * r * (zMax / nz) * 4
    expectClose(flux, BASE.Q_g_s, 5e-3)
  })
  it('wind op 10 m wordt omgerekend naar bronhoogte (standaard), net als op de Keten-pagina', () => {
    const st = single(360, 270, 'D', 5)
    const ap = new AnnualPlume(BASE, st)
    const uSrc = windAtHeight(5, BASE.H_m)
    expect(ap.windFactor).toBeCloseTo(uSrc / 5, 10)
    expectClose(ap.concentration_g_m3(300, 0, 1.5), new Plume2026({ ...BASE, stability: 'D', u_m_s: uSrc }).concentration_g_m3(300, 0, 1.5), 0.02)
    expect(new AnnualPlume({ ...BASE, H_m: 10 }, st).windFactor).toBe(1)
  })
  it('gedeponeerde fractie binnen R = 1 − gewogen fractie nog in de lucht', () => {
    const st = independentStats(NL_INDICATIVE.sectorPct, NL_INDICATIVE.classPct, NL_INDICATIVE.uClass)
    const ap = new AnnualPlume(BASE, st, 20_000, BASE.H_m)
    const R = 1000
    let expected = 0
    st.freq.forEach((row, s) => row.forEach((f, k) => {
      if (f > 0) expected += f * (1 - new Plume2026({ ...BASE, stability: CLASSES[k], u_m_s: st.u[s][k] }).airborneFraction(R))
    }))
    expectClose(ap.depositedFractionWithin(R), expected, 1e-9)
    expect(expected).toBeGreaterThan(0.01)
  })
  it('overheersende zuidwestenwind → hogere concentratie noordoost dan zuidwest', () => {
    const ap = new AnnualPlume(BASE, independentStats(NL_INDICATIVE.sectorPct, NL_INDICATIVE.classPct, NL_INDICATIVE.uClass))
    const d = 400 / Math.SQRT2
    expect(ap.concentration_g_m3(d, d, 1.5)).toBeGreaterThan(1.5 * ap.concentration_g_m3(-d, -d, 1.5))
  })
})

describe('KNMI-windrozen (uurgegevens 2021–2025)', () => {
  it('statsFromRose = statsFromHours op dezelfde uren (10°-richtingen, windstil verdeeld)', async () => {
    const { statsFromRose, statsFromHours, CLASSES: K } = await import('../models/meteo')
    const hours = Array.from({ length: 500 }, (_, i) => ({ dir_deg: i % 7 === 0 ? NaN : ((i * 37) % 36) * 10 || 360, u_m_s: 0.3 + (i % 11) * 0.7, stability: K[i % 6] }))
    const rose = { hours: 500, n: Array.from({ length: 36 }, () => [0, 0, 0, 0, 0, 0]), inv: Array.from({ length: 36 }, () => [0, 0, 0, 0, 0, 0]), varN: [0, 0, 0, 0, 0, 0], varInv: [0, 0, 0, 0, 0, 0] }
    for (const h of hours) {
      const k = K.indexOf(h.stability), ui = 1 / Math.max(h.u_m_s, 0.5)
      if (Number.isFinite(h.dir_deg)) { const b = Math.round(h.dir_deg / 10) % 36; rose.n[b][k]++; rose.inv[b][k] += ui } else { rose.varN[k]++; rose.varInv[k] += ui }
    }
    for (const n of [8, 12, 16, 36]) {
      const a = statsFromRose([rose], n), b = statsFromHours(hours, n)
      a.freq.forEach((row, s) => row.forEach((f, k) => { expect(f).toBeCloseTo(b.freq[s][k], 12); expect(a.u[s][k]).toBeCloseTo(b.u[s][k], 10) }))
    }
  })
  it('De Bilt 2021–2025: 14 stations, frequenties sommeren tot 1, zuidwest overheerst, D meest voorkomend', async () => {
    const { statsFromRose } = await import('../models/meteo')
    const data = (await import('../../data/knmi_windrozen.json')).default as unknown as { stations: Record<string, { years: Record<string, never> }> }
    expect(Object.keys(data.stations)).toHaveLength(14)
    const st = statsFromRose(Object.values(data.stations['260'].years), 8)
    expect(st.freq.flat().reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10)
    const bySector = st.freq.map((r) => r.reduce((a, b) => a + b, 0))
    expect(bySector.indexOf(Math.max(...bySector))).toBe(5) // 225° (ZW)
    const byClass = [0, 1, 2, 3, 4, 5].map((k) => st.freq.reduce((q, r) => q + r[k], 0))
    expect(byClass.indexOf(Math.max(...byClass))).toBe(3)
  })
})
