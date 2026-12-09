/**
 * Depositie: bi-directionele uitwisseling van NH3 met een canopy-compensatiepuntmodel.
 *
 * Canopymodel (Sutton et al. 1998; Nemitz et al. 2001; zoals DEPAC, Van Zanten et al. 2010): twee parallelle
 * paden onder R_a + R_b,
 *  - huidmondjes: weerstand R_s, compensatiepunt χ_s (uit Γ_s en bladtemperatuur);
 *  - extern blad en bodem (niet-stomataal): weerstand R_ns (vaste R_c of DEPAC R_w‖bodem), geen compensatiepunt.
 * Canopy-compensatiepunt χ_c = [C/(R_a+R_b) + χ_s/R_s] / [1/(R_a+R_b) + 1/R_s + 1/R_ns] en flux F = (C − χ_c)/(R_a+R_b).
 * Uitgeschreven is dat exact
 *   F = v_d · (C − χ_eff),   v_d = 1/(R_a + R_b + R_c),   R_c = 1/(1/R_s + 1/R_ns),   χ_eff = (R_c/R_s)·χ_s.
 * F is lineair in C, dus de bijdrage van de stal is v_d·C_stal (met v_d inclusief het stomatale pad) en het
 * compensatiepunt werkt alleen op het achtergronddeel v_d·(C_achtergrond − χ_eff), dat negatief kan worden.
 *
 * Stomataal compensatiepunt (Nemitz et al. 2001; DEPAC, Wichink Kruit et al. 2010):
 *   χ_s = 2,75·10¹⁵ / T · exp(−1,04·10⁴ / T) · Γ_s      [µg NH3/m³], T in K
 * Γ_s = [NH4+]/[H+] in het apoplast: vast (Massad et al. 2010: half-natuurlijk mediaan 190, beheerd grasland 416)
 * of zoals DEPAC uit de langjarige concentratie: Γ_s = 362·C_gem·4,7·e^(−0,071·T) (Wichink Kruit et al. 2010).
 *
 * Huidmondjes per stabiliteitsklasse (aanname, de app rekent met klassen en niet met uren): A–C (overdag)
 * open met R_s, D half (dag en nacht door elkaar), E–F (nacht) dicht.
 *
 * Oude rekenwijze ('vast'): één effectief χ_c op de totale R_c, zonder stomataal pad. Blijft beschikbaar als
 * empirische keuze, maar is fysisch niet consistent (review 2026, §3.1).
 */
import type { Stability } from '../legacy/plume'
import { celsiusToKelvin } from '../units'

export interface CompensationSpec {
  on: boolean
  /**
   * 'canopy': canopymodel (huidmondjes met χ_s, niet-stomataal pad zonder compensatiepunt);
   * 'vast': effectief χ_c = chi_ug_m3 op de totale R_c (oude, empirische rekenwijze);
   * 'gamma' of ontbrekend (oudere scenario's): als 'canopy' met een vaste Γ_s.
   * Bij 'canopy' blijft het stomatale pad ook bestaan als `on` uit staat (dan χ_s = 0).
   */
  mode?: 'canopy' | 'vast' | 'gamma'
  /** Vast effectief compensatiepunt [µg NH3/m³] (alleen 'vast') */
  chi_ug_m3?: number
  /** Γ_s [-] bij gammaMode 'vast' */
  gammaS: number
  /** Γ_s: 'wk2010' uit de achtergrondconcentratie en temperatuur (DEPAC) of 'vast' (gammaS) */
  gammaMode?: 'wk2010' | 'vast'
  /** Bladtemperatuur overdag [°C] */
  T_C: number
  /** Stomatale weerstand voor NH3 overdag (klassen A–C) [s/m] */
  Rs_s_m?: number
  /** Versie van deze instelling (2 = canopymodel); oudere opgeslagen bedrijven krijgen de nieuwe standaard */
  schema?: number
}

export const COMPENSATION_SCHEMA = 2

/**
 * Standaard het canopymodel met Γ_s volgens DEPAC (Wichink Kruit et al. 2010). Afgestemd (review 2026) op twee
 * gemeten grootheden tegelijk: bruto v_d ≈ 1 cm/s boven grasland en droge depositie 10–12 kg N/ha/jaar bij
 * 9 µg/m³ achtergrond. Met R_ns 80 s/m (plume.ts) geeft R_s 100 s/m en bladtemperatuur 20 °C gemiddeld over de 14
 * KNMI-windrozen v_d 0,89 cm/s en 11,7 kg N/ha/jaar (bron 2 m; binnenland 10,6–11,8, kust tot 14). Beide waarden horen bij de klassen A–C (zonnige uren, vooral
 * in het groeiseizoen): R_s ≈ 100 s/m is een typische middagwaarde voor grasland, 20 °C een typische
 * bladtemperatuur in die uren. Het zijn aannames binnen de literatuurbandbreedte, geen metingen.
 */
