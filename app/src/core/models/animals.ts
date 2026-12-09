/**
 * Diersoorten en staltypen.
 *
 * Elk profiel zet de mechanistische modellen (kelder, vloer/urineplassen, stallucht, pluim) op voor
 * een diercategorie. Bronnen:
 *  - N-excretie per dierplaats: WUM 2023 / CBS (src/data/excretie2025.json, uit BRP v6).
 *  - Rav-emissiefactoren per stalsysteem: Regeling ammoniak en veehouderij, Bijlage 1, versie
 *    1 april 2023 (src/data/rav2023.json, uit BRP v6). "Overige huisvestingssystemen" (x.100) is
 *    de traditionele referentie.
 *  - Stal- en mestparameters (mestproductie, oppervlakken, ventilatie, temperatuur, pH): indicatieve
 *    praktijkwaarden; niet gekalibreerd. Voor pluimvee, kleinvee en paarden is er geen urineplas-
 *    model: de vloer/het strooisel is een nat oppervlak met vaste TAN, en er is geen mestkelder.
 */
import excretie from '../../data/excretie2025.json'
import rav from '../../data/rav2023.json'
import type { ChainConfig } from './chain'
import { KELDER_DEFAULTS_2026, PIG_UREASE, type KelderConfig2026 } from './kelder'
import type { StalConfig } from './stal'
import { PUDDLE_DEFAULTS, type PuddleConfig } from './vloer'
import { CALIBRATED } from './calibrated'
import { seasonalSeries, type DailySeries, type SeasonalSpec } from '../inputs'
import { CLIMATE_OFF, type ClimateSpec } from './climate'

export interface RavCode {
  k: string
  /** Officiële code, bijv. 'A 1.100' */
  c: string
  h: string
  /** Diercategorie */
  dc: string
  g: string
  /** Omschrijving van het stalsysteem */
  o: string
  /** Emissiefactor [kg NH3/dierplaats/jaar] */
  nh3: number
  t: string | null
  n: string
}

export const RAV_SOURCE = { bron: rav.bron, url: rav.url, opmerking: rav.opmerking }
export const RAV_CODES = rav.codes as RavCode[]

export type AnimalGroup = 'Rundvee' | 'Varkens' | 'Pluimvee' | 'Kleinvee' | 'Paarden'

export interface AnimalProfile {
  id: string
  label: string
  group: AnimalGroup
  /** Rav-diercategorie (prefix van de officiële code), bijv. 'A 1' of 'D 1.3' */
  rav: string
  /** Code van het traditionele stalsysteem (referentie) */
  ravTraditional: string
  /** Sleutel in de excretietabel, bijv. 'A1' */
  excretionKey: string
  /** Typisch aantal dierplaatsen */
  n: number
  /** Mestproductie [kg/dierplaats/dag] (mest + urine, zonder spoelwater) */
  manure_kg_day: number
  /** Verdeling uitgescheiden N: ureum (pluimvee: urinezuur) en TAN in verse mest; de rest is organisch */
  ureaFrac: number
  tanFrac: number
  /** Stal */
  housing: string
  floorModel: 'urineplas' | 'vast'
  puddle?: Partial<PuddleConfig>
  /** Bij 'vast': emitterend oppervlak [m²/dier] en TAN [g N/kg] in de laag (mest/strooisel) */
  floorArea_m2: number
  floorTAN_gN_kg: number
  floorPH: number
  airVelocity_m_s: number
  floorLength_m: number
  /** Kelder: oppervlak [m²/dier], pH en TAN (startwaarde); 0 = geen mestkelder (vaste mest/strooisel) */
  pitArea_m2: number
  pitPH: number
  pitTAN_gN_kg: number
  /** Jaargemiddelde ventilatie [m³/h/dier] en staltemperatuur (seizoen: start/midden); zonder klimaatmodel */
  ventilation_m3_h: number
  T_start_C: number
  T_middle_C: number
  /** Stalklimaat (buiten → stal); zie climate.ts */
  climate: ClimateSpec
  /** Gebouw voor de pluim */
  building: { width_m: number; height_m: number }
  /** Weidegang mogelijk */
  grazing: boolean
}

