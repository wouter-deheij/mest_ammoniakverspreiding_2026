/**
 * Rav-stalsystemen mechanistisch doorrekenen (docs/03 G9).
 *
 * De omschrijving van elk Rav-systeem (Bijlage 1, 2023) wordt met trefwoorden en getallen vertaald
 * naar technieken; elke techniek is een aanpassing van modelparameters. Zo volgt de emissie van een
 * emissiearm systeem uit het model in plaats van uit "model × Rav-reductie", en wordt zichtbaar waar
 * Rav en mechanisme uiteenlopen.
 *
 * Herkomst van de modelkeuze per techniek (`basis`):
 *  - 'omschrijving': het getal staat in de Rav-omschrijving (rendement luchtwasser, max. emitterend
 *    oppervlak, max. mestbesmeurd oppervlak);
 *  - 'gekalibreerd': uit de kalibratie (efficiëntie van sproeien en schuiven, WLR 1304; spoelen,
 *    literatuur) of, bij snelle urineafvoer, per vloerfamilie gefit op de Rav-reducties;
 *  - 'aanname': een eerste schatting van het effect op een modelparameter (expliciet gemaakt zodat
 *    het te toetsen is).
 */
import type { RavCode, AnimalProfile } from './animals'
import { CALIBRATED } from './calibrated'
import type { KelderConfig2026 } from './kelder'
import { COOLANT_T_C, PIT_SURFACE_COOLING_SHARE, type StalConfig } from './stal'
import { PUDDLE_DEFAULTS } from './vloer'

export interface SystemConfig {
  stal: StalConfig
  /** In de keten: de kelder (oppervlak, uitwisseling en oppervlakte-pH komen hier vandaan) */
  kelder?: KelderConfig2026
}

export type Basis = 'omschrijving' | 'gekalibreerd' | 'aanname'

export interface Technique {
  id: string
  label: string
  /** Wat er in het model verandert (tekst) */
  how: (v?: number) => string
  basis: Basis
  /** Herkenning in de (kleine letters) omschrijving; levert een parameter of true */
  detect: (o: string, a: AnimalProfile) => number | boolean | null
  /** r = gerealiseerd deel van het effect (1 = Rav-ontwerp; < 1 = praktijk, alleen bij `floor`) */
  apply: (c: SystemConfig, a: AnimalProfile, v?: number, r?: number) => SystemConfig
  /** Emissiearme-vloertechniek: in de praktijkvariant maar deels gerealiseerd */
  floor?: boolean
}

export interface DetectedTechnique {
  technique: Technique
  value?: number
  /** Gerealiseerd deel van het effect (praktijkvariant); ontbreekt = 1 (Rav-ontwerp) */
  realization?: number
}

/**
 * Rav-ontwerp of praktijk. In de praktijkvariant halen emissiearme vloeren bij rundvee maar een deel
 * van hun ontwerpeffect: WLR 1286 (Mosquera et al. 2021, §4.3) mat in zes stallen met een emissiearme
 * vloer gemiddeld 12,5 ± 1,3 kg/dp/j (Rav gemiddeld 9,5) tegen 13,9 ± 0,9 in twaalf traditionele
 * stallen: −10 % gemeten tegen −27 % volgens de Rav, ongeveer 0,37 van het ontwerpeffect. Zie ook
 * ABRvS 7-9-2022 (ECLI:NL:RVS:2022:2557): vuile vloeren en urineplassen op emissiearme vloeren.
 */
export type RavMode = 'rav' | 'praktijk'
export const PRACTICE_SOURCE = 'WLR 1286 (Mosquera et al. 2021): emissiearme vloeren gemeten −10 % t.o.v. traditioneel, Rav −27 %'
/** Gemeten / Rav-reductie van emissiearme melkveevloeren (WLR 1286) */
export const PRACTICE_REDUCTION_RATIO = (1 - 12.5 / 13.9) / (1 - 9.5 / 13)
/**
 * Gerealiseerd deel van de parameterverandering van een vloertechniek in de praktijk, zo gekozen
 * dat de modelreductie van de emissiearme melkveevloeren gemiddeld PRACTICE_REDUCTION_RATIO keer de
 * Rav-variant is (`fitPracticeRealization` in ravCompare.ts).
 */
