/**
 * M12: mestopslag buiten (mestsilo of mestbassin) tussen de kelder en het uitrijden.
 *
 *  - De kelder wordt elke `transferEveryDays` dagen overgepompt naar de opslag, tot de bodemlaag.
 *  - De opslag wordt geleegd op de giftdagen van de rekenregel (zelfde volumes als zonder opslag).
 *  - In de opslag lopen dezelfde omzettingen als in de kelder (ureumhydrolyse, mineralisatie;
 *    `transformRates` in kelder.ts), bij de mesttemperatuur van de opslag.
 *  - Emissie: tweefilmmodel (`surfaceTransfer`) met de wind op het mestoppervlak en buitenlucht
 *    zonder NH₃ (achtergrond ≈ 0), × (1 − reductie door de afdekking).
 *
 * Aannames en bronnen (docs/literatuur 2026, §5):
 *  - mesttemperatuur volgt de buitenlucht met tijdconstante `tauT_days` (15 d, aanname);
 *  - wind op het mestoppervlak = `windFactor` × wind op 10 m (0,5: luwte van de wand, aanname);
 *  - pH aan het oppervlak = bulk-pH (`surfacePH_offset` 0). Met de keldervershuiving (+0,85) gaf het
 *    model ~10× de gemeten emissie per m² (Kupper et al. 2020, tabel 8: rundvee 0,08, varkens 0,24 g
 *    NH₃/m²/h); zonder: rundvee 0,16 en varkens 0,21–0,24 (niets gefit);
 *  - reductie door afdekking per mestsoort: Kupper et al. (2020), tabel 11 (gemiddelden van metingen);
 *  - natuurlijke korst (alleen open opslag, niet bij varkensmest): zie `CRUST` hieronder.
 */
import type { DailySeries } from '../inputs'
import { interp } from '../numeric'
import { surfaceTransfer } from '../transfer'
import { MW, tan_gN_per_kg_to_mol_per_m3 } from '../units'
import { monthOfDay, NORMAL_WEATHER } from './alfam2'
import { houseFraction, type GrazingSpec } from './grazing'
import { transformRates, type KelderConfig2026 } from './kelder'
import { APPLICATION_RULES, calendarDay, manurePlan, SLURRY_DENSITY, slurryHeight_m, type ManurePlanSpec } from './manure'

export type StorageCover = 'open' | 'stro' | 'folie' | 'tent' | 'deksel'

/** Reductie van de NH₃-emissie t.o.v. open opslag: Kupper et al. (2020), tabel 11 (rundvee / varkens; n) */
export const STORAGE_COVERS: Record<StorageCover, { label: string; cattle: number; pig: number; basis: string }> = {
  open: { label: 'Open (geen afdekking)', cattle: 0, pig: 0, basis: 'referentie' },
  stro: { label: 'Drijflaag van stro', cattle: 0.71, pig: 0.73, basis: 'Kupper et al. 2020, tabel 11 (n = 8 / 8)' },
  folie: { label: 'Drijvende folie', cattle: 0.66, pig: 0.88, basis: 'Kupper et al. 2020, tabel 11 (n = 4 / 6)' },
  tent: { label: 'Tentoverkapping', cattle: 0.77, pig: 0.89, basis: 'Kupper et al. 2020, tabel 11 (n = 2 / 2)' },
  deksel: { label: 'Vaste afdekking (beton, hout)', cattle: 0.73, pig: 0.64, basis: 'Kupper et al. 2020, tabel 11 (n = 6 / 7)' },
}

/**
 * Natuurlijke korst (drijflaag) op open opslag van rundveedrijfmest. Kupper et al. (2020, §4.2.2 en 4.2.4):
 *  - een korst vormt zich bij vezelrijke mest (vooral rundvee, minder varkens) boven ~20 g/L droge stof
 *    (Sommer et al. 2006; Wood et al. 2012);
 *  - hij is een extra weerstand voor de overdracht (Olesen & Sommer 1993) en verlaagt de NH₃-emissie;
 *  - roeren, vullen en leegmaken verstoren het oppervlak; aanvoer onder het oppervlak spaart de korst.
 * Model: korstbedekking c (0–1) groeit na een verstoring naar c_max(ds) met tijdconstante `formation_days`;
 * de emissie × (1 − maxReduction·c). Mixen vóór het uitrijden (elke uitname) breekt de korst (c = 0);
 * aanvoer bovenop het oppervlak ook, aanvoer eronder niet.
 * Aannames (geen waarden gelezen): maxReduction 0,71 = drijflaag van stro bij rundvee (Kupper tabel 11,
 * als analogie); opbouw 14 dagen; c_max lineair van 0 bij 2 % naar 1 bij 4 % droge stof.
 */