const CATTLE = { ureaFrac: 0.5, tanFrac: 0.05, floorModel: 'urineplas' as const, floorPH: 8.5, airVelocity_m_s: 0.3, floorLength_m: 2, pitPH: 7.6, grazing: true }
const PIG = { ureaFrac: 0.55, tanFrac: 0.05, floorModel: 'urineplas' as const, floorPH: 8.0, airVelocity_m_s: 0.2, floorLength_m: 1.5, pitPH: 7.5, grazing: false }
/** Natuurlijk geventileerd: warmte [W/dier], Q_min–Q_max [m³/h/dier] tussen 0 en Thigh °C buiten (standaard 20) */
const nat = (q: number, Qmin: number, Qmax: number, Thigh = 20): ClimateSpec => ({ ...CLIMATE_OFF, mode: 'natuurlijk', sensibleHeat_W: q, Qmin_m3_h: Qmin, Qmax_m3_h: Qmax, T_low_C: 0, T_high_C: Thigh, pitTau_d: CALIBRATED.pitTau_d })
/** Mechanisch geventileerd met streeftemperatuur */
const mech = (q: number, Qmin: number, Qmax: number, Tset: number): ClimateSpec => ({ ...CLIMATE_OFF, mode: 'mechanisch', sensibleHeat_W: q, Qmin_m3_h: Qmin, Qmax_m3_h: Qmax, T_set_C: Tset, pitTau_d: CALIBRATED.pitTau_d })

/**
 * Buitentemperatuur Nederland: jaarcyclus op kalenderdag, koudst 15 januari (3 °C), warmst half juli
 * (18 °C); jaargemiddelde 10,5 °C (KNMI De Bilt 1991–2020: januari 3,6, juli 18,6, jaar 10,5 °C).
 */
export const OUTDOOR_NL = { T_profile: 'jaar' as const, T_start: 3, T_middle: 18 }

const SOLID = { floorModel: 'vast' as const, pitArea_m2: 0, pitPH: 7.5, pitTAN_gN_kg: 0, grazing: false, floorLength_m: 1.5 }

