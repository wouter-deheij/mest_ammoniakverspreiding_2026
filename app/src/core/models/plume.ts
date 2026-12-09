/**
 * Pluimmodel 2026 — Gaussische pluim met grondreflectie, virtuele bron (stal als volumebron),
 * afname van de pluim door depositie en depositieflux in mol N/ha/jaar.
 *
 * Correcties ten opzichte van de legacy-versie (docs/01_Evaluatie §3.7–3.8):
 *  - Depositie onttrekt NH₃ aan de pluim (1976 - Overcamp; 1982 - Hanna, Briggs & Hosker), met v = v_d (+ v_nat als de
 *    natte depositie ook voor de stal aan staat):
 *      Q(x) = Q0 · exp[ −√(2/π) · (v/u) · ∫₀ˣ exp(−H²/(2σz²)) / σz dx' ]
 *    Dit is exact massabehoudend: Q(x) + gedeponeerd(0..x) = Q0.
 *  - Virtuele bron: σy(0) = W/4.3 en σz(0) = H_gebouw/2.15 (stal als volumebron);
 *    de Briggs-σ's worden geëvalueerd op x + x_virtueel.
 *  - Depositiesnelheid v_d = 1/(R_a + R_b + R_c); R_c = huidmondjes ‖ niet-stomataal pad (canopymodel,
 *    deposition.ts), met het compensatiepunt alleen op het achtergronddeel.
 *
 * Jaargemiddelde over windroos × stabiliteit: meteo.ts (AnnualPlume).
 */
import { sigmaY, sigmaZ, type Stability } from '../legacy/plume'
import { depacRc, RC_DEFAULTS, stabilityResistances, windProfileRatio, type RcSpec } from './resistances'
import { flux_gNH3_per_m2_s_to_molN_per_ha_year } from '../units'
import { canopyExchange, COMPENSATION_DEFAULTS, WET_DEFAULTS, wetDeposition_molN_ha_yr, wetPlumeVelocity_m_s, type CompensationSpec, type WetDepositionSpec } from './deposition'

export type { Stability }

export interface PlumeConfig2026 {
  /** Bronsterkte [g NH3/s] */
  Q_g_s: number
  /** Windsnelheid op bronhoogte [m/s] */
  u_m_s: number
  /** Effectieve bronhoogte [m] */
  H_m: number
  stability: Stability
  /** Breedte en hoogte van de stal (voor initiële spreiding) [m] */
  buildingWidth_m: number
  buildingHeight_m: number
  /** Weerstanden [s/m]; Ra en Rb alleen gebruikt bij resistances = 'vast' */
  Ra_s_m: number
  Rb_s_m: number
  /** Vaste R_c [s/m]: bij het canopymodel het niet-stomatale pad (extern blad, bodem), anders de totale R_c */
  Rc_s_m: number
  /**
   * 'stabiliteit' (standaard): Ra (4 m) en Rb uit de wind op bronhoogte en de stabiliteitsklasse, zoals
   * OPS (resistances.ts). 'vast': de ingevoerde Ra en Rb.
   */
  resistances?: 'vast' | 'stabiliteit'
  /** 'vast' (standaard): de ingevoerde Rc. 'depac': Rc uit landgebruik en luchtvochtigheid (resistances.ts) */
  rcMode?: 'vast' | 'depac'
  rc?: RcSpec
  /** Depositie onttrekken aan de pluim (sleutelnaam behouden voor bewaarde scenario's) */
  depletion: boolean
  /** Achtergrondconcentratie [µg/m³] */
  background_ug_m3: number
  /** Compensatiepunt van de vegetatie (alleen van invloed op het achtergronddeel) */
  compensation?: CompensationSpec
  /** Natte depositie uit de achtergrond (neerslag); ontbreekt = niet meegenomen */
  wet?: WetDepositionSpec
}