export const PRACTICE_REALIZATION = 0.39
/** Parameterfactor f (1 = geen effect) gedeeltelijk gerealiseerd */
export const realize = (f: number, r = 1) => 1 - r * (1 - f)


const num = (s: string) => parseFloat(s.replace(',', '.'))

// ------------------------------------------------------------------------------------------
// Hulpfuncties: kelder en vloer aanpassen (stal en, in de keten, kelder)

function pit(c: SystemConfig, f: { areaFactor?: number; slatFactor?: number; phDelta?: number; tanFactor?: number }): SystemConfig {
  const s = c.stal
  const area = (x: number) => x * (f.areaFactor ?? 1)
  const stal: StalConfig = {
    ...s,
    pit: { ...s.pit, area_m2_per_animal: area(s.pit.area_m2_per_animal), tan_gN_per_kg: s.pit.tan_gN_per_kg * (f.tanFactor ?? 1) },
    // stal los: de kelder-TAN komt uit de invoerreeks (in de keten uit de kelder, zie tan_in hieronder)
    pitTANFactor: (s.pitTANFactor ?? 1) * (f.tanFactor ?? 1),
    slatExchange_m3_per_h_per_m2: s.slatExchange_m3_per_h_per_m2 * (f.slatFactor ?? 1),
    pitSurfacePH_offset: (s.pitSurfacePH_offset ?? 0) + (f.phDelta ?? 0),
  }
  const k = c.kelder
  return {
    stal,
    kelder: k && {
      ...k,
      pitArea_m2_per_animal: area(k.pitArea_m2_per_animal),
      slatExchange_m3_per_h_per_m2: k.slatExchange_m3_per_h_per_m2 * (f.slatFactor ?? 1),
      surfacePH_offset: (k.surfacePH_offset ?? 0) + (f.phDelta ?? 0),
      // verdunning (mestopvang in water): meer volume, lagere concentraties, zelfde hoeveelheid N
      // (productie × concentratie blijft gelijk, dus ook de urine op de vloer verandert niet)
      production_kg_per_animal_day: k.production_kg_per_animal_day / (f.tanFactor ?? 1),
      tan_in: k.tan_in * (f.tanFactor ?? 1),
      urea_in: k.urea_in * (f.tanFactor ?? 1),
      orgN_in: k.orgN_in * (f.tanFactor ?? 1),
    },
  }
}

const isPuddle = (c: SystemConfig) => c.stal.floorModel === 'urineplas'

function puddle(c: SystemConfig, p: Partial<typeof PUDDLE_DEFAULTS>): SystemConfig {
  if (!isPuddle(c)) return c
  const base = c.stal.puddle ?? PUDDLE_DEFAULTS
  return { ...c, stal: { ...c.stal, puddle: { ...base, ...p } } }
}

export function floorSource(c: SystemConfig, factor: number): SystemConfig {
  if (isPuddle(c)) {
    const p = c.stal.puddle ?? PUDDLE_DEFAULTS
    return puddle(c, { puddleDepth_mm: p.puddleDepth_mm * factor })
  }
  return { ...c, stal: { ...c.stal, floor: { ...c.stal.floor, tan_gN_per_kg: c.stal.floor.tan_gN_per_kg * factor } } }
}

// ------------------------------------------------------------------------------------------
// Snelle urineafvoer per vloerfamilie (docs/literatuur 2026, Rav-advies 2)
//
// Eén factor voor alle emissiearme vloeren haalt de spreiding in de Rav (6–54 %) niet. Per familie
// is de factor op de achterblijvende urinelaag gefit op de Rav-reducties van de systemen in die
// familie (`fitDrainFactors` in ravCompare.ts; kleinste kwadraten, met de overige technieken van
// elk systeem erbij). Let op: daardoor is de Rav-vergelijking voor deze systemen geen onafhankelijke
// toets meer. Volgorde = volgorde van herkenning (eerste treffer telt).

const DRAIN_PATTERN = /hellend|helling|afschot|sleuf|sleuven|giergoot|gierafvoer|urineafvoer|urine-opvang|v-vormig|drainer|perforat|groeven|profiel|noppen|bolle|mestgoot|driekant|cassettes|kunststof kleppen/