export const ANIMALS: AnimalProfile[] = [
  {
    id: 'melkkoe', label: 'Melk- en kalfkoeien (ligboxenstal, roostervloer)', group: 'Rundvee', rav: 'A 1', ravTraditional: 'A 1.100', excretionKey: 'A1',
    n: 120, manure_kg_day: 70, ...CATTLE, housing: 'Ligboxenstal met roostervloer en mestkelder, natuurlijke ventilatie',
    puddle: {}, floorArea_m2: 1.5, floorTAN_gN_kg: 5, pitArea_m2: 3.5, pitTAN_gN_kg: 2.5, ventilation_m3_h: 600, T_start_C: 6, T_middle_C: 18,
    // Stalklimaat gefit op 83 meetdagen in 11 roostervloerstallen (WLR 1286, tabellen WLRx.3/x.4): effectieve
    // voelbare warmte ≈ 1200–1300 W/koe (mediaan ΔT·Q·ρc_p), debiet ~550 m³/h bij vorst, afvlakkend tot ~1300
    // vanaf 12 °C (mediaan zomer 900–1200). RMSE T_stal 1,11 → 1,01 °C, bias +0,36 → +0,08; debiet-bias 16 % → 0.
    climate: nat(1300, 550, 1300, 12), building: { width_m: 40, height_m: 8 },
  },
  {
    id: 'zoogkoe', label: 'Zoogkoeien', group: 'Rundvee', rav: 'A 2', ravTraditional: 'A 2.100', excretionKey: 'A2',
    n: 60, manure_kg_day: 50, ...CATTLE, housing: 'Loopstal met roostervloer en mestkelder',
    puddle: { urineVolume_L_per_animal_day: 18, floorArea_m2_per_animal: 3.5 }, floorArea_m2: 1.5, floorTAN_gN_kg: 5, pitArea_m2: 3.5, pitTAN_gN_kg: 2.5,
    ventilation_m3_h: 500, T_start_C: 6, T_middle_C: 18, climate: nat(1100, 500, 1600), building: { width_m: 30, height_m: 8 },
  },
  {
    id: 'jongvee', label: 'Vrouwelijk jongvee tot 2 jaar', group: 'Rundvee', rav: 'A 3', ravTraditional: 'A 3.100', excretionKey: 'A3',
    n: 80, manure_kg_day: 25, ...CATTLE, housing: 'Ligboxen- of loopstal met roostervloer en mestkelder',
    puddle: { urineVolume_L_per_animal_day: 10, urinations_per_animal_day: 9, puddleArea_m2: 0.5, floorArea_m2_per_animal: 2.5 },
    floorArea_m2: 1.0, floorTAN_gN_kg: 4, pitArea_m2: 2.5, pitTAN_gN_kg: 2.0, ventilation_m3_h: 300, T_start_C: 6, T_middle_C: 18,
    climate: nat(600, 250, 900), building: { width_m: 30, height_m: 7 },
  },
  {
    id: 'vleeskalf', label: 'Vleeskalveren tot circa 8 maanden', group: 'Rundvee', rav: 'A 4', ravTraditional: 'A 4.100', excretionKey: 'A4',
    n: 400, manure_kg_day: 9, ...CATTLE, grazing: false, housing: 'Groepshokken met houten of kunststof roosters, mechanische ventilatie',
    puddle: { urineVolume_L_per_animal_day: 8, urinations_per_animal_day: 10, puddleArea_m2: 0.3, floorArea_m2_per_animal: 1.8 },
    floorArea_m2: 0.8, floorTAN_gN_kg: 3, pitArea_m2: 1.8, pitTAN_gN_kg: 2.5, ventilation_m3_h: 80, T_start_C: 15, T_middle_C: 21,
    climate: mech(150, 15, 150, 18), building: { width_m: 25, height_m: 6 },
  },
  {
    id: 'vleesstier', label: 'Vleesstieren en overig vleesvee 8–24 maanden', group: 'Rundvee', rav: 'A 6', ravTraditional: 'A 6.100', excretionKey: 'A6',
    n: 100, manure_kg_day: 28, ...CATTLE, grazing: false, housing: 'Stal met roostervloer en mestkelder',
    puddle: { urineVolume_L_per_animal_day: 12, urinations_per_animal_day: 9, puddleArea_m2: 0.6, floorArea_m2_per_animal: 3 },
    floorArea_m2: 1.2, floorTAN_gN_kg: 4, pitArea_m2: 3, pitTAN_gN_kg: 2.5, ventilation_m3_h: 350, T_start_C: 6, T_middle_C: 18,
    climate: nat(800, 300, 1200), building: { width_m: 30, height_m: 7 },
  },
  {
    id: 'vleesvarken', label: 'Vleesvarkens (gedeeltelijk roostervloer)', group: 'Varkens', rav: 'D 3', ravTraditional: 'D 3.100', excretionKey: 'D3',
    n: 2000, manure_kg_day: 3.3, ...PIG, housing: 'Hokken met gedeeltelijk roostervloer en mestkelder, mechanische ventilatie',
    puddle: { urineVolume_L_per_animal_day: 4, urinations_per_animal_day: 10, puddleArea_m2: 0.12, puddleDepth_mm: 1, floorArea_m2_per_animal: 0.8, length_m: 0.5 },
    floorArea_m2: 0.3, floorTAN_gN_kg: 6, pitArea_m2: 0.8, pitTAN_gN_kg: 4.5, ventilation_m3_h: 35, T_start_C: 20, T_middle_C: 25,
    climate: mech(100, 8, 80, 23), building: { width_m: 25, height_m: 7 },
  },
  {
    id: 'zeug', label: 'Guste en dragende zeugen', group: 'Varkens', rav: 'D 1.3', ravTraditional: 'D 1.3.100', excretionKey: 'D1',
    n: 400, manure_kg_day: 6, ...PIG, housing: 'Groepshuisvesting met gedeeltelijk roostervloer en mestkelder',
    puddle: { urineVolume_L_per_animal_day: 9, urinations_per_animal_day: 8, puddleArea_m2: 0.25, puddleDepth_mm: 1, floorArea_m2_per_animal: 2.25, length_m: 0.7 },
    floorArea_m2: 0.6, floorTAN_gN_kg: 5, pitArea_m2: 2.0, pitTAN_gN_kg: 3.5, ventilation_m3_h: 60, T_start_C: 18, T_middle_C: 23,
    climate: mech(180, 15, 150, 20), building: { width_m: 25, height_m: 7 },
  },
  {
    id: 'big', label: 'Gespeende biggen', group: 'Varkens', rav: 'D 1.1', ravTraditional: 'D 1.1.100', excretionKey: 'D11',
    n: 2000, manure_kg_day: 1.0, ...PIG, housing: 'Biggenopfok met (gedeeltelijk) roostervloer, mechanische ventilatie',
    puddle: { urineVolume_L_per_animal_day: 1.2, urinations_per_animal_day: 10, puddleArea_m2: 0.04, puddleDepth_mm: 1, floorArea_m2_per_animal: 0.35, length_m: 0.3 },
    floorArea_m2: 0.1, floorTAN_gN_kg: 5, pitArea_m2: 0.35, pitTAN_gN_kg: 4, ventilation_m3_h: 12, T_start_C: 24, T_middle_C: 27,
    climate: mech(30, 2, 25, 26), building: { width_m: 20, height_m: 6 },
  },
  {
    id: 'leghen', label: 'Leghennen (volière, mestband)', group: 'Pluimvee', rav: 'E 2', ravTraditional: 'E 2.100', excretionKey: 'E2',
    n: 40000, manure_kg_day: 0.12, ureaFrac: 0.6, tanFrac: 0.1, ...SOLID, housing: 'Volière met mestbanden (wekelijks afgevoerd), strooiselvloer, mechanische ventilatie',
    floorArea_m2: 0.05, floorTAN_gN_kg: 3, floorPH: 8.0, airVelocity_m_s: 0.2, ventilation_m3_h: 2.5, T_start_C: 18, T_middle_C: 24,
    climate: mech(6, 0.5, 6, 20), building: { width_m: 25, height_m: 8 },
  },
  {
    id: 'vleeskuiken', label: 'Vleeskuikens (strooisel)', group: 'Pluimvee', rav: 'E 5', ravTraditional: 'E 5.100', excretionKey: 'E5',
    n: 60000, manure_kg_day: 0.06, ureaFrac: 0.6, tanFrac: 0.1, ...SOLID, housing: 'Grondhuisvesting op strooisel, mechanische ventilatie',
    floorArea_m2: 0.05, floorTAN_gN_kg: 1.2, floorPH: 8.0, airVelocity_m_s: 0.2, ventilation_m3_h: 2.5, T_start_C: 22, T_middle_C: 26,
    climate: mech(5, 0.3, 6, 24), building: { width_m: 25, height_m: 6 },
  },
  {
    id: 'kalkoen', label: 'Vleeskalkoenen (strooisel)', group: 'Pluimvee', rav: 'F 4', ravTraditional: 'F 4.100', excretionKey: 'F',
    n: 10000, manure_kg_day: 0.3, ureaFrac: 0.6, tanFrac: 0.1, ...SOLID, housing: 'Grondhuisvesting op strooisel',
    floorArea_m2: 0.2, floorTAN_gN_kg: 2, floorPH: 8.0, airVelocity_m_s: 0.2, ventilation_m3_h: 6, T_start_C: 16, T_middle_C: 22,
    climate: mech(20, 1, 15, 18), building: { width_m: 25, height_m: 7 },
  },
  {
    id: 'geit', label: 'Melkgeiten (potstal)', group: 'Kleinvee', rav: 'C 1', ravTraditional: 'C 1.100', excretionKey: 'C',
    n: 800, manure_kg_day: 4, ureaFrac: 0.45, tanFrac: 0.05, ...SOLID, housing: 'Potstal met strooisel (vaste mest blijft maanden liggen)',
    floorArea_m2: 1.5, floorTAN_gN_kg: 1.5, floorPH: 8.3, airVelocity_m_s: 0.2, ventilation_m3_h: 60, T_start_C: 8, T_middle_C: 18,
    climate: nat(120, 20, 150), building: { width_m: 30, height_m: 8 },
  },
  {
    id: 'schaap', label: 'Schapen (potstal, winter)', group: 'Kleinvee', rav: 'B 1', ravTraditional: 'B 1.100', excretionKey: 'B',
    n: 300, manure_kg_day: 3, ureaFrac: 0.45, tanFrac: 0.05, ...SOLID, grazing: true, housing: 'Potstal met strooisel',
    floorArea_m2: 1.2, floorTAN_gN_kg: 1.5, floorPH: 8.3, airVelocity_m_s: 0.2, ventilation_m3_h: 50, T_start_C: 6, T_middle_C: 16,
    climate: nat(90, 15, 120), building: { width_m: 25, height_m: 7 },
  },
  {
    id: 'paard', label: 'Paarden (boxen met stro)', group: 'Paarden', rav: 'K 1', ravTraditional: 'K 1.100', excretionKey: 'K',
    n: 30, manure_kg_day: 28, ureaFrac: 0.45, tanFrac: 0.05, ...SOLID, grazing: true, housing: 'Boxen met stro, dagelijks uitmesten',
    floorArea_m2: 4, floorTAN_gN_kg: 1, floorPH: 8.2, airVelocity_m_s: 0.2, ventilation_m3_h: 300, T_start_C: 6, T_middle_C: 18,
    climate: nat(500, 100, 600), building: { width_m: 20, height_m: 6 },
  },
]

