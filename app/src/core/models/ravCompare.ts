/**
 * Alle Rav-systemen van een diersoort mechanistisch doorrekenen en vergelijken met de Rav-factor.
 * Snel: stalmodel met klimaat op elke 15e dag van de profielreeks (zoals de kalibratie).
 */
import { animalSeries, applyAnimalToStal, ravFactor, ravSystems, type AnimalProfile, ANIMALS } from './animals'
import { evalSeries } from './calibration'
import { applyRavSystem, classifyRav, DRAIN_FAMILIES, DRYING_FAMILIES, floorSource, howDetected, PRACTICE_REDUCTION_RATIO, type Basis, type DetectedTechnique, type RavMode, type SystemConfig } from './ravTechniques'
import { STAL_DEFAULTS_2026, type StalConfig } from './stal'
import type { DailySeries } from '../inputs'

export interface RavRow {
  animalId: string
  code: string
  description: string
  techniques: { id: string; label: string; how: string; basis: Basis }[]
  rav: number
  ravTraditional: number
  /** Model [kg NH3/dp/jaar] voor dit systeem en het traditionele systeem */
  model: number
  modelTraditional: number
  /** Reductie t.o.v. traditioneel [%] (positief = minder emissie) */
  ravReduction: number
  modelReduction: number
}

const sub = (s: DailySeries, every = 15): DailySeries => {
  const idx = s.day.map((_, i) => i).filter((i) => i % every === 7)
  return { day: idx.map((i) => s.day[i]), T_C: idx.map((i) => s.T_C[i]), pH: idx.map((i) => s.pH[i]), tan_gN_per_kg: idx.map((i) => s.tan_gN_per_kg[i]) }
}

export function compareRavSystems(a: AnimalProfile, mode: RavMode = 'rav'): RavRow[] {
  const cfg: StalConfig = applyAnimalToStal(STAL_DEFAULTS_2026, a)
  const s = sub(animalSeries(a))
  const E0 = evalSeries(cfg, s).E
  const trad = ravFactor(a.ravTraditional)!
  return ravSystems(a).filter((r) => r.t === 'factor').map((r) => {
    const ts = classifyRav(r, a, mode)
    const E = ts.length ? evalSeries(applyRavSystem({ stal: cfg }, a, ts).stal, s).E : E0
    return {
      animalId: a.id,
      code: r.c,
      description: r.o,
      techniques: ts.map((d) => ({ id: d.technique.id, label: d.technique.label, how: howDetected(d), basis: d.technique.basis })),
      rav: r.nh3,
      ravTraditional: trad,
      model: E,
      modelTraditional: E0,
      ravReduction: 100 * (1 - r.nh3 / trad),
      modelReduction: 100 * (1 - E / E0),
    }
  })
}

export function compareAllRav(ids: string[] = ANIMALS.map((a) => a.id), mode: RavMode = 'rav'): RavRow[] {
  return ANIMALS.filter((a) => ids.includes(a.id)).flatMap((a) => compareRavSystems(a, mode))
}

export interface RavSummary {
  n: number
  /** Systemen met ten minste één herkende techniek */
  covered: number
  /** Gemiddeld absoluut verschil in reductie [%-punt] over de herkende systemen */
  mae: number
  /** Pearson-correlatie Rav-reductie ↔ modelreductie (herkende systemen) */
  r: number
  /** Per techniek: aantal systemen en gemiddeld verschil model − Rav [%-punt] */
  perTechnique: { id: string; label: string; n: number; bias: number; mae: number }[]
}

export function summarizeRav(rows: RavRow[]): RavSummary {
  const cov = rows.filter((x) => x.techniques.length)
  const d = cov.map((x) => x.modelReduction - x.ravReduction)
  const mean = (v: number[]) => (v.length ? v.reduce((s, y) => s + y, 0) / v.length : NaN)
  const mx = mean(cov.map((x) => x.ravReduction))
  const my = mean(cov.map((x) => x.modelReduction))
  let sxy = 0, sxx = 0, syy = 0
  for (const x of cov) {
    sxy += (x.ravReduction - mx) * (x.modelReduction - my)
    sxx += (x.ravReduction - mx) ** 2
    syy += (x.modelReduction - my) ** 2
  }
  const ids = [...new Set(cov.flatMap((x) => x.techniques.map((t) => t.id)))]
  return {
    n: rows.length,
    covered: cov.length,
    mae: mean(d.map(Math.abs)),
    r: sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN,
    perTechnique: ids.map((id) => {
      const sel = cov.filter((x) => x.techniques.some((t) => t.id === id))
      const dd = sel.map((x) => x.modelReduction - x.ravReduction)
      return { id, label: sel[0].techniques.find((t) => t.id === id)!.label, n: sel.length, bias: mean(dd), mae: mean(dd.map(Math.abs)) }
    }).sort((a, b) => b.n - a.n),
  }
}