export const COMPENSATION_DEFAULTS: CompensationSpec = {
  on: true, mode: 'canopy', gammaMode: 'wk2010', gammaS: 416, T_C: 20, Rs_s_m: 100, chi_ug_m3: 5, schema: COMPENSATION_SCHEMA,
}

/** Opening van de huidmondjes per stabiliteitsklasse (fractie van 1/R_s) */
export const STOMATAL_OPENING: Record<Stability, number> = { A: 1, B: 1, C: 1, D: 0.5, E: 0, F: 0 }

export const GAMMA_PRESETS: { label: string; gammaS: number }[] = [
  { label: 'Heide / half-natuurlijk (mediaan 190)', gammaS: 190 },
  { label: 'Bos (gemiddeld 502)', gammaS: 502 },
  { label: 'Beheerd grasland (mediaan 416)', gammaS: 416 },
  { label: 'Grasland na bemesting (~3000)', gammaS: 3000 },
]

/** Stomataal compensatiepunt χ_s [µg/m³] */
export function compensationPoint_ug_m3(gammaS: number, T_C: number): number {
  const T = celsiusToKelvin(T_C)
  return (2.75e15 / T) * Math.exp(-1.04e4 / T) * gammaS
}

/** Γ_s volgens DEPAC (Wichink Kruit et al. 2010): 362·C_gem·4,7·e^(−0,071·T) */
export const gammaS_wk2010 = (C_ug_m3: number, T_C: number) => 362 * Math.max(C_ug_m3, 0) * 4.7 * Math.exp(-0.071 * T_C)

/** Γ_s die het canopymodel gebruikt */
export const gammaSOf = (c: CompensationSpec, C_bg_ug_m3: number) =>
  (c.gammaMode ?? 'vast') === 'wk2010' ? gammaS_wk2010(C_bg_ug_m3, c.T_C) : c.gammaS

/** Stomataal compensatiepunt χ_s [µg/m³] van deze instelling (0 als uit of bij 'vast') */
export function stomatalChi_ug_m3(c: CompensationSpec | undefined, C_bg_ug_m3: number): number {
  if (!c?.on || c.mode === 'vast') return 0
  return compensationPoint_ug_m3(gammaSOf(c, C_bg_ug_m3), c.T_C)
}

/** Gebruikt de instelling het canopymodel (stomataal pad)? */
export const isCanopy = (c?: CompensationSpec) => !!c && c.mode !== 'vast'

/**
 * Effectief compensatiepunt bij de oude rekenwijze 'vast' [µg/m³] (0 als uit). Bij het canopymodel hangt het
 * effectieve compensatiepunt af van de weerstanden: zie `canopyExchange`.
 */
export const chiC_ug_m3 = (c?: CompensationSpec) =>
  !c?.on ? 0 : c.mode === 'vast' ? Math.max(c.chi_ug_m3 ?? 0, 0) : compensationPoint_ug_m3(c.gammaS, c.T_C)

export interface CanopyExchange {
  /** Totale canopyweerstand R_c = 1/(1/R_s + 1/R_ns) [s/m] */
  Rc_s_m: number
  /** Niet-stomataal (extern blad, bodem) [s/m] */
  Rns_s_m: number
  /** Stomataal in deze klasse [s/m] (Infinity = dicht of geen stomataal pad) */
  Rs_s_m: number
  /** Stomataal compensatiepunt χ_s en effectief χ_eff = (R_c/R_s)·χ_s [µg/m³] */
  chiS_ug_m3: number
  chiEff_ug_m3: number
}

/**
 * Canopy-uitwisseling voor één stabiliteitsklasse. Zonder instelling: alleen het niet-stomatale pad, geen
 * compensatiepunt. Bij 'vast': R_c = R_ns en χ_eff = χ_c (oude rekenwijze).
 */
export function canopyExchange(c: CompensationSpec | undefined, Rns_s_m: number, stability: Stability, C_bg_ug_m3: number): CanopyExchange {
  const Rns = Math.max(Rns_s_m, 1e-6)
  if (!isCanopy(c)) {
    const chi = chiC_ug_m3(c)
    return { Rc_s_m: Rns, Rns_s_m: Rns, Rs_s_m: Infinity, chiS_ug_m3: chi, chiEff_ug_m3: chi }
  }
  const open = STOMATAL_OPENING[stability] ?? 0
  const Rs_day = Math.max(c!.Rs_s_m ?? COMPENSATION_DEFAULTS.Rs_s_m!, 1e-6)
  const gs = open / Rs_day
  const Rc = 1 / (gs + 1 / Rns)
  const chiS = stomatalChi_ug_m3(c, C_bg_ug_m3)
  return { Rc_s_m: Rc, Rns_s_m: Rns, Rs_s_m: gs > 0 ? 1 / gs : Infinity, chiS_ug_m3: chiS, chiEff_ug_m3: gs * Rc * chiS }
}