export const animalById = (id: string) => ANIMALS.find((a) => a.id === id)

/** Seizoensreeks voor de pagina's: buitentemperatuur (met klimaatmodel) of staltemperatuur (zonder) */
export const animalSeasonalT = (a: AnimalProfile, withClimate = true): Pick<SeasonalSpec, 'T_profile' | 'T_start' | 'T_middle'> =>
  withClimate && a.climate.mode !== 'uit' ? OUTDOOR_NL : { T_profile: 'sinus', T_start: a.T_start_C, T_middle: a.T_middle_C }

/** Seizoensreeks (T, pH, kelder-TAN) voor een jaar volgens het profiel, zoals de pagina's die invullen */
export function animalSeries(a: AnimalProfile, nDays = 365): DailySeries {
  const days = Array.from({ length: nDays }, (_, i) => i + 1)
  return seasonalSeries(days, { ...animalSeasonalT(a), tan_start: a.pitTAN_gN_kg || 1, tan_end: a.pitTAN_gN_kg || 1, pH_mean: a.pitPH, pH_trend: 0 })
}

/** N-excretie [kg N/dierplaats/jaar] volgens de excretietabel */
export function excretion_kgN_yr(a: AnimalProfile): number {
  const r = excretie.rijen.find((x) => x.prefix === a.excretionKey)
  if (!r) throw new Error(`Geen excretienorm voor ${a.excretionKey}`)
  return r.n_kg
}