export interface DrainFamily {
  id: string
  label: string
  /** Factor op de achterblijvende laagdikte urine (1 = geen effect) */
  factor: number
  match: (o: string, a: AnimalProfile) => boolean
}

export const DRAIN_FAMILIES: DrainFamily[] = [
  { id: 'driekant', label: 'Varkens: driekantrooster, mestgoot', factor: 0.16, match: (_o, a) => a.group === 'Varkens' },
  { id: 'sterk', label: 'Sterk hellende langssleuven', factor: 0.39, match: (o) => /sterk hellend/.test(o) },
  { id: 'vvloer', label: 'V-vloer / afschot naar giergoot', factor: 0.51, match: (o) => /v-vorm|giergoot|gierafvoerbuis|afschot/.test(o) },
  { id: 'drain', label: 'Perforaties, drainerende vloer', factor: 0.39, match: (o) => /perforat|drainer|urineafvoerga/.test(o) },
  // A 1.13, A 1.28: volgens de leaflet voeren hellende groeven in de cassettes de urine versneld af
  // (ABRvS 7 sep 2022, ECLI:NL:RVS:2022:2557, r.o. 5); het afsluiten van de kelder is 'afdichting'
  { id: 'cassette', label: 'Cassettes of kunststof kleppen met hellende groeven in de roosterspleten', factor: 0.39, match: (o) => /cassettes|kunststof kleppen/.test(o) },
  { id: 'sleuf', label: 'Sleufvloer, vlakke vloer met sleuven', factor: 0.72, match: (o) => /sleuf|sleuven/.test(o) },
  { id: 'bol', label: 'Rooster met bolle rubber toplaag', factor: 0.36, match: (o) => /bolle/.test(o) },
  { id: 'hellend', label: 'Hellende of geprofileerde vloer (overig)', factor: 0.71, match: () => true },
]

const drainFamily = (o: string, a: AnimalProfile) => DRAIN_FAMILIES.findIndex((f) => f.match(o, a))

// ------------------------------------------------------------------------------------------
// Verkleind emitterend mestoppervlak bij varkens (docs/literatuur 2026, §4: emitterend oppervlak en droging)
//
// In varkenshokken ligt het rooster boven het mestkanaal: een kleiner (of groter) emitterend
// mestoppervlak betekent evenredig minder (of meer) bevuild rooster. Bij varkens schalen daarom kelder
// én vloerbron met dezelfde factor. Bij rundvee staat de loopvloer los van de keldermaat.

function emittingArea(c: SystemConfig, a: AnimalProfile, f: number): SystemConfig {
  const c1 = pit(c, { areaFactor: f })
  return a.group === 'Varkens' ? floorSource(c1, f) : c1
}

const AREA_NOTE = ' (varkens: het bevuilde rooster boven het kanaal schaalt mee)'

// ------------------------------------------------------------------------------------------
// Mest-/strooiseldroging per familie (docs/literatuur 2026, §4: emitterend oppervlak en droging)
//
// De Rav-reducties van 'droging' lopen uiteen van −47 % (deeppit: mest blijft de hele ronde in de
// stal) tot 94 % (zwevende vloer). Per familie is de factor op de TAN in de mestlaag gefit op de
// Rav-reducties (`fitDryingFactors` in ravCompare.ts); ook hier is de Rav-vergelijking voor deze
// systemen dus geen onafhankelijke toets. Volgorde = volgorde van herkenning.

export interface DryingFamily {
  id: string
  label: string
  /** Factor op de TAN in de mestlaag (1 = geen effect; > 1 = meer emissie) */
  factor: number
  match: (o: string) => boolean
}

