/**
 * NEMA-emissiefactoren voor melkvee (K3), uit Van Bruggen et al. (2024), WOt technical report 264,
 * Emissies naar lucht uit de landbouw berekend met NEMA voor 1990–2022 (docs/literatuur). Waarden voor 2022.
 *
 *  - Stal, kg NH₃/dierplaats/jaar (tabel B10.2): A 1.100 en emissiearm gelijk (NEMA gaat ervan uit dat
 *    emissiearme melkveestallen in de praktijk niet beter presteren): permanent opstallen 13,00,
 *    overdag weiden 11,90, dag en nacht weiden 10,33 (beperkt weiden ≈ 7 h/etmaal, onbeperkt ≈ 17 h).
 *  - Stal, % van de TAN-excretie (tabel B11.1, drijfmest gemiddeld): 14,6 %.
 *  - Opslag buiten, % van de opgeslagen N (tabel B14.3): runderdrijfmest afgedekt 1,00 % (2005–2022),
 *    niet afgedekt 4,80 % (1990–2004, de laatste NEMA-waarde voor open opslag).
 *  - Mesttoediening, % van de TAN (tabel B18.3, 2019–2022): grasland drijfmest in sleufjes, deels in sleufjes
 *    en in strookjes op de grond alle 17,0 %; bovengronds 68,0 %; onbeteeld bouwland mestinjectie 2,0 %.
 *  - Beweiding, % van de TAN-excretie in de wei (tabel 2.7): 4,0 % (2021–2022; NEMA noemt dit een ondergrens).
 */
import { MW } from '../units'
import type { AppMethod } from './alfam2'
import type { StorageCover } from './opslag'

export const NEMA = {
  stal_kgNH3_dp: { permanent: 13.0, overdag: 11.9, dagNacht: 10.33 },
  stal_pctTAN: 14.6,
  opslag_pctN: { afgedekt: 1.0, open: 4.8 },
  toediening_pctTAN: { bc: 68.0, th: 17.0, ts: 17.0, os: 17.0, cs: 2.0 } as Record<AppMethod, number>,
  wei_pctTAN: 4.0,
  bron: 'Van Bruggen et al. (2024), WOt 264 (NEMA 1990–2022), waarden 2022',
}

/** NEMA-stalfactor bij het weidesysteem: geen weidegang, overdag (beperkt, < 12 h) of dag en nacht */
export function nemaStalFactor(grazingOn: boolean, hoursPerDay: number): { kg: number; label: string } {
  if (!grazingOn || hoursPerDay <= 0) return { kg: NEMA.stal_kgNH3_dp.permanent, label: 'permanent opstallen' }
  if (hoursPerDay < 12) return { kg: NEMA.stal_kgNH3_dp.overdag, label: 'overdag weiden' }
  return { kg: NEMA.stal_kgNH3_dp.dagNacht, label: 'dag en nacht weiden' }
}

export interface FarmFlows {
  n: number
  /** Rav-factor van het gekozen systeem [kg NH₃/dp/jaar] (ontbreekt: geen Rav) */
  rav_kg?: number
  grazing: { on: boolean; hoursPerDay: number }
  /** Model, heel jaar */
  stal_kgNH3: number
  stalTAN_kgN: number
  storage: { on: boolean; cover: StorageCover; inN_kgN: number; emission_kgN: number }
  field: { on: boolean; method: AppMethod; tan_kgN: number; emission_kgN: number }
  pasture: { tan_kgN: number; emission_kgN: number }
}

export interface ComparisonRow {
  post: string
  model_kgNH3: number
  /** Modeluitkomst als factor in dezelfde eenheid als NEMA */
  modelFactor: number
  nemaFactor: number
  unit: string
  /** NEMA-factor toegepast op de N-stromen van het model [kg NH₃]; NaN = niet van toepassing */
  nema_kgNH3: number
  /** Toelichting bij de NEMA-factor */
  nemaNote: string
  /** Rav (alleen de stal) [kg NH₃]; NaN = Rav geeft hier geen factor */
  rav_kgNH3: number
}

const toNH3 = (kgN: number) => (kgN * MW.NH3) / MW.N
const pct = (a: number, b: number) => (b > 0 ? (100 * a) / b : NaN)

/**
 * Vergelijking van de jaaremissie van het bedrijf per post met NEMA (factor × N-stroom van het model) en de Rav
 * (alleen stal). Zo blijft alleen het verschil in de factor over: dezelfde excretie, opslag en giften.
 */
export function compareWithNema(f: FarmFlows): ComparisonRow[] {
  const st = nemaStalFactor(f.grazing.on, f.grazing.hoursPerDay)
  const rows: ComparisonRow[] = [
    {
      post: 'Stal', model_kgNH3: f.stal_kgNH3, modelFactor: f.stal_kgNH3 / f.n, nemaFactor: st.kg, unit: 'kg NH₃/dierplaats/jaar',
      nema_kgNH3: st.kg * f.n, nemaNote: `tabel B10.2, ${st.label}; als deel van de TAN ${NEMA.stal_pctTAN} % (model ${pct((f.stal_kgNH3 * MW.N) / MW.NH3, f.stalTAN_kgN).toFixed(1)} %)`,
      rav_kgNH3: f.rav_kg !== undefined ? f.rav_kg * f.n : NaN,
    },
  ]
  if (f.storage.on) {
    const open = f.storage.cover === 'open'
    const ef = open ? NEMA.opslag_pctN.open : NEMA.opslag_pctN.afgedekt
    rows.push({
      post: 'Opslag buiten', model_kgNH3: toNH3(f.storage.emission_kgN), modelFactor: pct(f.storage.emission_kgN, f.storage.inN_kgN), nemaFactor: ef,
      unit: '% van de opgeslagen N', nema_kgNH3: toNH3((ef / 100) * f.storage.inN_kgN),
      nemaNote: open ? 'tabel B14.3, niet afgedekt (1990–2004)' : 'tabel B14.3, afgedekt', rav_kgNH3: NaN,
    })
  }
  if (f.field.on) {
    const ef = NEMA.toediening_pctTAN[f.field.method]
    rows.push({
      post: 'Uitrijden', model_kgNH3: toNH3(f.field.emission_kgN), modelFactor: pct(f.field.emission_kgN, f.field.tan_kgN), nemaFactor: ef,
      unit: '% van de uitgereden TAN', nema_kgNH3: toNH3((ef / 100) * f.field.tan_kgN),
      nemaNote: f.field.method === 'cs' ? 'tabel B18.3, bouwland mestinjectie' : f.field.method === 'bc' ? 'tabel B18.3, grasland bovengronds' : 'tabel B18.3, grasland emissiearm (2019–2022)',
      rav_kgNH3: NaN,
    })
  }
  if (f.pasture.tan_kgN > 0) {
    rows.push({
      post: 'Wei', model_kgNH3: toNH3(f.pasture.emission_kgN), modelFactor: pct(f.pasture.emission_kgN, f.pasture.tan_kgN), nemaFactor: NEMA.wei_pctTAN,
      unit: '% van de TAN in de wei', nema_kgNH3: toNH3((NEMA.wei_pctTAN / 100) * f.pasture.tan_kgN), nemaNote: 'tabel 2.7 (ondergrens)', rav_kgNH3: NaN,
    })
  }
  return rows
}