export interface CrustSpec {
  on: boolean
  /** Droge stof van de mest [%] */
  dm_pct: number
  /** Tijdconstante opbouw korst [d] */
  formation_days: number
  /** Emissiereductie bij volledige korst [-] */
  maxReduction: number
  /** Aanvoer onder het mestoppervlak (spaart de korst) */
  fillBelowSurface: boolean
}

export const CRUST_DEFAULTS: CrustSpec = { on: true, dm_pct: 8.5, formation_days: 14, maxReduction: 0.71, fillBelowSurface: true }

/** Maximale korstbedekking bij dit drogestofgehalte (0 onder 2 %, 1 vanaf 4 %) */
export const crustMax = (dm_pct: number) => Math.min(Math.max((dm_pct - 2) / 2, 0), 1)

/** Vormt zich een korst in deze opslag? (aan, open opslag, geen varkensmest) */
export const crustActive = (s: Pick<StorageSpec, 'crust' | 'cover' | 'pig'>) => !!s.crust?.on && s.cover === 'open' && !s.pig

export const coverReduction = (c: StorageCover, pig?: boolean) => (pig ? STORAGE_COVERS[c]?.pig : STORAGE_COVERS[c]?.cattle) ?? 0

export interface StorageSpec {
  on: boolean
  /** Overpompen van kelder naar opslag: elke n dagen, tot de bodemlaag */
  transferEveryDays: number
  /** Bodemlaag in de kelder na overpompen [dagen mestproductie] */
  residueDays: number
  /** Mestoppervlak van de opslag [m²]; ontbreekt = zes maanden mest bij 4 m hoogte */
  area_m2?: number
  cover: StorageCover
  /** Tijdconstante mesttemperatuur ↔ buitenlucht [d] */
  tauT_days: number
  /** Wind op het mestoppervlak / wind op 10 m [-] */
  windFactor: number
  /** Vloeistofzijdige overdrachtscoëfficiënt [m/s] */
  kL_m_s: number
  /** pH aan het mestoppervlak minus de bulk-pH */
  surfacePH_offset: number
  /** Varkensmest (afdekreductie per mestsoort; geen natuurlijke korst) */
  pig?: boolean
  /** Natuurlijke korst bij open opslag van rundveedrijfmest */
  crust?: CrustSpec
}

export const STORAGE_DEFAULTS: StorageSpec = {
  on: false,
  transferEveryDays: 30,
  residueDays: 7,
  cover: 'tent',
  tauT_days: 15,
  windFactor: 0.5,
  kL_m_s: 2e-5,
  surfacePH_offset: 0,
  crust: CRUST_DEFAULTS,
}

/** Opslagcapaciteit voor de standaardmaat: maanden mestproductie, bij deze mesthoogte */
const DEFAULT_MONTHS = 6
const DEFAULT_HEIGHT_M = 4

/** Mest per jaar in de kelder [kg] (met weidegang) */
export function annualManure_kg(k: KelderConfig2026, grazing?: GrazingSpec): number {
  let P = 0
  for (let d = 1; d <= 365; d++) P += k.n_animals * k.production_kg_per_animal_day * houseFraction(d, grazing)
  return P
}

/** Standaard mestoppervlak van de opslag [m²]: zes maanden mest bij 4 m mesthoogte */
export const defaultStorageArea_m2 = (k: KelderConfig2026, grazing?: GrazingSpec) =>
  ((DEFAULT_MONTHS / 12) * annualManure_kg(k, grazing)) / SLURRY_DENSITY / DEFAULT_HEIGHT_M

/** Opgeloste opslag voor de keten: spec + beginvulling + uitnamen (modeldagen) */
export interface StoragePlan extends StorageSpec {
  area_m2: number
  /** Beginvulling [kg] en samenstelling [g N/kg] */
  initial: { mass_kg: number; tan: number; urea: number; orgN: number }
  /** Uitnamen voor het uitrijden: vaste massa [kg] of fractie van de inhoud (max. 98 %) */
  withdrawals: { day: number; mass_kg?: number; fraction?: number }[]
}

/**
 * Rekenregel met opslag: de kelder wordt elke n dagen tot de bodemlaag overgepompt (beginvulling
 * kelder = bodemlaag); de opslag bevat de rest van de voorraad en wordt op de giftdagen geleegd met
 * de volumes van de rekenregel.
 */
