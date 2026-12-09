/**
 * Keten 2026: excretie → vloer + kelder → stallucht → verspreiding; mest: kelder → (opslag buiten) → uitrijden.
 *
 * Koppelingen:
 *  - De TAN in de kelder (keldermodel) bepaalt de kelderemissie in het stalmodel.
 *  - De NH3-concentratie in de stallucht (stalmodel) is de tegendruk voor de kelderemissie.
 *  - N dat op de vloer vervluchtigt, bereikt de kelder niet (eerst van ureum, dan van TAN af).
 *  - De gemiddelde stalemissie is de bronsterkte van de pluim.
 *
 * Kelder en stal hangen wederzijds van elkaar af; dat lossen we op met vaste-puntiteratie
 * (meestal convergeert het in 2–4 iteraties, omdat de stallucht ≪ evenwicht boven de mest).
 */
import type { DailySeries } from '../inputs'
import { interp } from '../numeric'
import { MW, gNH3_to_gN } from '../units'
import { KELDER_DEFAULTS_2026, runKelder2026, type KelderConfig2026, type KelderResult2026 } from './kelder'
import { PLUME_DEFAULTS_2026, Plume2026, plumeWindFromSeries, type PlumeConfig2026, type PlumeWind } from './plume'
import { floorFraction, houseFraction, PASTURE_EF_TAN, type GrazingSpec } from './grazing'
import { applicationEmission, monthOfDay, NORMAL_WEATHER, type FieldSpec } from './alfam2'
import { runStorage, type StoragePlan, type StorageResult } from './opslag'
import { STAL_DEFAULTS_2026, seriesConditions, stalDailySeries, type StalConfig, type StalSteadyState } from './stal'

export interface ChainConfig {
  kelder: KelderConfig2026
  /** Stal: ventilatie, achtergrond en vloer. Kelderoppervlak/uitwisseling komen uit `kelder`. */
  stal: StalConfig
  plume: Omit<PlumeConfig2026, 'Q_g_s'>
  /** Weiden (optioneel) */
  grazing?: GrazingSpec
  /** Emissie bij het uitrijden van de mest uit de kelder (ALFAM2); ontbreekt = niet berekend */
  field?: FieldSpec & { pig?: boolean }
  /** Mestopslag buiten tussen kelder en uitrijden (M12); ontbreekt of uit = uitrijden direct uit de kelder */
  storage?: StoragePlan
  maxIterations?: number
  tolerance?: number
}

export const CHAIN_DEFAULTS: ChainConfig = {
  kelder: KELDER_DEFAULTS_2026,
  stal: STAL_DEFAULTS_2026,
  plume: (({ Q_g_s: _q, ...rest }) => rest)(PLUME_DEFAULTS_2026),
}

export interface ChainResult {
  success: boolean
  message: string
  iterations: number
  converged: boolean
  /** Relatieve verandering van de totale stalemissie in de laatste iteratie (residu van het vaste punt) */
  lastRelChange: number
  days: number[]
  kelder: KelderResult2026
  stal: (StalSteadyState & { day: number })[]
  /** Dagemissies [kg NH3/dag] */
  E_floor_kg: number[]
  E_pit_kg: number[]
  E_total_kg: number[]
  /** Emissie uit de opslag buiten per dag [kg NH3/dag] (0 zonder opslag; niet in de pluim van de stal) */
  E_storage_kg: number[]
  /** Gemiddelde bronsterkte [g NH3/s] en emissie per dier [kg NH3/jaar] */
  Q_mean_g_s: number
  E_kgNH3_per_animal_year: number
  plume: Plume2026
  /** Wind voor de pluim uit de KNMI-reeks (ontbreekt: invoerwaarde u_m_s) */
  plumeWind: PlumeWind | null
  /** N-stromen over de periode [kg N] */
  nFlows: {
    initialPit: number
    /** Uitgescheiden in de stal en in de wei [kg N] */
    excreted: number
    excretedPasture: number
    /** NH₃-emissie in de wei [kg N]: fractie van de TAN (ureum + TAN) die in de wei wordt uitgescheiden */
    pastureEmission: number
    floorEmission: number
    pitEmission: number
    removed: number
    finalPit: number
    closure_rel: number
    /** Afgevangen door de luchtwasser [kg N] (deel van floorEmission + pitEmission) */
    scrubbed: number
    /** Emissie bij het uitrijden (ALFAM2) [kg N], deel van wat naar het land gaat */
    fieldEmission: number
    /** Opslag buiten [kg N]: begininhoud, emissie, inhoud aan het eind en naar het land (0 zonder opslag) */
    storageInitial: number
    storageEmission: number
    storageFinal: number
    /** Naar het land (uitgereden) [kg N]: uit de opslag, of zonder opslag = `removed` */
    toField: number
  }
  /** Per gift binnen de periode: emissie op het land (ALFAM2) */
  field: FieldApplication[]
  /** Opslag buiten (alleen als die aan staat) */
  storage?: StorageResult
  /** Gemiddelde korstbedekking van de opslag (0–1; NaN zonder opslag) */
  storageCrustMean: number
  /** Dagcondities in stal en kelder: luchttemperatuur, keldermesttemperatuur [°C], ventilatie [m³/h per dier] */
  climate: { T_air_C: number[]; T_pit_C: number[]; Q_m3_h: number[]; T_out_C: number[] }
}