/** Samenstelling verse mest [g N/kg] uit de excretie */
export function manureComposition(a: AnimalProfile) {
  const total_gN_kg = (excretion_kgN_yr(a) * 1000) / 365 / a.manure_kg_day
  return { total_gN_kg, tan: a.tanFrac * total_gN_kg, urea: a.ureaFrac * total_gN_kg, orgN: (1 - a.tanFrac - a.ureaFrac) * total_gN_kg }
}

const normCode = (c: string) => c.replace(/\s+/g, ' ').trim()

/** Rav-stalsystemen (emissiefactoren) binnen de diercategorie van het profiel */
export function ravSystems(a: AnimalProfile): RavCode[] {
  const p = normCode(a.rav)
  return RAV_CODES.filter((r) => (r.c === p || r.c.startsWith(p + '.')) && (r.t === 'factor' || r.t === null))
}

export function ravFactor(code: string): number | undefined {
  return RAV_CODES.find((r) => r.c === normCode(code))?.nh3
}

/**
 * Gekalibreerde diersoortfactor op de bronsterkte (docs/03 M1): op de vloer (urineplassen: laagdikte;
 * vaste mest/strooisel: TAN in de emitterende laag) en op het emitterende kelderoppervlak. Gefit op de
 * Rav-factor van het traditionele systeem; 1 = geen correctie.
 */