export function applyStoragePlan(
  k: KelderConfig2026, s: StorageSpec, manure: ManurePlanSpec, startDay: number, nDays: number, grazing?: GrazingSpec,
): { kelder: KelderConfig2026; storage: StoragePlan } {
  const P = annualManure_kg(k, grazing)
  const m = P / 365
  const T = Math.max(Math.round(s.transferEveryDays), 1)
  const R = Math.max(s.residueDays, 0) * m
  const f = (T * m) / Math.max(R + T * m, 1e-9)
  const emptying: { day: number; fraction: number }[] = []
  for (let t = T; t < nDays; t += T) emptying.push({ day: t, fraction: f })
  const kelder: KelderConfig2026 = {
    ...k,
    emptying,
    initial: { ...k.initial, mass_kg: R },
    // mesthoogte: gemiddeld bodemlaag + halve overpompvracht
    heightProfile_m: Array.from({ length: 365 }, () => slurryHeight_m(k, R + (T * m) / 2)),
  }
  const withdrawals: StoragePlan['withdrawals'] = []
  let stockAtStart = R
  if (manure.mode === 'regel') {
    const plan = manurePlan(k, manure, startDay, nDays, grazing)
    stockAtStart = plan.initialMass_kg
    const rule = APPLICATION_RULES[manure.count] ?? APPLICATION_RULES[3]
    const byDay = new Map(rule.map((a) => [a.day, a]))
    for (let t = 1; t < nDays; t++) {
      const a = byDay.get(calendarDay(startDay + t))
      if (a) withdrawals.push({ day: t, mass_kg: a.share * P })
    }
  }
  return {
    kelder,
    storage: {
      ...s,
      area_m2: s.area_m2 ?? defaultStorageArea_m2(k, grazing),
      initial: { mass_kg: Math.max(stockAtStart - R, 0), tan: k.initial.tan, urea: k.initial.urea, orgN: k.initial.orgN },
      withdrawals,
    },
  }
}

export interface StorageResult {
  /** Modeldagen 0..n en toestand aan het begin van elke dag */
  time: number[]
  mass_kg: number[]
  tan: number[]
  T_C: number[]
  /** Korstbedekking aan het begin van de dag (0–1) */
  crust: number[]
  /** Emissie per dag [g NH3/dag] */
  emission_gNH3_per_day: number[]
  /** Uitnamen voor het uitrijden */
  removals: { day: number; mass_kg: number; tan: number; urea: number; orgN: number }[]
  /** N-balans [kg N] */
  balance: { initial_kgN: number; in_kgN: number; emitted_kgN: number; removed_kgN: number; final_kgN: number; closure_rel: number }
}

const SUBSTEPS = 4

/**
 * Opslag doorrekenen over de modeldagen 0..nDays (dagweer uit de reeks: T en wind op 10 m; ontbreekt
 * de wind: KNMI-normaal per maand). `inflow` = overgepompte mest uit de kelder.
 */