export interface FieldApplication {
  /** Modeldag, doorlopende dag (> 365 = volgend jaar) */
  t: number
  day: number
  volume_m3: number
  tan_kgN: number
  emission_kgN: number
  fraction: number
  /** Gemiddeld weer over de dagen na het uitrijden en de herkomst */
  T_C: number
  wind10_m_s: number
  rain_mm: number
  weatherSource: 'KNMI' | 'normaal'
}

/** Emissie bij het uitrijden per uitname (kelder of opslag; ALFAM2, dagweer uit de reeks of de KNMI-normaal) */
export function fieldEmissions(c: ChainConfig, series: DailySeries, removals: KelderResult2026['removals']): FieldApplication[] {
  const f = c.field
  if (!f?.on) return []
  const d0 = series.day[0]
  return removals.map((r) => {
    const n = Math.max(f.days, 1)
    const fromSeries = !!series.wind10_m_s && !!series.rain_mm
    const w = Array.from({ length: n }, (_, j) => {
      const i = Math.round(r.day) + j
      if (fromSeries && i < series.day.length) return { T_C: series.T_C[i], wind10_m_s: series.wind10_m_s![i], rain_mm: series.rain_mm![i], src: 'KNMI' as const }
      const m = monthOfDay(((((d0 + i - 1) % 365) + 365) % 365) + 1)
      return { T_C: NORMAL_WEATHER.T_C[m], wind10_m_s: NORMAL_WEATHER.wind10_m_s[m], rain_mm: NORMAL_WEATHER.rain_mm_day[m], src: 'normaal' as const }
    })
    const tan_kgN = (r.mass_kg * (r.tan + r.urea)) / 1000
    const pH = interp(r.day, series.day.map((d) => d - d0), series.pH)
    const e = applicationEmission(tan_kgN, f, pH, w, f.pig)
    const mean = (a: number[]) => a.reduce((q, x) => q + x, 0) / a.length
    return {
      t: r.day, day: d0 + r.day, volume_m3: r.mass_kg / 1000, tan_kgN, emission_kgN: e.emission_kgN, fraction: e.fraction,
      T_C: mean(w.map((x) => x.T_C)), wind10_m_s: mean(w.map((x) => x.wind10_m_s)), rain_mm: mean(w.map((x) => x.rain_mm)),
      weatherSource: w.every((x) => x.src === 'KNMI') ? 'KNMI' : 'normaal',
    }
  })
}

function stalConfigFor(c: ChainConfig): StalConfig {
  const k = c.kelder
  return {
    ...c.stal,
    // mesthoogte uit de rekenregel → τ van de keldermesttemperatuur
    ...(c.stal.climate && k.heightProfile_m && (c.stal.pitHeightTau ?? true) ? { climate: { ...c.stal.climate, pitHeight_m: k.heightProfile_m } } : {}),
    n_animals: k.n_animals,
    slatExchange_m3_per_h_per_m2: k.slatExchange_m3_per_h_per_m2,
    pitSurfacePH_offset: k.surfacePH_offset ?? 0,
    // urineplassen: ureum-N in de urine volgt uit de excretie (ureum zit vrijwel volledig in de urine)
    puddle: c.stal.puddle && {
      ...c.stal.puddle,
      ureaN_gN_per_L: (k.production_kg_per_animal_day * k.urea_in) / c.stal.puddle.urineVolume_L_per_animal_day,
    },
    pit: {
      ...c.stal.pit,
      area_m2_per_animal: k.pitArea_m2_per_animal,
      airVelocity_m_s: k.headspaceAirVelocity_m_s,
      length_m: k.length_m,
      kL_m_s: k.kL_m_s,
    },
  }
}

