/**
 * LEGACY — 1-op-1 port van het Gaussische pluimmodel
 * (Emissies_Boer_2025/Gaussian_Plumes/models/gaussian_models.py, v2.2).
 *
 * ⚠️ Bevat bewust de fouten van het origineel (zie docs/01_Evaluatie_Python_code_2025.md §3.7, §3.8):
 *   - depositieterm exp(−v_d·x/u) is dimensioneel onjuist (eenheid m)
 *   - puntbron zonder initiële spreiding; Briggs-σ's ook < 100 m
 */
import { linspace } from '../numeric'

export type Stability = 'A' | 'B' | 'C' | 'D' | 'E' | 'F'
export type PlumeModelType = 'classic' | 'reflected' | 'deposition'

export interface PlumeParams {
  n_cows: number
  /** g NH3/s per koe */
  emission_per_cow: number
  /** m/s */
  wind_speed: number
  /** m */
  source_height: number
  stability_class: Stability
  y_position: number
  z_position: number
  r_a?: number
  r_b?: number
  r_c?: number
  use_background?: boolean
  /** µg/m³ */
  background_concentration?: number
}

const SIGMA_Y: Record<Stability, [number, number, number]> = {
  A: [0.22, 0.0001, -0.5],
  B: [0.16, 0.0001, -0.5],
  C: [0.11, 0.0001, -0.5],
  D: [0.08, 0.0001, -0.5],
  E: [0.06, 0.0001, -0.5],
  F: [0.04, 0.0001, -0.5],
}

/** Briggs (open terrein) σy [m] */
export function sigmaY(x: number, s: Stability): number {
  const [a, b, c] = SIGMA_Y[s]
  return a * x * (1 + b * x) ** c
}

/** Briggs (open terrein) σz [m] */
export function sigmaZ(x: number, s: Stability): number {
  switch (s) {
    case 'A': return 0.2 * x
    case 'B': return 0.12 * x
    case 'C': return 0.08 * x * (1 + 0.0002 * x) ** -0.5
    case 'D': return 0.06 * x * (1 + 0.0015 * x) ** -0.5
    case 'E': return 0.03 * x * (1 + 0.0003 * x) ** -1
    case 'F': return 0.016 * x * (1 + 0.0003 * x) ** -1
  }
}

export const depositionVelocityLegacy = (r_a = 116, r_b = 0, r_c = 0): number => 1 / (r_a + r_b + r_c)

/** Pluimconcentratie (zonder achtergrond) [µg/m³] in één punt. Q in g/s. */
export function plumePointLegacy(
  model: PlumeModelType, x: number, y: number, z: number,
  Q: number, u: number, H: number, s: Stability, r_a = 116, r_b = 0, r_c = 0,
): number {
  const sy = Math.max(sigmaY(x, s), 1e-10)
  const sz = Math.max(sigmaZ(x, s), 1e-10)
  const base = (Q / (2 * Math.PI * u * sy * sz)) * Math.exp(-(y * y) / (2 * sy * sy))
  const direct = Math.exp(-((z - H) ** 2) / (2 * sz * sz))
  if (model === 'classic') return base * direct * 1e6
  const reflected = direct + Math.exp(-((z + H) ** 2) / (2 * sz * sz))
  if (model === 'reflected') return base * reflected * 1e6
  const lambda = depositionVelocityLegacy(r_a, r_b, r_c)
  return base * reflected * Math.exp((-lambda * x) / u) * 1e6
}

/** Concentratie incl. eventuele achtergrond [µg/m³] (= calculate_concentration) */
export function concentrationLegacy(model: PlumeModelType, x: number, y: number, z: number, p: PlumeParams): number {
  const Q = p.n_cows * p.emission_per_cow
  const c = plumePointLegacy(model, x, y, z, Q, p.wind_speed, p.source_height, p.stability_class, p.r_a ?? 116, p.r_b ?? 0, p.r_c ?? 0)
  return p.use_background ? c + (p.background_concentration ?? 5.0) : c
}

/** Concentratie langs de x-as op meerdere hoogtes (= calculate_line_data) */
export function lineDataLegacy(
  model: PlumeModelType, p: PlumeParams, xRange: [number, number] = [50, 2000], zHeights = [0, 1, 3], n = 500,
): { x: number[]; byHeight: Record<number, number[]> } {
  const x = linspace(xRange[0], xRange[1], n)
  const byHeight: Record<number, number[]> = {}
  for (const z of zHeights) byHeight[z] = x.map((xi) => concentrationLegacy(model, xi, p.y_position, z, p))
  return { x, byHeight }
}

/** 2D-heatmap in het xz- of xy-vlak (= calculate_heatmap_data); c[j][i] met j = rij (z of y), i = kolom (x) */
export function heatmapLegacy(
  model: PlumeModelType, p: PlumeParams, plane: 'xz' | 'xy',
  xRange: [number, number] = [0, 1000], zRange: [number, number] = [0, 200], yRange: [number, number] = [-200, 200],
  resolution = 200,
): { x: number[]; v: number[]; c: number[][] } {
  const x = linspace(xRange[0], xRange[1], resolution)
  const v = plane === 'xz' ? linspace(zRange[0], zRange[1], resolution) : linspace(yRange[0], yRange[1], resolution)
  const c = v.map((vj) =>
    x.map((xi) => (plane === 'xz' ? concentrationLegacy(model, xi, p.y_position, vj, p) : concentrationLegacy(model, xi, vj, p.z_position, p))),
  )
  return { x, v, c }
}

/** Depositieflux op z = 0 [g/m²/s] (= calculate_deposition_flux); flux[j][i] met j = y, i = x */
export function depositionFluxLegacy(
  p: PlumeParams, xRange: [number, number] = [50, 1000], yRange: [number, number] = [-200, 200], resolution = 100,
): { x: number[]; y: number[]; flux: number[][]; flux_kg_ha_yr: number[][]; vd: number } {
  if ((p.r_a ?? 116) === 0) throw new Error('Depositie parameters moeten > 0 zijn voor flux berekening')
  const x = linspace(xRange[0], xRange[1], resolution)
  const y = linspace(yRange[0], yRange[1], resolution)
  const vd = depositionVelocityLegacy(p.r_a, p.r_b, p.r_c)
  const flux = y.map((yj) => x.map((xi) => (vd * concentrationLegacy('deposition', xi, yj, 0, p)) / 1e6))
  return { x, y, flux, flux_kg_ha_yr: flux.map((r) => r.map((f) => f * 3600 * 24 * 365 * 10)), vd }
}

export function emissionInfoLegacy(p: PlumeParams) {
  const total = p.n_cows * p.emission_per_cow
  return {
    total_emission_gs: total,
    yearly_emission_kg: (total * 3600 * 24 * 365) / 1000,
    emission_per_cow_yearly_kg: (p.emission_per_cow * 3600 * 24 * 365) / 1000,
  }
}