export const DRYING_FAMILIES: DryingFamily[] = [
  { id: 'deeppit', label: 'Geforceerde droging in deeppit/kanalenstal (mest blijft in de stal; n = 1)', factor: 1.47, match: (o) => /deeppit|highrise|kanalenstal/.test(o) },
  { id: 'mestband', label: 'Mestbandbeluchting / droogtunnel', factor: 0.41, match: (o) => /mestband|droogtunnel/.test(o) },
  { id: 'capaciteit', label: 'Strooiselbeluchting met vaste capaciteit (≥ 0,2 m³/dier/uur)', factor: 0.15, match: (o) => /beluchtings?capaciteit/.test(o) },
  { id: 'vloer', label: 'Zwevende of geperforeerde vloer met strooiseldroging', factor: 0.12, match: (o) => /zwevende vloer|geperforeerde vloer/.test(o) },
  { id: 'belucht', label: 'Beluchting onder (gedeeltelijk) verhoogde vloer, buizen of kokers', factor: 0.44, match: (o) => /belucht|verhoogde/.test(o) },
  { id: 'warmtewisselaar', label: 'Warmtewisselaar of buizenverwarming', factor: 0.3, match: (o) => /warmtewisselaar|buizenverwarming/.test(o) },
  { id: 'verwarming', label: 'Warmteheaters, vloerverwarming, mixlucht (overig)', factor: 0.48, match: () => true },
]

const dryingFamily = (o: string) => DRYING_FAMILIES.findIndex((f) => f.match(o))

// ------------------------------------------------------------------------------------------
// Mestkoeling (docs/literatuur 2026, Rav-advies 5)
//
// De emissie volgt de temperatuur van het mestoppervlak. Koelleidingen in de kelder koelen vooral de
// bulk (WLR 1486, melkvee: −3,8 °C gemiddeld, maar het oppervlak maar −1,3 °C; NH3 −9 %, n.s.). Het
// Rav-koeldek bij varkens (drijvende koelelementen) koelt juist de toplaag; het effect schaalt met het
// koeloppervlak (% van het mestoppervlak). De factor per eenheid koeloppervlak is gefit op de drie
// Rav-koeldeksystemen van biggen en zeugen (D 1.1.11, D 1.3.8.1, D 1.3.8.2).

/** Bulkkoeling met leidingen in de kelder [°C] (WLR 1486) */
export const PIT_COOLING_C = 3.8
/** Koeldek: oppervlak kouder per eenheid koeloppervlak (1 = 100 %) [°C] */
export const KOELDEK_C_PER_FRACTION = 8

// ------------------------------------------------------------------------------------------
// Technieken (volgorde = volgorde van toepassen)

