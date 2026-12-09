/**
 * Depositie-integraal over een gebied: rechthoek of cirkel (bijv. grasland rond de boerderij of
 * een stuk Natura 2000-habitat).
 *  - Rechthoek: middelpuntregel op een n×n-grid.
 *  - Cirkel: middelpuntregel in poolcoördinaten rond het middelpunt (dA = r·dr·dφ), zodat het
 *    oppervlak exact π·R² is en een cirkel rond de stal de piek bij de bron goed meeneemt.
 * De depositie is overal eindig (virtuele bron), dus ook een gebied over de stal zelf gaat goed.
 */
import { MW, molN_to_kgN } from '../units'

export interface AreaShape {
  /** 'rect' (standaard) of 'circle' */
  kind?: 'rect' | 'circle'
  /** Middelpunt [m] (bij de jaargemiddelde pluim x = oost, y = noord; bij één weersituatie x = benedenwinds) */
  cx_m: number
  cy_m: number
  /** Rechthoek [m] */
  width_m: number
  height_m: number
  /** Cirkel [m] */
  radius_m?: number
}
/** @deprecated gebruik AreaShape */
export type Rect = AreaShape

export interface AreaDeposition {
  area_ha: number
  /** Totaal over het gebied [mol N/jaar], [kg N/jaar] en [kg NH3/jaar] */
  total_molN_yr: number
  total_kgN_yr: number
  total_kgNH3_yr: number
  /** Gemiddelde en maximum [mol N/ha/jaar] */
  mean_molN_ha_yr: number
  max_molN_ha_yr: number
  /** Totaal als fractie van de emissie (alleen voor de bijdrage van de stal) */
  fractionOfEmission?: number
  /** Emissie van de stal [mol N/jaar] (als opgegeven) */
  emission_molN_yr?: number
}

export const areaOf_ha = (a: AreaShape) =>
  a.kind === 'circle' ? (Math.PI * (a.radius_m ?? 0) ** 2) / 10_000 : (a.width_m * a.height_m) / 10_000

/**
 * @param dep depositie [mol N/ha/jaar] op (x, y)
 * @param emission_molN_yr emissie van de stal [mol N/jaar] voor de fractie (optioneel)
 */
export function depositionOverArea(dep: (x: number, y: number) => number, a: AreaShape, n = 60, emission_molN_yr?: number): AreaDeposition {
  let mean = 0
  let mx = 0
  if (a.kind === 'circle') {
    const R = Math.max(a.radius_m ?? 0, 0)
    const nr = n
    const nphi = Math.max(2 * n, 72)
    let s = 0
    for (let i = 0; i < nr; i++) {
      const r = ((i + 0.5) * R) / nr
      for (let j = 0; j < nphi; j++) {
        const phi = ((j + 0.5) * 2 * Math.PI) / nphi
        const v = dep(a.cx_m + r * Math.sin(phi), a.cy_m + r * Math.cos(phi))
        s += v * r
        if (v > mx) mx = v
      }
    }
    // ∫∫ v r dr dφ / (π R²)
    mean = R > 0 ? (s * (R / nr) * ((2 * Math.PI) / nphi)) / (Math.PI * R * R) : 0
  } else {
    const dx = a.width_m / n
    const dy = a.height_m / n
    let s = 0
    for (let i = 0; i < n; i++) {
      const x = a.cx_m - a.width_m / 2 + (i + 0.5) * dx
      for (let j = 0; j < n; j++) {
        const v = dep(x, a.cy_m - a.height_m / 2 + (j + 0.5) * dy)
        s += v
        if (v > mx) mx = v
      }
    }
    mean = n > 0 ? s / (n * n) : 0
  }
  const area_ha = areaOf_ha(a)
  const total = mean * area_ha
  const kgN = molN_to_kgN(total)
  return {
    area_ha,
    total_molN_yr: total,
    total_kgN_yr: kgN,
    total_kgNH3_yr: (kgN * MW.NH3) / MW.N,
    mean_molN_ha_yr: mean,
    max_molN_ha_yr: mx,
    fractionOfEmission: emission_molN_yr && emission_molN_yr > 0 ? total / emission_molN_yr : undefined,
    emission_molN_yr: emission_molN_yr && emission_molN_yr > 0 ? emission_molN_yr : undefined,
  }
}

/** @deprecated gebruik depositionOverArea */
export const depositionOverRect = depositionOverArea

/** Emissie [g NH3/s] → [mol N/jaar] */
export const emission_gNH3_s_to_molN_yr = (Q_g_s: number) => (Q_g_s / MW.NH3) * 365 * 86_400