/**
 * Fit één factor per familie van een techniek (`techId`; de familie-index is de gedetecteerde waarde)
 * op de Rav-reducties: kleinste kwadraten over de systemen van die familie, met hun overige
 * technieken. Gulden-snedezoeken op [lo, hi].
 */
function fitFamilyFactors(
  techId: string,
  families: { id: string; factor: number }[],
  applyFactor: (c: SystemConfig, x: number) => SystemConfig,
  lo0 = 0.05,
  hi0 = 1,
): { id: string; factor: number; n: number; rmse: number }[] {
  type Case = { cfg: StalConfig; s: DailySeries; E0: number; a: AnimalProfile; ts: DetectedTechnique[]; rav: number; fam: number }
  const cases: Case[] = []
  for (const a of ANIMALS) {
    const cfg: StalConfig = applyAnimalToStal(STAL_DEFAULTS_2026, a)
    const s = sub(animalSeries(a))
    let E0: number | undefined
    const trad = ravFactor(a.ravTraditional)!
    for (const r of ravSystems(a).filter((x) => x.t === 'factor')) {
      const ts = classifyRav(r, a)
      const d = ts.find((t) => t.technique.id === techId)
      if (!d) continue
      E0 ??= evalSeries(cfg, s).E
      cases.push({ cfg, s, E0, a, ts, rav: 100 * (1 - r.nh3 / trad), fam: d.value! })
    }
  }
  return families.map((f, fi) => {
    const sel = cases.filter((c) => c.fam === fi)
    const sse = (x: number) => sel.reduce((q, c) => {
      const ts = c.ts.map((d) => (d.technique.id === techId ? { technique: { ...d.technique, apply: (cc: SystemConfig) => applyFactor(cc, x) } } : d))
      const E = evalSeries(applyRavSystem({ stal: c.cfg }, c.a, ts).stal, c.s).E
      return q + (100 * (1 - E / c.E0) - c.rav) ** 2
    }, 0)
    if (!sel.length) return { id: f.id, factor: f.factor, n: 0, rmse: NaN }
    let lo = lo0, hi = hi0
    const g = (Math.sqrt(5) - 1) / 2
    let x1 = hi - g * (hi - lo), x2 = lo + g * (hi - lo), f1 = sse(x1), f2 = sse(x2)
    for (let i = 0; i < 25; i++) {
      if (f1 < f2) { hi = x2; x2 = x1; f2 = f1; x1 = hi - g * (hi - lo); f1 = sse(x1) }
      else { lo = x1; x1 = x2; f1 = f2; x2 = lo + g * (hi - lo); f2 = sse(x2) }
    }
    const x = (lo + hi) / 2
    return { id: f.id, factor: x, n: sel.length, rmse: Math.sqrt(sse(x) / sel.length) }
  })
}

/** Factor per vloerfamilie voor snelle urineafvoer (laagdikte urine), gefit op de Rav */
export const fitDrainFactors = () => fitFamilyFactors('afvoer', DRAIN_FAMILIES, floorSource)

/** Factor per drogingsfamilie (TAN in de mestlaag), gefit op de Rav; deeppit mag boven 1 */
export const fitDryingFactors = () => fitFamilyFactors('droging', DRYING_FAMILIES, floorSource, 0.02, 2.5)

/**
 * Gerealiseerd deel r van de vloertechnieken in de praktijk: zo dat over de melkveesystemen met een
 * emissiearme vloer (zonder luchtwasser) de gemiddelde modelreductie PRACTICE_REDUCTION_RATIO keer
 * die van de Rav-variant is (WLR 1286). Bisectie op r.
 */
export function fitPracticeRealization(): { realization: number; ravReduction: number; practiceReduction: number; n: number } {
  const a = ANIMALS.find((x) => x.id === 'melkkoe')!
  const cfg: StalConfig = applyAnimalToStal(STAL_DEFAULTS_2026, a)
  const s = sub(animalSeries(a))
  const E0 = evalSeries(cfg, s).E
  const sys = ravSystems(a).filter((x) => x.t === 'factor').filter((r) => {
    const ts = classifyRav(r, a)
    return ts.some((d) => d.technique.floor) && !ts.some((d) => d.technique.id === 'wasser')
  })
  const meanRed = (mode: RavMode, r?: number) => sys.reduce((q, x) => q + 100 * (1 - evalSeries(applyRavSystem({ stal: cfg }, a, classifyRav(x, a, mode, r)).stal, s).E / E0), 0) / sys.length
  const rav = meanRed('rav')
  const target = PRACTICE_REDUCTION_RATIO * rav
  let lo = 0, hi = 1
  for (let i = 0; i < 20; i++) {
    const m = (lo + hi) / 2
    if (meanRed('praktijk', m) < target) lo = m
    else hi = m
  }
  const r = (lo + hi) / 2
  return { realization: r, ravReduction: rav, practiceReduction: meanRed('praktijk', r), n: sys.length }
}