export function runStorage(
  s: StoragePlan, k: KelderConfig2026, series: DailySeries, nDays: number,
  inflow: { day: number; mass_kg: number; tan: number; urea: number; orgN: number }[],
): StorageResult {
  const d0 = series.day[0]
  const t = series.day.map((d) => d - d0)
  const airT = (tt: number) => interp(tt, t, series.T_C)
  const pH = (tt: number) => interp(tt, t, series.pH)
  const wind10 = (tt: number) => {
    if (series.wind10_m_s) return interp(tt, t, series.wind10_m_s)
    return NORMAL_WEATHER.wind10_m_s[monthOfDay(calendarDay(d0 + tt))]
  }
  const reduction = coverReduction(s.cover, s.pig)
  const crustOn = crustActive(s)
  const cMax = crustOn ? crustMax(s.crust!.dm_pct) : 0
  const aC = crustOn ? 1 - Math.exp(-(1 / SUBSTEPS) / Math.max(s.crust!.formation_days, 1e-6)) : 0
  // start: ongestoorde opslag met volledige korst
  let crust = cMax
  const A = Math.max(s.area_m2, 0)
  const L = Math.sqrt((4 * A) / Math.PI) // diameter
  const phOffset = s.surfacePH_offset ?? 0

  // toestand: massa [kg], hoeveelheden [g N]
  let M = s.initial.mass_kg
  let TAN = M * s.initial.tan
  let UREA = M * s.initial.urea
  let ORG = M * s.initial.orgN
  // beginwaarde mesttemperatuur: gemiddelde buitenlucht over de eerste τ dagen
  const nT = Math.max(1, Math.min(Math.round(s.tauT_days), series.T_C.length))
  let Ts = series.T_C.slice(0, nT).reduce((q, x) => q + x, 0) / nT
  const N0 = TAN + UREA + ORG
  let inN = 0, emitted = 0, removedN = 0

  const ins = [...inflow].sort((a, b) => a.day - b.day)
  const outs = [...s.withdrawals].filter((w) => w.day > 0 && w.day < nDays).sort((a, b) => a.day - b.day)
  let iIn = 0, iOut = 0
  const res: StorageResult = { time: [], mass_kg: [], tan: [], T_C: [], crust: [], emission_gNH3_per_day: [], removals: [], balance: { initial_kgN: N0 / 1000, in_kgN: 0, emitted_kgN: 0, removed_kgN: 0, final_kgN: 0, closure_rel: 0 } }
  const dt = 1 / SUBSTEPS
  const aT = 1 - Math.exp(-dt / Math.max(s.tauT_days, 1e-6))

  for (let day = 0; day <= nDays; day++) {
    // aanvoer en uitnamen die op deze dag vallen (op of vóór `day`)
    while (iIn < ins.length && ins[iIn].day <= day) {
      const x = ins[iIn++]
      M += x.mass_kg; TAN += x.mass_kg * x.tan; UREA += x.mass_kg * x.urea; ORG += x.mass_kg * x.orgN
      inN += x.mass_kg * (x.tan + x.urea + x.orgN)
      if (!s.crust?.fillBelowSurface) crust = 0
    }
    while (iOut < outs.length && outs[iOut].day <= day) {
      const w = outs[iOut++]
      const take = M > 0 ? Math.min(w.mass_kg ?? (w.fraction ?? 0) * M, 0.98 * M) : 0
      const fr = M > 0 ? take / M : 0
      if (take > 0) {
        res.removals.push({ day: w.day, mass_kg: take, tan: TAN / M, urea: UREA / M, orgN: ORG / M })
        removedN += fr * (TAN + UREA + ORG)
        M -= take; TAN *= 1 - fr; UREA *= 1 - fr; ORG *= 1 - fr
        crust = 0 // mixen vóór het uitrijden breekt de korst
      }
    }
    res.time.push(day); res.mass_kg.push(M); res.tan.push(M > 0 ? TAN / M : 0); res.T_C.push(Ts); res.crust.push(crust)
    if (day === nDays) { res.emission_gNH3_per_day.push(res.emission_gNH3_per_day.at(-1) ?? 0); break }

    let Eday = 0
    for (let j = 0; j < SUBSTEPS; j++) {
      const tt = day + j * dt
      Ts += (airT(tt) - Ts) * aT
      crust += (cMax - crust) * aC
      if (M <= 1 || A <= 0) continue
      const p = pH(tt)
      const r = transformRates(k.kinetics, UREA / M, ORG / M, p, Ts) // g N/kg/dag
      const hyd = Math.min(r.hydrolysis * M * dt, UREA)
      const min = Math.min(r.mineralisation * M * dt, ORG)
      UREA -= hyd; ORG -= min
      // emissie lineair in TAN: impliciet (stabiel ook bij een bijna lege opslag)
      const tr = surfaceTransfer({ tan_mol_per_m3: 1, pH: p + phOffset, T_C: Ts, airVelocity_m_s: Math.max(s.windFactor * wind10(tt), 0.1), length_m: Math.max(L, 1), kL_m_s: s.kL_m_s })
      // flux [g N/dag] = A·K·cEq(1 mol/m³)·[TAN in mol/m³]·M_N·86 400, met [TAN] = (TAN/M) g N/kg omgerekend;
      // als fractie van de TAN-hoeveelheid per dag:
      const rate_per_day = ((1 - reduction) * (1 - (crustOn ? s.crust!.maxReduction * crust : 0)) * A * tr.K_m_s * tr.cEq_mol_per_m3 * tan_gN_per_kg_to_mol_per_m3(1) * MW.N * 86_400) / M
      const tanNew = (TAN + hyd + min) / (1 + rate_per_day * dt)
      const e = TAN + hyd + min - tanNew
      TAN = tanNew
      emitted += e
      Eday += e
    }
    res.emission_gNH3_per_day.push((Eday * MW.NH3) / MW.N)
  }
  const final = TAN + UREA + ORG
  const closure = (N0 + inN - emitted - removedN - final) / Math.max(N0 + inN, 1e-9)
  res.balance = { initial_kgN: N0 / 1000, in_kgN: inN / 1000, emitted_kgN: emitted / 1000, removed_kgN: removedN / 1000, final_kgN: final / 1000, closure_rel: closure }
  return res
}