export const PLUME_DEFAULTS_2026: PlumeConfig2026 = {
  Q_g_s: 120 * 0.00038,
  u_m_s: 5,
  H_m: 2,
  stability: 'D',
  buildingWidth_m: 40,
  buildingHeight_m: 8,
  Ra_s_m: 116,
  Rb_s_m: 10,
  // Niet-stomataal pad (extern blad, bodem) 80 s/m; met de huidmondjes (canopymodel, deposition.ts: R_s 100 s/m
  // in klasse A–C, half in D, dicht in E–F) en Ra/Rb uit wind en stabiliteit, gemiddeld over de 14 KNMI-windrozen
  // (2021–2025, Turner-indeling, bron 2 m): bruto v_d 0,89 cm/s (binnenland 0,81–0,89, kust tot 1,1), binnen de gemeten
  // 0,85–1,2 cm/s boven grasland (Haarweg, Wichink Kruit 2010: ~1 cm/s, Rc 50–175 s/m; Gallagher 2002;
  // Schrader & Brümmer 2014), en bij 9 µg/m³ droog 11,7 kg N/ha/jaar (binnenland 10,6–11,8; doel 10–12).
  // Zie docs/05 (review) en docs/literatuur 2026, §3.
  Rc_s_m: 80,
  resistances: 'stabiliteit',
  depletion: true,
  // NH3-achtergrond in agrarisch gebied: 9 µg/m³ (F4I-rapport 2024: agrarisch 8, bandbreedte 6–11;
  // melkveegebied Friesland 9–12). Met het canopymodel: droog ≈ 11–12 kg N/ha/jaar.
  background_ug_m3: 9,
  compensation: COMPENSATION_DEFAULTS,
  wet: WET_DEFAULTS,
}

/** Ra en Rb die de pluim gebruikt: vast of uit wind en stabiliteit */
export function effectiveResistances(c: Pick<PlumeConfig2026, 'Ra_s_m' | 'Rb_s_m' | 'Rc_s_m' | 'resistances' | 'rcMode' | 'rc' | 'u_m_s' | 'H_m' | 'stability'>): { Ra_s_m: number; Rb_s_m: number; Rc_s_m: number; ustar_m_s?: number } {
  const vastAB = (c.resistances ?? 'vast') === 'vast'
  const depac = c.rcMode === 'depac'
  if (vastAB && !depac) return { Ra_s_m: c.Ra_s_m, Rb_s_m: c.Rb_s_m, Rc_s_m: c.Rc_s_m }
  const r = stabilityResistances(c.u_m_s, c.H_m, c.stability, Z0_RURAL_M)
  return {
    Ra_s_m: vastAB ? c.Ra_s_m : r.Ra_s_m,
    Rb_s_m: vastAB ? c.Rb_s_m : r.Rb_s_m,
    Rc_s_m: depac ? depacRc(c.rc ?? RC_DEFAULTS, r.ustar_m_s).Rc_s_m : c.Rc_s_m,
    ustar_m_s: r.ustar_m_s,
  }
}

/** Depositiesnelheid [m/s] = 1/(R_a + R_b + R_c), met R_c inclusief het stomatale pad bij het canopymodel */
export const depositionVelocity_m_s = (c: Pick<PlumeConfig2026, 'Ra_s_m' | 'Rb_s_m' | 'Rc_s_m'> & Partial<Pick<PlumeConfig2026, 'resistances' | 'rcMode' | 'rc' | 'u_m_s' | 'H_m' | 'stability' | 'compensation' | 'background_ug_m3'>>): number => {
  const r = c.resistances === 'stabiliteit' || c.rcMode === 'depac' ? effectiveResistances(c as PlumeConfig2026) : c
  const Rc = canopyExchange(c.compensation, r.Rc_s_m, c.stability ?? 'D', c.background_ug_m3 ?? 0).Rc_s_m
  return 1 / (r.Ra_s_m + r.Rb_s_m + Rc)
}

/** Zoek x zodat f(x) = target (f monotoon stijgend, f(0) = 0). */
function invertMonotone(f: (x: number) => number, target: number): number {
  if (target <= 0) return 0
  let hi = 1
  while (f(hi) < target && hi < 1e7) hi *= 2
  let lo = 0
  for (let i = 0; i < 80; i++) {
    const mid = 0.5 * (lo + hi)
    if (f(mid) < target) lo = mid
    else hi = mid
  }
  return 0.5 * (lo + hi)
}

/**
 * Voorbereid pluimmodel: virtuele bronafstanden en de tabel 'fractie nog in de lucht' worden één keer berekend,
 * daarna is `concentration()` goedkoop (geschikt voor kaarten).
 */