export const TECHNIQUES: Technique[] = [
  {
    id: 'oppervlak',
    label: 'Verkleind emitterend mestoppervlak',
    basis: 'omschrijving',
    how: (v) => `Kelderoppervlak max. ${v?.toString().replace('.', ',')} m² per dierplaats (t.o.v. het profiel)${AREA_NOTE}`,
    detect: (o) => {
      const m = o.match(/(?:emitterend\s+(?:mest)?oppervlak|oppervlak (?:van het )?mestkanaal|mestoppervlak)[^;]*\d\s*m\s*2/)
      if (!m) return null
      const nums = [...m[0].matchAll(/(\d+(?:,\d+)?)\s*m\s*2/g)].map((x) => num(x[1]))
      return nums.length ? Math.max(...nums) : null
    },
    // relatief t.o.v. het (ongekalibreerde) profieloppervlak: de diersoortfactor schaalt het
    // kelderoppervlak al, zodat een absolute grens anders te weinig zou doen
    apply: (c, a, v) => (a.pitArea_m2 > 0 ? emittingArea(c, a, Math.min(1, v! / a.pitArea_m2)) : c),
  },
  {
    id: 'verkleind',
    label: 'Verkleind mestoppervlak (aandeel van het hok)',
    basis: 'omschrijving',
    how: (v) => `Emitterend kelderoppervlak × ${v?.toFixed(2).replace('.', ',')}${AREA_NOTE}`,
    detect: (o) => {
      const m = o.match(/verkleind mestoppervlak[^%]*?(\d+)\s*%/)
      return m ? num(m[1]) / 100 : null
    },
    apply: (c, a, v) => emittingArea(c, a, v!),
  },
  {
    id: 'besmeurd',
    label: 'Beperkt mestbesmeurd vloeroppervlak',
    basis: 'omschrijving',
    how: (v) => `Belopen vloer met urineplassen max. ${v?.toString().replace('.', ',')} m² per dier`,
    detect: (o) => {
      const m = o.match(/mestbesmeurd\s+oppervlak[^0-9]*(\d+(?:,\d+)?)\s*m\s*2/)
      return m ? num(m[1]) : null
    },
    floor: true,
    apply: (c, _a, v, r) => {
      const A = (c.stal.puddle ?? PUDDLE_DEFAULTS).floorArea_m2_per_animal
      return puddle(c, { floorArea_m2_per_animal: A * realize(Math.min(v! / A, 1), r) })
    },
  },
  {
    id: 'grupstal',
    label: 'Grupstal (dieren aangebonden)',
    basis: 'aanname',
    how: () => 'Geen loopvloer: urine komt direct in de grup (belopen vloer × 0,3)',
    detect: (o) => /grupstal/.test(o),
    apply: (c) => puddle(c, { floorArea_m2_per_animal: (c.stal.puddle ?? PUDDLE_DEFAULTS).floorArea_m2_per_animal * 0.3 }),
  },
  {
    id: 'afdichting',
    label: 'Afdichting roosterspleten (kleppen, flappen, cassettes)',
    basis: 'aanname',
    how: () => 'Luchtuitwisseling kelder ↔ stal × 0,2',
    detect: (o) => /afdicht|kleppen|flappen|cassettes|inlays|stankafsluiter/.test(o) && !/zonder stankafsluiter/.test(o),
    floor: true,
    apply: (c, _a, _v, r) => pit(c, { slatFactor: realize(0.2, r) }),
  },
  {
    id: 'dicht',
    label: 'Dichte vloer (kelder grotendeels afgedekt)',
    basis: 'aanname',
    how: () => 'Luchtuitwisseling kelder ↔ stal × 0,3',
    detect: (o, a) => a.floorModel === 'urineplas' && /dichte (?:hellende |gegroefde )?vloer|dichte vloer/.test(o),
    floor: true,
    apply: (c, _a, _v, r) => pit(c, { slatFactor: realize(0.3, r) }),
  },
  {
    id: 'afvoer',
    label: 'Snelle urineafvoer (afschot, sleuven, profiel, giergoot)',
    basis: 'gekalibreerd',
    how: (v) => {
      const f = DRAIN_FAMILIES[v ?? DRAIN_FAMILIES.length - 1]
      return `${f.label}: achterblijvende laagdikte urine × ${f.factor.toFixed(2).replace('.', ',')} (factor per vloerfamilie, gefit op de Rav-reducties)`
    },
    detect: (o, a) => (a.floorModel === 'urineplas' && DRAIN_PATTERN.test(o) ? drainFamily(o, a) : null),
    floor: true,
    apply: (c, _a, v, r) => floorSource(c, realize(DRAIN_FAMILIES[v ?? DRAIN_FAMILIES.length - 1].factor, r)),
  },
  {
    id: 'spoelen',
    label: 'Spoelen met water',
    basis: 'gekalibreerd',
    how: () => `Plassen elke 3 uur weggespoeld, ${(100 * CALIBRATED.flushEfficiency).toFixed(0)} % per beurt (gekalibreerd op spoelen roostervloer: ≤ 17 %, De Boer et al. 1994; Ogink & Kroodsma 1996)`,
    detect: (o) => /spoel/.test(o) && !/spoelgot|aangezuurd|aanzur|nh3-arme/.test(o),
    apply: (c) => puddle(c, { scrapeInterval_h: 3, scrapeEfficiency: CALIBRATED.flushEfficiency }),
  },
  {
    id: 'spoelgoten',
    label: 'Spoelgoten (mest onder het rooster weggespoeld)',
    basis: 'aanname',
    how: () => `Plassen elke 3 uur weggespoeld, ${(100 * CALIBRATED.waterEfficiency).toFixed(0)} % per beurt (zoals water sproeien, WLR 1304; ander mechanisme dan vloerspoelen)`,
    detect: (o) => /spoelgot/.test(o) && !/aangezuurd|aanzur|nh3-arme/.test(o),
    apply: (c) => puddle(c, { scrapeInterval_h: 3, scrapeEfficiency: CALIBRATED.waterEfficiency }),
  },
  {
    id: 'schuif',
    label: 'Mestschuif',
    basis: 'gekalibreerd',
    how: () => `Plassen elke 2 uur geschoven, ${(100 * CALIBRATED.scraperEfficiency).toFixed(0)} % per beurt (WLR 1304: urinefilm blijft)`,
    detect: (o, a) => a.floorModel === 'urineplas' && /mestschuif|schuiven|mestrobot/.test(o),
    apply: (c) => puddle(c, { scrapeInterval_h: 2, scrapeEfficiency: CALIBRATED.scraperEfficiency }),
  },
  {
    id: 'aanzuren',
    label: 'Aanzuren / NH₃-arme spoelvloeistof',
    basis: 'aanname',
    how: () => 'pH aan het mestoppervlak in de kelder −1,5',
    detect: (o) => /aanzur|aangezuurd|nh3-arme|formaldehyde/.test(o),
    apply: (c) => pit(c, { phDelta: -1.5 }),
  },
  {
    id: 'water',
    label: 'Mestopvang in water',
    basis: 'aanname',
    how: () => 'Mest verdund: TAN in de kelder × 0,4',
    detect: (o) => /mestopvang in water|water- en mestkanaal|waterkanaal/.test(o),
    apply: (c) => pit(c, { tanFactor: 0.4 }),
  },
  {
    id: 'koeling',
    label: 'Mestkoeling',
    basis: 'gekalibreerd',
    how: (v) => v !== undefined
      ? `Koeldek (${(100 * v).toFixed(0)} % koeloppervlak): mestoppervlak ${(KOELDEK_C_PER_FRACTION * v).toFixed(1).replace('.', ',')} °C kouder, niet onder ${COOLANT_T_C} °C; bulk ongewijzigd (gefit op de Rav-koeldeksystemen)`
      : `Koelleidingen in de kelder: mest ${PIT_COOLING_C.toString().replace('.', ',')} °C kouder, mestoppervlak ${(PIT_SURFACE_COOLING_SHARE * PIT_COOLING_C).toFixed(1).replace('.', ',')} °C (WLR 1486)`,
    detect: (o) => {
      if (!/koeloppervlak|koelelement|mestkoeling|koeling van de mest/.test(o) || /vloerkoeling/.test(o)) return null
      const m = o.match(/(\d+)\s*%\s*koeloppervlak/)
      return m ? num(m[1]) / 100 : true
    },
    apply: (c, _a, v) => (v !== undefined
      ? { ...c, stal: { ...c.stal, pitSurfaceCooling_C: (c.stal.pitSurfaceCooling_C ?? 0) + KOELDEK_C_PER_FRACTION * v } }
      : { ...c, stal: { ...c.stal, pitCooling_C: (c.stal.pitCooling_C ?? 0) + PIT_COOLING_C } }),
  },
  {
    id: 'gescheiden',
    label: 'Gescheiden afvoer mest en urine / mestband in de kelder',
    basis: 'aanname',
    how: () => 'Emitterend kelderoppervlak × 0,4',
    detect: (o, a) => a.pitArea_m2 > 0 && /gescheiden (?:afvoer|mestkanalen)|urine-opvangstation|mestband in het mestkanaal/.test(o),
    apply: (c) => pit(c, { areaFactor: 0.4 }),
  },
  {
    id: 'volrooster',
    label: 'Volledig roostervloer / geheel onderkelderd',
    basis: 'aanname',
    how: () => `Emitterend kelderoppervlak × 1,5 (t.o.v. gedeeltelijk rooster)${AREA_NOTE}`,
    detect: (o, a) => a.pitArea_m2 > 0 && /volledig roostervloer|gehele dierplaats onderkelderd/.test(o),
    apply: (c, a) => emittingArea(c, a, 1.5),
  },
  {
    id: 'mestband',
    label: 'Mestband (frequent afvoeren)',
    basis: 'aanname',
    how: () => 'TAN in de mestlaag × 0,3',
    detect: (o, a) => a.floorModel === 'vast' && /mestband|frequente (?:mest|strooisel)|mest- en strooselverwijdering|mestafvoer/.test(o),
    apply: (c) => floorSource(c, 0.3),
  },
  {
    id: 'droging',
    label: 'Mest-/strooiseldroging (beluchting, verwarming, luchtmenging)',
    basis: 'gekalibreerd',
    how: (v) => {
      const f = DRYING_FAMILIES[v ?? DRYING_FAMILIES.length - 1]
      return `${f.label}: TAN in de mestlaag × ${f.factor.toFixed(2).replace('.', ',')} (factor per drogingsfamilie, gefit op de Rav-reducties)`
    },
    detect: (o, a) => (a.floorModel === 'vast' && /droging|drogen|belucht|droogtunnel|luchtmeng|warmteheater|vloerverwarming|mixlucht|buizenverwarming|warmtewisselaar|verhoogde (?:strooisel|rooster)/.test(o) ? dryingFamily(o) : null),
    apply: (c, _a, v) => floorSource(c, DRYING_FAMILIES[v ?? DRYING_FAMILIES.length - 1].factor),
  },
  {
    id: 'wasser',
    label: 'Luchtwasser / biofilter',
    basis: 'omschrijving',
    how: (v) => (v !== undefined && v < 0)
      ? `${(-v * 100).toFixed(0)} % van de NH₃ uit de afgezogen kelderlucht afgevangen (vloeremissie gaat er niet door)`
      : `${((v ?? 0.7) * 100).toFixed(0)} % van de NH₃ in de uitgaande lucht afgevangen`,
    detect: (o) => {
      if (!/luchtwas|biofilter|wasser/.test(o)) return null
      const m = o.match(/(\d+)\s*%/)
      const eta = m ? num(m[1]) / 100 : 0.7
      // alleen de afgezogen kelderlucht gaat door de wasser (bijv. A 1.39): negatief = kelderwasser
      return /kelder ?lucht|kelderafzuig/.test(o) ? -eta : eta
    },
    apply: (c, _a, v) => {
      const eta = v ?? 0.7
      if (eta < 0) return { ...c, stal: { ...c.stal, pitScrubberEfficiency: 1 - (1 - (c.stal.pitScrubberEfficiency ?? 0)) * (1 + eta) } }
      return { ...c, stal: { ...c.stal, scrubberEfficiency: 1 - (1 - (c.stal.scrubberEfficiency ?? 0)) * (1 - eta) } }
    },
  },
]

