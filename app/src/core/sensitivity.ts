/**
 * Gevoeligheidsanalyse volgens Morris (1991), met de μ* van Campolongo et al. (2007).
 *
 * Elk van de r trajecten start op een willekeurig punt van een raster met p niveaus in [0,1]^k en
 * verandert de parameters één voor één (in willekeurige volgorde) met Δ = p/(2(p−1)).
 * Elementair effect EE_i = (f(x + Δe_i) − f(x)) / Δ, in uitvoereenheden per volledige
 * parameterrange. Per parameter:
 *   μ  = gemiddelde EE (richting), μ* = gemiddelde |EE| (belang), σ = spreiding (niet-lineair/interactie).
 * Kosten: r·(k+1) modelevaluaties.
 */
import { createRng } from './inputs'

export interface MorrisParam {
  key: string
  label: string
  low: number
  high: number
}

export interface MorrisEffect {
  key: string
  label: string
  low: number
  high: number
  mu: number
  muStar: number
  sigma: number
}

export interface MorrisResult {
  effects: MorrisEffect[]
  nEvaluations: number
  /** Uitvoer in het startpunt van elk traject (indruk van de spreiding) */
  baseOutputs: number[]
}

export function morris(
  params: MorrisParam[],
  f: (x: Record<string, number>) => number,
  opts: { r?: number; levels?: number; seed?: number } = {},
): MorrisResult {
  const k = params.length
  const r = opts.r ?? 20
  const p = opts.levels ?? 4
  const rng = createRng(opts.seed ?? 1)
  const delta = p / (2 * (p - 1))
  // startniveaus waarbij x + Δ nog in [0,1] blijft
  const startLevels = Array.from({ length: p }, (_, i) => i / (p - 1)).filter((v) => v + delta <= 1 + 1e-12)
  const ee: number[][] = params.map(() => [])
  const baseOutputs: number[] = []
  const toX = (u: number[]) => Object.fromEntries(params.map((q, i) => [q.key, q.low + u[i] * (q.high - q.low)]))
  let nEval = 0

  for (let t = 0; t < r; t++) {
    const u = params.map(() => startLevels[Math.floor(rng() * startLevels.length)])
    // willekeurige richting (+Δ of −Δ): start dan bovenaan
    const dir = params.map(() => (rng() < 0.5 ? 1 : -1))
    for (let i = 0; i < k; i++) if (dir[i] < 0) u[i] += delta
    const order = params.map((_, i) => i)
    for (let i = k - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]]
    }
    let y = f(toX(u))
    nEval++
    baseOutputs.push(y)
    for (const i of order) {
      u[i] += dir[i] * delta
      const y2 = f(toX(u))
      nEval++
      ee[i].push((dir[i] * (y2 - y)) / delta)
      y = y2
    }
  }

  const effects = params.map((q, i) => {
    const e = ee[i]
    const mu = e.reduce((a, b) => a + b, 0) / e.length
    const muStar = e.reduce((a, b) => a + Math.abs(b), 0) / e.length
    const sigma = Math.sqrt(e.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(e.length - 1, 1))
    return { key: q.key, label: q.label, low: q.low, high: q.high, mu, muStar, sigma }
  })
  return { effects, nEvaluations: nEval, baseOutputs }
}
