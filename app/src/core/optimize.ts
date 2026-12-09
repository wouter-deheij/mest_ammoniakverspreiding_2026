/**
 * Kleine optimalisatieroutines voor de kalibratie (zonder afhankelijkheden).
 */

export interface NelderMeadResult {
  x: number[]
  f: number
  iterations: number
  evaluations: number
  converged: boolean
}

/**
 * Nelder–Mead-simplex (Lagarias et al. 1998, standaardcoëfficiënten). Onbegrensd: begrenzen doe je
 * met een transformatie van de parameters (zie calibration.ts).
 */
export function nelderMead(
  f: (x: number[]) => number,
  x0: number[],
  opts: { step?: number | number[]; maxIter?: number; tolF?: number; tolX?: number; onIter?: (it: number, fBest: number) => void } = {},
): NelderMeadResult {
  const n = x0.length
  const maxIter = opts.maxIter ?? 200 * n
  const tolF = opts.tolF ?? 1e-8
  const tolX = opts.tolX ?? 1e-6
  const step = (i: number) => (Array.isArray(opts.step) ? opts.step[i] : opts.step ?? 0.5)
  let evals = 0
  const F = (x: number[]) => { evals++; const v = f(x); return Number.isFinite(v) ? v : Infinity }

  let simplex: { x: number[]; f: number }[] = [{ x: [...x0], f: F(x0) }]
  for (let i = 0; i < n; i++) {
    const x = [...x0]
    x[i] += step(i)
    simplex.push({ x, f: F(x) })
  }
  const comb = (a: number[], b: number[], t: number) => a.map((ai, k) => ai + t * (b[k] - ai))

  let it = 0
  let converged = false
  for (; it < maxIter; it++) {
    simplex.sort((a, b) => a.f - b.f)
    opts.onIter?.(it, simplex[0].f)
    const fSpread = Math.abs(simplex[n].f - simplex[0].f)
    const xSpread = Math.max(...simplex.slice(1).map((s) => Math.max(...s.x.map((v, k) => Math.abs(v - simplex[0].x[k])))))
    if (fSpread <= tolF * (1 + Math.abs(simplex[0].f)) && xSpread <= tolX) { converged = true; break }

    const centroid = Array.from({ length: n }, (_, k) => simplex.slice(0, n).reduce((s, p) => s + p.x[k], 0) / n)
    const worst = simplex[n]
    const xr = comb(centroid, worst.x, -1)
    const fr = F(xr)
    if (fr < simplex[0].f) {
      const xe = comb(centroid, worst.x, -2)
      const fe = F(xe)
      simplex[n] = fe < fr ? { x: xe, f: fe } : { x: xr, f: fr }
    } else if (fr < simplex[n - 1].f) {
      simplex[n] = { x: xr, f: fr }
    } else {
      const outside = fr < worst.f
      const xc = comb(centroid, outside ? xr : worst.x, 0.5)
      const fc = F(xc)
      if (fc < (outside ? fr : worst.f)) {
        simplex[n] = { x: xc, f: fc }
      } else {
        const best = simplex[0]
        simplex = simplex.map((s, i) => (i === 0 ? s : (() => { const x = comb(best.x, s.x, 0.5); return { x, f: F(x) } })()))
      }
    }
  }
  simplex.sort((a, b) => a.f - b.f)
  return { x: simplex[0].x, f: simplex[0].f, iterations: it, evaluations: evals, converged }
}

/** Gulden-snedezoeken van een unimodale functie op [a, b]. */
export function goldenSection(f: (x: number) => number, a: number, b: number, tol = 1e-5, maxIter = 100): { x: number; f: number } {
  const g = (Math.sqrt(5) - 1) / 2
  let c = b - g * (b - a)
  let d = a + g * (b - a)
  let fc = f(c)
  let fd = f(d)
  for (let i = 0; i < maxIter && Math.abs(b - a) > tol * (Math.abs(c) + Math.abs(d) + 1e-12); i++) {
    if (fc < fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = f(c) } else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = f(d) }
  }
  return fc < fd ? { x: c, f: fc } : { x: d, f: fd }
}
