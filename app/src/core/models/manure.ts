/**
 * Rekenregel mestafgiftes (uitrijden drijfmest uit de kelder).
 *
 * Praktijk melkvee op grasland (maaipercelen), Meststoffenwet/Besluit gebruik meststoffen:
 *  - uitrijden van drijfmest mag van 16 februari tot en met 31 augustus;
 *  - 2–4 giften per jaar, 3 het meest gebruikelijk;
 *  - 1e gift februari/maart 20–25 m³/ha, 2e gift mei ~15 m³/ha, 3e gift juni/juli ~10 m³/ha;
 *  - in augustus weinig: de mest wordt bewaard voor het voorjaar;
 *  - totaal begrensd door 170 kg N/ha (≈ 42–45 m³/ha rundveedrijfmest).
 * De verhouding tussen de giften volgt uit die doses (20–25 : 15 : 10).
 *
 * De regel werkt met jaarvolumes: alle mest die in een jaar in de kelder komt, wordt in dat jaar
 * uitgereden (evenwicht). Na de laatste gift blijft een bodemlaag achter (niet leeg te pompen).
 * Daaruit volgt per gift de fractie van de kelderinhoud die eruit gaat, en de inhoud op de startdag
 * van de berekening (bijv. 1 september: bodemlaag + de mest sinds de laatste gift).
 */
import type { KelderConfig2026 } from './kelder'
import { houseFraction, type GrazingSpec } from './grazing'

export type ApplicationCount = 2 | 3 | 4

/** Gift: kalenderdag (dag van het jaar) en aandeel van de jaarproductie */
export interface Application { day: number; share: number; label: string }

/** Standaardschema's: dagen binnen 16 feb (dag 47) – 31 aug (dag 243) */
export const APPLICATION_RULES: Record<ApplicationCount, Application[]> = {
  2: [
    { day: 55, share: 0.6, label: 'eind februari' },
    { day: 135, share: 0.4, label: 'half mei' },
  ],
  3: [
    { day: 55, share: 0.47, label: 'eind februari' },
    { day: 135, share: 0.32, label: 'half mei' },
    { day: 190, share: 0.21, label: 'begin juli' },
  ],
  4: [
    { day: 55, share: 0.42, label: 'eind februari' },
    { day: 135, share: 0.28, label: 'half mei' },
    { day: 190, share: 0.19, label: 'begin juli' },
    { day: 228, share: 0.11, label: 'half augustus' },
  ],
}

export const FIRST_SPREAD_DAY = 47 // 16 februari
export const LAST_SPREAD_DAY = 243 // 31 augustus

export interface ManurePlanSpec {
  /** 'regel' = rekenregel; 'handmatig' = leegpompmomenten in modeldagen */
  mode: 'regel' | 'handmatig'
  count: ApplicationCount
  /** Bodemlaag na de laatste gift, in dagen mestproductie */
  residueDays: number
}

export const MANURE_PLAN_DEFAULTS: ManurePlanSpec = { mode: 'regel', count: 3, residueDays: 14 }

/** Kalenderdag 1..365 van een (doorlopende) dag */
export const calendarDay = (d: number) => ((((Math.round(d) - 1) % 365) + 365) % 365) + 1

export interface ManurePlan {
  /** Kelderinhoud aan het begin van de startdag [kg] */
  initialMass_kg: number
  /** Leegpompen in modeldagen (0 = startdag), fractie van de inhoud */
  emptying: { day: number; fraction: number }[]
  /** Per gift: kalenderdag, volume [m³] en fractie van de inhoud */
  applications: { day: number; label: string; volume_m3: number; fraction: number; massBefore_kg: number }[]
  /** Mest per jaar in de kelder [m³] */
  annualVolume_m3: number
  /** Kelderinhoud aan het begin van kalenderdag 1..365 [kg] (index dag − 1), periodiek */
  massByDay_kg: number[]
}

/** Dichtheid drijfmest [kg/m³] (rundvee ≈ 1000–1050) */
export const SLURRY_DENSITY = 1000

/**
 * Rooster van mestafgiftes voor een berekening die op `startDay` begint en `nDays` duurt.
 * `startDay` mag groter zijn dan 365 (volgend jaar); de regel herhaalt zich elk jaar.
 */
export function manurePlan(k: KelderConfig2026, spec: ManurePlanSpec, startDay: number, nDays: number, grazing?: GrazingSpec): ManurePlan {
  const rule = APPLICATION_RULES[spec.count] ?? APPLICATION_RULES[3]
  const prod = (cal: number) => k.n_animals * k.production_kg_per_animal_day * houseFraction(cal, grazing)
  let P = 0
  for (let d = 1; d <= 365; d++) P += prod(d)
  const meanDaily = P / 365
  const R = Math.max(spec.residueDays, 0) * meanDaily
  // één jaar doorlopen vanaf de laatste gift (inhoud direct daarna = bodemlaag)
  const last = rule[rule.length - 1]
  const startCal = calendarDay(startDay)
  const byDay = new Map(rule.map((a) => [a.day, a]))
  const massAtStart = new Map<number, number>()
  const before = new Map<number, number>()
  let M = R
  for (let i = 0; i < 365; i++) {
    const cal = calendarDay(last.day + i)
    const a = byDay.get(cal)
    if (a && i > 0) {
      before.set(cal, M)
      M -= a.share * P
    }
    massAtStart.set(cal, M)
    M += prod(cal)
  }
  before.set(last.day, M) // na een jaar: inhoud vóór de laatste gift (= R + aandeel · P)
  const fractionOf = (a: Application) => Math.min(Math.max((a.share * P) / Math.max(before.get(a.day)!, 1e-9), 0), 0.98)
  const emptying: ManurePlan['emptying'] = []
  for (let t = 1; t < nDays; t++) {
    const a = byDay.get(calendarDay(startDay + t))
    if (a) emptying.push({ day: t, fraction: fractionOf(a) })
  }
  return {
    initialMass_kg: massAtStart.get(startCal)!,
    emptying,
    applications: rule.map((a) => ({ day: a.day, label: a.label, volume_m3: (a.share * P) / SLURRY_DENSITY, fraction: fractionOf(a), massBefore_kg: before.get(a.day)! })),
    annualVolume_m3: P / SLURRY_DENSITY,
    massByDay_kg: Array.from({ length: 365 }, (_, i) => massAtStart.get(i + 1)!),
  }
}

/** Mesthoogte in de kelder [m] bij een inhoud in kg */
export function slurryHeight_m(k: KelderConfig2026, mass_kg: number): number {
  const A = (k.pitFloorArea_m2_per_animal ?? k.pitArea_m2_per_animal) * k.n_animals
  return A > 0 ? mass_kg / SLURRY_DENSITY / A : NaN
}

/** Rekenregel toepassen op de kelder: beginvulling en leegpompmomenten */
export function applyManurePlan(k: KelderConfig2026, spec: ManurePlanSpec, startDay: number, nDays: number, grazing?: GrazingSpec): KelderConfig2026 {
  if (spec.mode !== 'regel') return k
  const p = manurePlan(k, spec, startDay, nDays, grazing)
  return { ...k, emptying: p.emptying, initial: { ...k.initial, mass_kg: p.initialMass_kg }, heightProfile_m: p.massByDay_kg.map((m) => slurryHeight_m(k, m)) }
}
