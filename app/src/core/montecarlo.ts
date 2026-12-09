/**
 * Monte Carlo-onzekerheidsanalyse (generiek).
 *
 * Opzet zoals Gaussian_Plumes/models/monte_carlo.py (2025): parameters uit (afgeknotte) normale
 * verdelingen, per simulatie een uitvoervector, en per uitvoerpunt de percentielen
 * 2.5 / 16 / 50 / 84 / 97.5 (≈ ±2σ en ±1σ) plus gemiddelde en standaarddeviatie.
 * Uitbreidingen: reproduceerbare seed en willekeurige parameters (niet alleen emissie en wind).
 */
import { createRng, truncatedNormal } from './inputs'

export interface ParamDist {
  mean: number
  std: number
  lower?: number
  upper?: number
}

export interface McBands {
  mean: number[]
  std: number[]
  p2_5: number[]
  p16: number[]
  p50: number[]
  p84: number[]
  p97_5: number[]
}

export interface McResult<K extends string> {
  n: number
  samples: Record<K, number[]>
  /** Ruwe uitvoer [simulatie][punt] */
  outputs: number[][]
  bands: McBands
}

function percentile(sorted: number[], p: number): number {
  // lineaire interpolatie, zelfde als numpy.percentile (default)
  const idx = (p / 100) * (sorted.length - 1)
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo)
}

export function bandsFrom(outputs: number[][]): McBands {
  const nPts = outputs[0]?.length ?? 0
  const b: McBands = { mean: [], std: [], p2_5: [], p16: [], p50: [], p84: [], p97_5: [] }
  for (let j = 0; j < nPts; j++) {
    const col = outputs.map((o) => o[j]).sort((a, c) => a - c)
    const m = col.reduce((s, v) => s + v, 0) / col.length
    b.mean.push(m)
    b.std.push(Math.sqrt(col.reduce((s, v) => s + (v - m) ** 2, 0) / col.length))
    b.p2_5.push(percentile(col, 2.5))
    b.p16.push(percentile(col, 16))
    b.p50.push(percentile(col, 50))
    b.p84.push(percentile(col, 84))
    b.p97_5.push(percentile(col, 97.5))
  }
  return b
}

/**
 * Voer `n` simulaties uit. `model` krijgt per simulatie een set parameterwaarden en geeft een uitvoervector.
 */
export function runMonteCarlo<K extends string>(
  dists: Record<K, ParamDist>,
  n: number,
  model: (p: Record<K, number>) => number[],
  seed = 42,
): McResult<K> {
  const rng = createRng(seed)
  const keys = Object.keys(dists) as K[]
  const samples = Object.fromEntries(keys.map((k) => [k, [] as number[]])) as Record<K, number[]>
  const outputs: number[][] = []
  for (let i = 0; i < n; i++) {
    const p = {} as Record<K, number>
    for (const k of keys) {
      const d = dists[k]
      p[k] = truncatedNormal(rng, d.mean, d.std, d.lower ?? -Infinity, d.upper ?? Infinity)
      samples[k].push(p[k])
    }
    outputs.push(model(p))
  }
  return { n, samples, outputs, bands: bandsFrom(outputs) }
}