export const animalFactor = (a: AnimalProfile) => CALIBRATED.animalFactor[a.id] ?? 1

/** Profiel toepassen op de mestkelder */
export function applyAnimalToKelder(k: KelderConfig2026, a: AnimalProfile, factor = animalFactor(a)): KelderConfig2026 {
  const m = manureComposition(a)
  const days = 60 // startinhoud kelder ≈ 2 maanden mest
  return {
    ...k,
    n_animals: a.n,
    production_kg_per_animal_day: a.manure_kg_day,
    tan_in: m.tan, urea_in: m.urea, orgN_in: m.orgN,
    pitArea_m2_per_animal: a.pitArea_m2 * factor,
    pitFloorArea_m2_per_animal: a.pitArea_m2,
    // urease: varkensmest heeft een veel hogere activiteit dan rundveemest (kelder.ts)
    // pH-curve urease: rundvee 7,5/σ 1,5, varkens 7/σ 0,8; kleinvee/paarden als rundvee, pluimvee 7/σ 0,8 (aannames)
    kinetics: {
      ...k.kinetics,
      ...(a.group === 'Varkens' ? PIG_UREASE : { urease_vmax: KELDER_DEFAULTS_2026.kinetics.urease_vmax, urease_km: KELDER_DEFAULTS_2026.kinetics.urease_km }),
      ...(a.group === 'Pluimvee' ? { urease_pHopt: 7.0, urease_pHsigma: 0.8 } : {}),
    },
    initial: { mass_kg: a.n * a.manure_kg_day * days, tan: a.pitTAN_gN_kg, urea: 0, orgN: m.orgN },
  }
}

/** Profiel toepassen op een ketenconfiguratie */
export function applyAnimalToChain(c: ChainConfig, a: AnimalProfile, factor = animalFactor(a), puddleBase: PuddleConfig = PUDDLE_DEFAULTS, pitTau_d = CALIBRATED.pitTau_d): ChainConfig {
  return {
    ...c,
    grazing: a.grazing ? c.grazing : undefined,
    kelder: applyAnimalToKelder(c.kelder, a, factor),
    stal: applyAnimalToStal(c.stal, a, factor, puddleBase, pitTau_d),
    plume: { ...c.plume, buildingWidth_m: a.building.width_m, buildingHeight_m: a.building.height_m },
  }
}

/**
 * Profiel toepassen op een stalconfiguratie. De urineplassen beginnen steeds bij `puddleBase` (niet bij
 * c.puddle), zodat de diersoortfactor niet stapelt bij herhaald wisselen.
 */
export function applyAnimalToStal(c: StalConfig, a: AnimalProfile, factor = animalFactor(a), puddleBase: PuddleConfig = PUDDLE_DEFAULTS, pitTau_d = CALIBRATED.pitTau_d): StalConfig {
  const m = manureComposition(a)
  const puddle: PuddleConfig | undefined = a.floorModel === 'urineplas'
    ? (() => {
      const p = { ...puddleBase, ...a.puddle }
      // ureum-N in de urine uit de excretie; laagdikte × diersoortfactor
      return { ...p, puddleDepth_mm: p.puddleDepth_mm * factor, ureaN_gN_per_L: (a.manure_kg_day * m.urea) / p.urineVolume_L_per_animal_day }
    })()
    : undefined
  return {
    ...c,
    n_animals: a.n,
    ventilation_m3_per_h_per_animal: a.ventilation_m3_h,
    climate: { ...a.climate, pitTau_d },
    floorModel: a.floorModel,
    puddle,
    floor: { ...c.floor, area_m2_per_animal: a.floorArea_m2, tan_gN_per_kg: a.floorModel === 'vast' ? a.floorTAN_gN_kg * factor : a.floorTAN_gN_kg, pH: a.floorPH, airVelocity_m_s: a.airVelocity_m_s, length_m: a.floorLength_m },
    pit: { ...c.pit, area_m2_per_animal: a.pitArea_m2 * factor, pH: a.pitPH, tan_gN_per_kg: a.pitTAN_gN_kg },
    slatExchange_m3_per_h_per_m2: a.pitArea_m2 > 0 ? c.slatExchange_m3_per_h_per_m2 : 0,
  }
}