// ------------------------------------------------------------------------------------------
// Natte depositie (NHx in neerslag)
//
// F4I Stikstof Rapport P2 v15 (2025), hfst. 5:
//  - OPS-2022 (GDN-kaart RIVM, 1×1 km): gemiddeld 297 mol N/ha/jaar (≈ 4,2 kg N), min 123, max 559;
//    meetstations 2022: 226–389 mol; model en meting verschillen ±15–20 %.
//  - Fig. 5.7/5.8: gemeten natte depositie stijgt lineair met de gemeten NH3-concentratie op het
//    station (131, 444, 929). Rode lijn fig. 5.8, afgelezen: 245 + 11,1·C mol N/ha/jaar (C in µg/m³),
//    bandbreedte ongeveer −45/+30 mol. Bij 9 µg/m³: 345 mol ≈ 4,8 kg N.
// Standaard: natte depositie uit de achtergrondconcentratie via die relatie. Optioneel ook voor de
// bijdrage van de stal (extrapolatie van een regionale relatie naar hoge concentraties bij de bron):
// dan werkt de helling als een extra 'natte depositiesnelheid' op C_stal (≈ 0,06 cm/s).
// Hypothese F4I (hfst. 5.2): 25–45 % van de neerslag verdampt weer, en mogelijk een deel van het
// opgeloste ammonium; als optie (standaard 0, niet aangetoond).

export interface WetDepositionSpec {
  on: boolean
  /** 'vast' (of ontbrekend): `molN_ha_yr`; 'concentratie': intercept + helling · C */
  mode?: 'vast' | 'concentratie'
  /** Vaste natte NHx-depositie [mol N/ha/jaar] */
  molN_ha_yr: number
  /** Relatie met de concentratie: natte depositie = intercept + helling · C [mol N/ha/jaar; C in µg/m³] */
  intercept_molN_ha_yr?: number
  slope_molN_ha_yr_per_ug_m3?: number
  /** Ook de concentratie van de eigen stal laten bijdragen (alleen bij 'concentratie') */
  includePlume?: boolean
  /** Fractie die na depositie weer verdampt (hypothese) [0–1] */
  evaporation: number
}

/** Relatie natte depositie – concentratie (F4I P2, fig. 5.8, rode lijn) */
export const WET_INTERCEPT_MOLN = 245
export const WET_SLOPE_MOLN_PER_UG = 11.1

export const WET_DEFAULTS: WetDepositionSpec = {
  on: true, mode: 'concentratie', molN_ha_yr: 297,
  intercept_molN_ha_yr: WET_INTERCEPT_MOLN, slope_molN_ha_yr_per_ug_m3: WET_SLOPE_MOLN_PER_UG,
  includePlume: false, evaporation: 0,
}

export const WET_PRESETS: { label: string; molN_ha_yr: number }[] = [
  { label: 'Laag (kust, 200)', molN_ha_yr: 200 },
  { label: 'NL-gemiddeld (297)', molN_ha_yr: 297 },
  { label: 'Hoog (veehouderijgebied, 400)', molN_ha_yr: 400 },
]

const keep = (w: WetDepositionSpec) => 1 - Math.min(Math.max(w.evaporation, 0), 1)

/** Natte depositie [mol N/ha/jaar] bij concentratie C [µg/m³], na de eventuele verdamping (0 als uit) */
export function wetDeposition_molN_ha_yr(w: WetDepositionSpec | undefined, C_ug_m3 = 0): number {
  if (!w?.on) return 0
  const raw = w.mode === 'concentratie'
    ? (w.intercept_molN_ha_yr ?? WET_INTERCEPT_MOLN) + (w.slope_molN_ha_yr_per_ug_m3 ?? WET_SLOPE_MOLN_PER_UG) * Math.max(C_ug_m3, 0)
    : w.molN_ha_yr
  return Math.max(raw, 0) * keep(w)
}

/** 1 mol N/ha/jaar uitgedrukt in g NH3/m²/s */
const MOLN_HA_YR_IN_G_M2_S = 17.031 / 1e4 / (365 * 86_400)

/**
 * 'Natte depositiesnelheid' [m/s] voor de bijdrage van de stal: helling (mol N/ha/jaar per µg/m³)
 * omgerekend naar flux per concentratie. 0 tenzij 'concentratie' én includePlume.
 */
export function wetPlumeVelocity_m_s(w?: WetDepositionSpec): number {
  if (!w?.on || w.mode !== 'concentratie' || !w.includePlume) return 0
  return ((w.slope_molN_ha_yr_per_ug_m3 ?? WET_SLOPE_MOLN_PER_UG) * MOLN_HA_YR_IN_G_M2_S / 1e-6) * keep(w)
}