export function runChain(c: ChainConfig, series: DailySeries): ChainResult {
  const maxIt = c.maxIterations ?? 8
  const tol = c.tolerance ?? 1e-4
  const d0 = series.day[0]
  const t = series.day.map((d) => d - d0) // modeltijd
  const nDays = Math.max(series.day.length, 2)
  const stalCfg = stalConfigFor(c)
  // dagcondities (incl. stalklimaat: buiten → stal, ventilatie, keldermest); kelder-TAN volgt hieronder
  const cond = series.day.map((_, i) => seriesConditions(stalCfg, series, i, c.grazing))
  const env = { day: t, pH: series.pH, T_C: cond.map((d) => d.pitBulkT_C ?? d.pitT_C!), T_surface_C: cond.map((d) => d.pitT_C!) }
  // op de vloer kan niet meer N vervluchtigen dan er als ureum + TAN wordt uitgescheiden
  const maxFloorLoss_gN = c.kelder.n_animals * c.kelder.production_kg_per_animal_day * (c.kelder.tan_in + c.kelder.urea_in)
  const hfDay = series.day.map((d) => houseFraction(d, c.grazing))
  const ffDay = series.day.map((d) => floorFraction(d, c.grazing))
  const hfT = (tt: number) => interp(tt, t, hfDay)
  const xfDay = cond.map((d) => d.slatExchangeFactor ?? 1)
  const xfT = (tt: number) => interp(tt, t, xfDay)
  const floorLossOf = (s: StalSteadyState, i: number) => Math.min(gNH3_to_gN(s.E_floor_gNH3_per_day), maxFloorLoss_gN * hfDay[i])

  let barnAir = t.map(() => c.kelder.barnAir_ug_per_m3)
  let floorLoss = t.map(() => 0)
  let kelder: KelderResult2026 | null = null
  let stal: (StalSteadyState & { day: number })[] = []
  let prevTotal = NaN
  let converged = false
  let lastRel = NaN
  let it = 0

  for (it = 1; it <= maxIt; it++) {
    const bA = barnAir
    const fL = floorLoss
    kelder = runKelder2026(c.kelder, env, nDays, {
      barnAir_ug_per_m3: (tt) => interp(tt, t, bA),
      floorLoss_gN_per_day: (tt) => interp(tt, t, fL),
      houseFraction: hfT,
      slatExchangeFactor: xfT,
    })
    if (!kelder.success) break
    const k = kelder
    stal = stalDailySeries(stalCfg, cond.map((d, i) => ({ ...d, pitTAN_gN_per_kg: interp(t[i], k.time, k.tan), houseFraction: ffDay[i] })))
    barnAir = stal.map((s) => s.C_barn_mg_per_m3 * 1000)
    floorLoss = stal.map((s, i) => floorLossOf(s, i))
    const total = stal.reduce((s, x) => s + x.E_total_gNH3_per_day, 0)
    if (Number.isFinite(prevTotal)) lastRel = Math.abs(total - prevTotal) / Math.max(Math.abs(total), 1e-12)
    if (Number.isFinite(prevTotal) && lastRel < tol) {
      converged = true
      break
    }
    prevTotal = total
  }

  if (!kelder || !kelder.success) {
    return { success: false, message: kelder?.message ?? 'Kelder niet berekend' } as ChainResult
  }
  const k = kelder
  // luchtwasser: vangt een vaste fractie van de NH3 in de uitgaande lucht af
  const pass = 1 - Math.min(Math.max(stalCfg.scrubberEfficiency ?? 0, 0), 1)
  const E_floor_kg = stal.map((s, i) => (pass * floorLossOf(s, i) * MW.NH3) / MW.N / 1000)
  // kelderemissie uit het keldermodel (consistent met de N-balans), op de dagen van de reeks
  const pitPass = 1 - Math.min(Math.max(stalCfg.pitScrubberEfficiency ?? 0, 0), 1)
  const E_pit_kg = t.map((tt) => (pass * pitPass * interp(tt, k.time, k.emission_gNH3_per_day)) / 1000)
  const E_total_kg = E_floor_kg.map((f, i) => f + E_pit_kg[i])
  // totalen uit de N-balans van het keldermodel (geïntegreerd over modeltijd 0..nDays), na de luchtwasser
  const totalPeriod_kg = (pass * (k.balance.floorLost_kgN + pitPass * k.balance.emitted_kgN) * MW.NH3) / MW.N
  const periodDays = nDays
  const Q_mean_g_s = (totalPeriod_kg * 1000) / (periodDays * 86_400)
  const n = c.kelder.n_animals

  const init = c.kelder.initial
  const initialPit = (init.mass_kg * (init.tan + init.urea + init.orgN)) / 1000
  const b = k.balance
  const storage = c.storage?.on ? runStorage(c.storage, c.kelder, series, nDays, k.removals) : undefined
  const field = fieldEmissions(c, series, storage ? storage.removals : k.removals)
  const plumeWind = series.wind10_m_s ? plumeWindFromSeries(series.wind10_m_s, c.plume.H_m) : null
  const excreted = b.in_kgN - initialPit
  const excretedAll = (n * c.kelder.production_kg_per_animal_day * (c.kelder.tan_in + c.kelder.urea_in + c.kelder.orgN_in) * nDays) / 1000
  const closure = (initialPit + excreted - b.floorLost_kgN - b.emitted_kgN - b.removed_kgN - b.inPit_kgN) / (initialPit + excreted)

  // N in de wei: verschil van twee integralen; afrondingsruis (< 1e-9 relatief) telt niet
  const pastureN = excretedAll - excreted > 1e-9 * Math.max(excretedAll, 1e-12) ? excretedAll - excreted : 0
  return {
    success: true,
    message: converged ? `Geconvergeerd na ${it} iteraties` : `Niet volledig geconvergeerd na ${maxIt} iteraties (laatste relatieve verandering ${lastRel.toExponential(1)}, tolerantie ${tol.toExponential(0)})`,
    iterations: Math.min(it, maxIt),
    converged,
    lastRelChange: lastRel,
    days: series.day,
    kelder: k,
    stal,
    E_floor_kg,
    E_pit_kg,
    E_total_kg,
    E_storage_kg: t.map((_, i) => (storage ? storage.emission_gNH3_per_day[i] / 1000 : 0)),
    Q_mean_g_s,
    E_kgNH3_per_animal_year: (totalPeriod_kg / n) * (365 / periodDays),
    plume: new Plume2026({ ...c.plume, Q_g_s: Q_mean_g_s, ...(plumeWind ? { u_m_s: plumeWind.u_m_s } : {}) }),
    plumeWind,
    climate: {
      T_air_C: cond.map((d) => d.airT_C ?? stalCfg.airT_C),
      T_pit_C: cond.map((d) => d.pitBulkT_C ?? d.pitT_C ?? NaN),
      Q_m3_h: cond.map((d) => d.ventilation_m3_per_h_per_animal ?? stalCfg.ventilation_m3_per_h_per_animal),
      T_out_C: series.T_C,
    },
    nFlows: {
      initialPit,
      excreted,
      excretedPasture: pastureN,
      pastureEmission: pastureN * ((c.kelder.tan_in + c.kelder.urea_in) / Math.max(c.kelder.tan_in + c.kelder.urea_in + c.kelder.orgN_in, 1e-9)) * (c.grazing?.pastureEF_TAN ?? PASTURE_EF_TAN),
      floorEmission: b.floorLost_kgN,
      pitEmission: b.emitted_kgN,
      removed: b.removed_kgN,
      finalPit: b.inPit_kgN,
      closure_rel: closure,
      scrubbed: (1 - pass) * (b.floorLost_kgN + b.emitted_kgN),
      fieldEmission: field.reduce((q, x) => q + x.emission_kgN, 0),
      storageInitial: storage?.balance.initial_kgN ?? 0,
      storageEmission: storage?.balance.emitted_kgN ?? 0,
      storageFinal: storage?.balance.final_kgN ?? 0,
      toField: storage ? storage.balance.removed_kgN : b.removed_kgN,
    },
    field,
    ...(storage ? { storage } : {}),
    storageCrustMean: storage ? storage.crust.reduce((q, x) => q + x, 0) / Math.max(storage.crust.length, 1) : NaN,
  }
}

/** Kleine hulp voor de UI: g NH3 ↔ kg N */
export const kgNH3_to_kgN = (kg: number) => (kg * MW.N) / MW.NH3