export class Plume2026 {
  readonly c: PlumeConfig2026
  readonly vd_m_s: number
  /** Gebruikte Ra en Rb [s/m] (en u* bij 'stabiliteit') */
  readonly Ra_s_m: number
  readonly Rb_s_m: number
  /** Totale R_c (huidmondjes ‖ niet-stomataal) [s/m] */
  readonly Rc_s_m: number
  /** Niet-stomataal en stomataal pad [s/m] (Infinity = dicht of niet gemodelleerd) */
  readonly Rns_s_m: number
  readonly Rs_s_m: number
  /** Stomataal en effectief compensatiepunt [µg/m³]: F_achtergrond = v_d·(C − χ_eff) */
  readonly chiS_ug_m3: number
  readonly chiEff_ug_m3: number
  readonly ustar_m_s?: number
  readonly xVy: number
  readonly xVz: number
  private readonly depX: Float64Array
  private readonly depF: Float64Array

  constructor(c: PlumeConfig2026, xMax_m = 20_000) {
    this.c = c
    const r = effectiveResistances(c)
    this.Ra_s_m = r.Ra_s_m
    this.Rb_s_m = r.Rb_s_m
    const cx = canopyExchange(c.compensation, r.Rc_s_m, c.stability, c.background_ug_m3)
    this.Rc_s_m = cx.Rc_s_m
    this.Rns_s_m = cx.Rns_s_m
    this.Rs_s_m = cx.Rs_s_m
    this.chiS_ug_m3 = cx.chiS_ug_m3
    this.chiEff_ug_m3 = cx.chiEff_ug_m3
    this.ustar_m_s = r.ustar_m_s
    this.vd_m_s = 1 / (r.Ra_s_m + r.Rb_s_m + cx.Rc_s_m)
    this.xVy = invertMonotone((x) => sigmaY(x, c.stability), c.buildingWidth_m / 4.3)
    this.xVz = invertMonotone((x) => sigmaZ(x, c.stability), c.buildingHeight_m / 2.15)

    // tabel fractie nog in de lucht op een geometrisch grid (fijn dichtbij de bron)
    const n = 4000
    this.depX = new Float64Array(n)
    this.depF = new Float64Array(n)
    const x0 = 0.01
    const ratio = (xMax_m / x0) ** (1 / (n - 2))
    for (let i = 1; i < n; i++) this.depX[i] = x0 * ratio ** (i - 1)
    this.depF[0] = 1
    // afvoer uit de pluim: droog plus nat als dat voor de stal aan staat (zelfde flux als depositionFlux_g_m2_s),
    // zodat in de lucht + gedeponeerd = Q blijft
    const vRemoval = this.vd_m_s + wetPlumeVelocity_m_s(c.wet)
    if (!c.depletion || vRemoval === 0) {
      this.depF.fill(1)
    } else {
      const k = Math.sqrt(2 / Math.PI) * (vRemoval / c.u_m_s)
      const g = (x: number) => {
        const sz = this.sz(x)
        return Math.exp(-(c.H_m * c.H_m) / (2 * sz * sz)) / sz
      }
      let integral = 0
      let gPrev = g(0)
      for (let i = 1; i < n; i++) {
        const gi = g(this.depX[i])
        integral += 0.5 * (gi + gPrev) * (this.depX[i] - this.depX[i - 1])
        gPrev = gi
        this.depF[i] = Math.exp(-k * integral)
      }
    }
  }

  sy(x: number): number { return sigmaY(x + this.xVy, this.c.stability) }
  sz(x: number): number { return sigmaZ(x + this.xVz, this.c.stability) }

