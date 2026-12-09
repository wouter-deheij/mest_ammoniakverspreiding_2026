/**
 * Weiden: een deel van de dag (in de weideperiode) staan de dieren buiten.
 *  - Excretie (N, mest naar de kelder): evenredig met de tijd binnen (`houseFraction`).
 *  - Vloeremissie in de stal: daalt minder dan evenredig (`floorFraction`, effect k). WLR 1286 (22 meetdagen
 *    met gemiddeld 7,4 h weiden) mat 14,8 kg NH₃/dp/jaar; het model geeft na correctie voor de zomer-
 *    onderschatting (meting/model 1,054 op niet-weidedagen in dezelfde maanden) 14,8 bij k = 0, 13,4 bij
 *    k = 0,5 en 11,9 bij k = 1. Beste schatting k ≈ 0 (standaardfout ~0,9 kg → k tot ~0,35): de bevuilde
 *    vloer blijft emitteren en de koeien urineren vooral rond het melken in de stal.
 *  - Emissie in de wei: een vaste fractie van de TAN (ureum + TAN) die in de wei wordt uitgescheiden;
 *    standaard 4 % = de NEMA-factor (Van der Zee et al. 2023, RIVM 2023-0041 §10.6, uit Bussink 1992/1994;
 *    Van Bruggen et al. 2024, WOt 264 tabel 2.7: 4,0 % in 2021–2022). NEMA noemt dit een ondergrens met
 *    100 % onzekerheid (zie docs/literatuur/2026 - Literatuurstudie - Ureasekinetiek, ...).
 */
export interface GrazingSpec {
  on: boolean
  /** Weideperiode (dag van het jaar, inclusief) */
  startDay: number
  endDay: number
  /** Uren per dag buiten */
  hoursPerDay: number
  /** Effect op de vloeremissie in de stal (0 = geen daling, 1 = evenredig met de tijd buiten) */
  floorEffect?: number
  /** Emissie in de wei als fractie van de TAN (ureum + TAN) die in de wei wordt uitgescheiden */
  pastureEF_TAN?: number
}

/** Gefit op WLR 1286 (zie boven) */
export const GRAZING_FLOOR_EFFECT = 0
export const PASTURE_EF_TAN = 0.04

export const GRAZING_DEFAULTS: GrazingSpec = { on: false, startDay: 121, endDay: 280, hoursPerDay: 8 }

/** Fractie van de dag dat de dieren in de stal zijn (en daar uitscheiden) */
export function houseFraction(dayOfYear: number, g?: GrazingSpec): number {
  if (!g?.on) return 1
  const d = ((Math.floor(dayOfYear) - 1) % 365 + 365) % 365 + 1
  const inPeriod = g.startDay <= g.endDay ? d >= g.startDay && d <= g.endDay : d >= g.startDay || d <= g.endDay
  return inPeriod ? 1 - Math.min(Math.max(g.hoursPerDay, 0), 24) / 24 : 1
}

/** Fractie van de vloeractiviteit (urineringen, nat oppervlak) in de stal op een weidedag */
export function floorFraction(dayOfYear: number, g?: GrazingSpec): number {
  const hf = houseFraction(dayOfYear, g)
  return 1 - (1 - hf) * Math.min(Math.max(g?.floorEffect ?? GRAZING_FLOOR_EFFECT, 0), 1)
}
