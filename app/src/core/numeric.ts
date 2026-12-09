/** Numerieke hulpfuncties met NumPy-semantiek. */

/** np.linspace(start, stop, n) */
export function linspace(start: number, stop: number, n: number): number[] {
  if (n === 1) return [start]
  const step = (stop - start) / (n - 1)
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? stop : start + i * step))
}

/** np.interp(x, xp, fp): lineaire interpolatie, buiten bereik geklemd op de randwaarden. xp oplopend. */
export function interp(x: number, xp: ArrayLike<number>, fp: ArrayLike<number>): number {
  const n = xp.length
  if (x <= xp[0]) return fp[0]
  if (x >= xp[n - 1]) return fp[n - 1]
  let lo = 0
  let hi = n - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (xp[mid] <= x) lo = mid
    else hi = mid
  }
  const t = (x - xp[lo]) / (xp[hi] - xp[lo])
  return fp[lo] + t * (fp[hi] - fp[lo])
}

/** np.trapezoid(y, x) */
export function trapezoid(y: ArrayLike<number>, x: ArrayLike<number>): number {
  let s = 0
  for (let i = 1; i < y.length; i++) s += 0.5 * (y[i] + y[i - 1]) * (x[i] - x[i - 1])
  return s
}

/** RMS-norm zoals scipy (`norm(x) / sqrt(n)`) */
export function rmsNorm(x: ArrayLike<number>): number {
  let s = 0
  for (let i = 0; i < x.length; i++) s += x[i] * x[i]
  return Math.sqrt(s / x.length)
}

/** Foutfunctie erf(x), Abramowitz & Stegun 7.1.26 (absolute fout < 1.5e-7). */
export function erf(x: number): number {
  const s = x < 0 ? -1 : 1
  const a = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * a)
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a)
  return s * y
}