  /** Fractie van de bronsterkte die nog in de lucht is op afstand x [-] */
  airborneFraction(x: number): number {
    if (x <= 0) return 1
    const X = this.depX
    if (x >= X[X.length - 1]) return this.depF[X.length - 1]
    let lo = 0
    let hi = X.length - 1
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1
      if (X[m] <= x) lo = m
      else hi = m
    }
    const t = (x - X[lo]) / (X[hi] - X[lo])
    return this.depF[lo] + t * (this.depF[hi] - this.depF[lo])
  }

  /** Pluimbijdrage [g/m³] (zonder achtergrond); x benedenwinds, y dwarswinds, z hoogte. */
  concentration_g_m3(x: number, y: number, z: number): number {
    if (x <= 0) return 0
    const { Q_g_s, u_m_s: u, H_m: H } = this.c
    const sy = this.sy(x)
    const sz = this.sz(x)
    const Q = Q_g_s * this.airborneFraction(x)
    return (Q / (2 * Math.PI * u * sy * sz)) * Math.exp(-(y * y) / (2 * sy * sy)) *
      (Math.exp(-((z - H) ** 2) / (2 * sz * sz)) + Math.exp(-((z + H) ** 2) / (2 * sz * sz)))
  }

  /** Concentratie [µg/m³], standaard incl. achtergrond */
  concentration_ug_m3(x: number, y: number, z: number, withBackground = true): number {
    return this.concentration_g_m3(x, y, z) * 1e6 + (withBackground ? this.c.background_ug_m3 : 0)
  }

  /** Depositieflux van de stal [g NH3/m²/s]: droog v_d·C, plus nat als dat voor de stal aan staat */
  depositionFlux_g_m2_s(x: number, y: number): number {
    return (this.vd_m_s + wetPlumeVelocity_m_s(this.c.wet)) * this.concentration_g_m3(x, y, 0)
  }

  /**
   * Droge depositie door de achtergrondconcentratie [mol N/ha/jaar] = v_d·(C_achtergrond − χ_eff), met
   * χ_eff = (R_c/R_s)·χ_s uit het canopymodel. Zonder compensatiepunt een bovengrens; met kan het negatief zijn.
   */
  get backgroundDryDeposition_molN_ha_yr(): number {
    return flux_gNH3_per_m2_s_to_molN_per_ha_year(this.vd_m_s * (this.c.background_ug_m3 - this.chiEff_ug_m3) * 1e-6)
  }

  /** Natte depositie uit de achtergrond [mol N/ha/jaar] */
  get wetDeposition_molN_ha_yr(): number {
    return wetDeposition_molN_ha_yr(this.c.wet, this.c.background_ug_m3)
  }

  /** Achtergronddepositie [mol N/ha/jaar] = droog + nat */
  get backgroundDeposition_molN_ha_yr(): number {
    return this.backgroundDryDeposition_molN_ha_yr + this.wetDeposition_molN_ha_yr
  }

  /** Depositie van de stal [mol N/ha/jaar] bij continu deze meteo (droog; nat als aan); optioneel plus achtergrond (droog + nat) */
  deposition_molN_ha_yr(x: number, y: number, withBackground = false): number {
    return flux_gNH3_per_m2_s_to_molN_per_ha_year(this.depositionFlux_g_m2_s(x, y)) +
      (withBackground ? this.backgroundDeposition_molN_ha_yr : 0)
  }
}

/** Ruwheidslengte landelijk gebied met erven en bomenrijen [m] */
export const Z0_RURAL_M = 0.1

/**
 * Wind op 10 m → hoogte z (minimaal 1 m). Standaard neutraal (logaritmisch profiel); met een stabiliteitsklasse
 * het Monin–Obukhov-profiel dat ook voor u* en R_a wordt gebruikt (resistances.ts).
 */
export const windAtHeight = (u10: number, z: number, z0 = Z0_RURAL_M, k: Stability = 'D') => u10 * windProfileRatio(z, 10, k, z0)

export interface PlumeWind {
  /** Rekenkundig en harmonisch gemiddelde van de daggemiddelde wind op 10 m [m/s] */
  u10_mean: number
  u10_harmonic: number
  /** Wind voor de pluim op bronhoogte [m/s] en die hoogte [m] */
  u_m_s: number
  z_m: number
}

/**
 * Windsnelheid voor de pluim uit KNMI-dagwaarden (FG, 10 m). De concentratie schaalt met 1/u, dus het
 * gemiddelde over de periode gebruikt het harmonische gemiddelde (dagen < 0,5 m/s tellen als 0,5 m/s).
 */
export function plumeWindFromSeries(wind10: number[], z_m: number): PlumeWind | null {
  const u = wind10.filter((x) => Number.isFinite(x))
  if (!u.length) return null
  const uz = u.map((x) => Math.max(windAtHeight(x, z_m), 0.5))
  return {
    u10_mean: u.reduce((q, x) => q + x, 0) / u.length,
    u10_harmonic: u.length / u.reduce((q, x) => q + 1 / Math.max(x, 0.5), 0),
    u_m_s: uz.length / uz.reduce((q, x) => q + 1 / x, 0),
    z_m,
  }
}