/** Technieken in een Rav-systeem (leeg = traditioneel of niet te modelleren) */
export function classifyRav(r: RavCode, a: AnimalProfile, mode: RavMode = 'rav', realization = PRACTICE_REALIZATION): DetectedTechnique[] {
  const o = r.o.toLowerCase().replace(/\s+/g, ' ')
  if (/overige huisvestingssystemen|overig huisvestingssystemen/.test(o)) return []
  const out: DetectedTechnique[] = []
  for (const t of TECHNIQUES) {
    const v = t.detect(o, a)
    if (v === null || v === false) continue
    const practice = mode === 'praktijk' && t.floor && a.group === 'Rundvee'
    out.push({ technique: t, value: typeof v === 'number' ? v : undefined, ...(practice ? { realization } : {}) })
  }
  // luchtwasser zonder % maar met de naam 'wasser' in een combinatie: één keer
  return out
}

/** Pas de technieken van een Rav-systeem toe op een (stal- of keten)configuratie */
export function applyRavSystem<T extends SystemConfig>(c: T, a: AnimalProfile, techniques: DetectedTechnique[]): T {
  return techniques.reduce((acc, d) => ({ ...acc, ...d.technique.apply(acc, a, d.value, d.realization) }), c)
}

/** Uitleg van een herkende techniek, met de praktijkcorrectie erbij */
export const howDetected = (d: DetectedTechnique) => d.technique.how(d.value) + (d.realization !== undefined && d.realization < 1 ? ` — praktijk: ${(100 * d.realization).toFixed(0)} % van deze verandering gerealiseerd (WLR 1286)` : '')
export const describeTechniques = (ts: DetectedTechnique[]) => ts.map((d) => `${d.technique.label}: ${howDetected(d)}`)
