/**
 * Emissiebeperkende maatregelen als aanpassingen op de keten-configuratie. Combineerbaar.
 * Het modeleffect volgt uit de mechanismen; waar bekend staat de gemeten reductie erbij, zodat
 * zichtbaar wordt waar het model (nog) afwijkt (kalibratie, docs/03 M1).
 */
import type { ChainConfig } from './chain'
import { PUDDLE_DEFAULTS } from './vloer'
import { CALIBRATED } from './calibrated'

export interface Measure {
  id: string
  label: string
  /** Wat er in het model verandert */
  how: string
  /** Gemeten effect in de literatuur (indien bekend) */
  measured?: string
  source: string
  /** Werkt op de urineplassen op de vloer */
  floor?: boolean
  apply: (c: ChainConfig) => ChainConfig
}

/** Vloermaatregel op de urineplassen; bij vaste mest/strooisel (geen urineplasmodel) niet van toepassing */
const withPuddle = (c: ChainConfig, f: (p: typeof PUDDLE_DEFAULTS) => Partial<typeof PUDDLE_DEFAULTS>): ChainConfig => {
  if (c.stal.floorModel !== 'urineplas' || !c.stal.puddle) return c
  return { ...c, stal: { ...c.stal, puddle: { ...c.stal.puddle, ...f(c.stal.puddle) } } }
}

/** Werkt de maatregel in deze configuratie (vloermaatregelen alleen bij urineplassen, kleppen alleen met kelder) */
export function measureApplies(m: Measure, c: ChainConfig): boolean {
  if (m.floor) return c.stal.floorModel === 'urineplas' && !!c.stal.puddle
  if (m.id === 'kleppen') return c.kelder.pitArea_m2_per_animal > 0
  return true
}

export const MEASURES: Measure[] = [
  {
    id: 'urease',
    floor: true,
    label: 'Urease-remmer op de vloer (N-EOW, elke 1–2 dagen)',
    how: 'Ureaseactiviteit S_m × 0,4',
    measured: 'urease-activiteit −50 tot −76 % (emissie-effect nog niet vastgesteld)',
    source: 'Zhang et al. 2025',
    apply: (c) => withPuddle(c, (p) => ({ Sm_gN_per_L_s: p.Sm_gN_per_L_s * 0.4 })),
  },
  {
    id: 'water',
    floor: true,
    label: 'Water sproeien op de roostervloer (enkele keren per dag)',
    how: `Plassen worden elke 3 uur weggespoeld (naar de kelder); per keer verdwijnt ${(100 * CALIBRATED.waterEfficiency).toFixed(0)} % (gekalibreerd)`,
    measured: '−37 tot −40 % emissie',
    source: 'Van Dooren et al. 2022 (WLR 1304)',
    apply: (c) => withPuddle(c, () => ({ scrapeInterval_h: 3, scrapeEfficiency: CALIBRATED.waterEfficiency })),
  },
  {
    id: 'schuif',
    floor: true,
    label: 'Mestschuif/robot elke 2 uur',
    how: `Plassen worden elke 2 uur geschoven; per keer verdwijnt ${(100 * CALIBRATED.scraperEfficiency).toFixed(0)} % (gekalibreerd; de rest blijft als urinefilm)`,
    measured: 'op roostervloer geen significant extra effect (er blijft een urinefilm achter)',
    source: 'Van Dooren et al. 2022',
    apply: (c) => withPuddle(c, () => ({ scrapeInterval_h: 2, scrapeEfficiency: CALIBRATED.scraperEfficiency })),
  },
  {
    id: 'vloer',
    floor: true,
    label: 'Emissiearme vloer (afschot/sleuven, snelle urine-afvoer)',
    how: 'Achterblijvende laagdikte urine × 0,5',
    measured: 'Rav-factoren emissiearme vloeren ca. −20 tot −50 %',
    source: 'Ogink et al. 2014; Snoek 2016',
    apply: (c) => withPuddle(c, (p) => ({ puddleDepth_mm: p.puddleDepth_mm * 0.5 })),
  },
  {
    id: 'kleppen',
    label: 'Kleppen/afsluiting in de roosters',
    how: 'Luchtuitwisseling kelder ↔ stal × 0,2',
    source: 'Ogink et al. 2014',
    apply: (c) => ({ ...c, kelder: { ...c.kelder, slatExchange_m3_per_h_per_m2: c.kelder.slatExchange_m3_per_h_per_m2 * 0.2 } }),
  },
  {
    id: 'voer',
    label: 'Lager ruw eiwit in het rantsoen',
    how: 'Ureum-N in de mest × 0,85',
    source: 'NEMA (Van Bruggen et al. 2024): TAN-excretie volgt het eiwitgehalte',
    apply: (c) => ({ ...c, kelder: { ...c.kelder, urea_in: c.kelder.urea_in * 0.85 } }),
  },
]

export function applyMeasures(c: ChainConfig, ids: string[]): ChainConfig {
  return MEASURES.filter((m) => ids.includes(m.id)).reduce((acc, m) => m.apply(acc), c)
}
