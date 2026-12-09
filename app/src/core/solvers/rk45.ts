/**
 * Expliciete Runge-Kutta 5(4) (Dormand-Prince) met adaptieve stap en dichte uitvoer.
 *
 * Bewust een getrouwe kopie van het algoritme in `scipy.integrate.solve_ivp(method='RK45')`
 * (initiële stapkeuze, foutnorm, stapgroottecontrole, 4e-orde interpolant), zodat de
 * TypeScript-uitkomsten binnen numerieke ruis gelijk zijn aan de Python-referentie.
 */
import { rmsNorm } from '../numeric'

export type OdeFn = (t: number, y: Float64Array) => ArrayLike<number>

export interface SolveOptions {
  /** Tijdstippen waarop de oplossing wordt teruggegeven (oplopend, binnen tSpan). */
  tEval?: ArrayLike<number>
  rtol?: number
  atol?: number
  maxStep?: number
  /** Veiligheidsgrens op het aantal stappen. */
  maxSteps?: number
}

export interface SolveResult {
  success: boolean
  message: string
  t: number[]
  /** y[i][k]: component i op tijdstip k (zelfde vorm als scipy `sol.y`). */
  y: number[][]
  nfev: number
  nsteps: number
}

// Dormand-Prince tableau (scipy RK45)
const C = [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1]
const A = [
  [],
  [1 / 5],
  [3 / 40, 9 / 40],
  [44 / 45, -56 / 15, 32 / 9],
  [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
]
const B = [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84]
const E = [-71 / 57600, 0, 71 / 16695, -71 / 1920, 17253 / 339200, -22 / 525, 1 / 40]
const P = [
  [1, -8048581381 / 2820520608, 8663915743 / 2820520608, -12715105075 / 11282082432],
  [0, 0, 0, 0],
  [0, 131558114200 / 32700410799, -68118460800 / 10900136933, 87487479700 / 32700410799],
  [0, -1754552775 / 470086768, 14199869525 / 1410260304, -10690763975 / 1880347072],
  [0, 127303824393 / 49829197408, -318862633887 / 49829197408, 701980252875 / 199316789632],
  [0, -282668133 / 205662961, 2019193451 / 616988883, -1453857185 / 822651844],
  [0, 40617522 / 29380423, -110615467 / 29380423, 69997945 / 29380423],
]
const N_STAGES = 6
const ORDER = 4 // orde van de foutschatter
const ERROR_EXPONENT = -1 / (ORDER + 1)
const SAFETY = 0.9
const MIN_FACTOR = 0.2
const MAX_FACTOR = 10

function nextAfterUp(x: number): number {
  // kleinste afstand tot het volgende float64 boven x (benadering van np.nextafter)
  if (x === 0) return Number.MIN_VALUE
  const buf = new Float64Array([x])
  const bits = new BigInt64Array(buf.buffer)
  bits[0] += x > 0 ? 1n : -1n
  return buf[0]
}

export function solveRK45(
  fun: OdeFn,
  tSpan: [number, number],
  y0In: ArrayLike<number>,
  opts: SolveOptions = {},
): SolveResult {
  const rtol = opts.rtol ?? 1e-3
  const atol = opts.atol ?? 1e-6
  const maxStep = opts.maxStep ?? Infinity
  const maxSteps = opts.maxSteps ?? 5_000_000
  const [t0, tBound] = tSpan
  if (tBound < t0) throw new Error('Alleen voorwaartse integratie wordt ondersteund')
  const n = y0In.length

  let nfev = 0
  const f = (t: number, y: Float64Array): Float64Array => {
    nfev++
    return Float64Array.from(fun(t, y))
  }

  let t = t0
  let y = Float64Array.from(y0In)
  let fy = f(t, y)

  // --- initiële stap (scipy select_initial_step)
  let hAbs: number
  {
    const interval = Math.abs(tBound - t0)
    if (n === 0) hAbs = Infinity
    else if (interval === 0) hAbs = 0
    else {
      const scale = y.map((v) => atol + Math.abs(v) * rtol)
      const d0 = rmsNorm(y.map((v, i) => v / scale[i]))
      const d1 = rmsNorm(fy.map((v, i) => v / scale[i]))
      let h0 = d0 < 1e-5 || d1 < 1e-5 ? 1e-6 : (0.01 * d0) / d1
      h0 = Math.min(h0, interval)
      const y1 = y.map((v, i) => v + h0 * fy[i])
      const f1 = f(t0 + h0, y1)
      const d2 = rmsNorm(f1.map((v, i) => (v - fy[i]) / scale[i])) / h0
      const h1 =
        d1 <= 1e-15 && d2 <= 1e-15 ? Math.max(1e-6, h0 * 1e-3) : (0.01 / Math.max(d1, d2)) ** (1 / (ORDER + 1))
      hAbs = Math.min(100 * h0, h1, interval)
    }
  }

  const tEval = opts.tEval ? Array.from(opts.tEval) : null
  const tOut: number[] = []
  const yOut: number[][] = Array.from({ length: n }, () => [])
  let iEval = 0
  if (!tEval) {
    tOut.push(t)
    for (let i = 0; i < n; i++) yOut[i].push(y[i])
  }

  const K: Float64Array[] = Array.from({ length: N_STAGES + 1 }, () => new Float64Array(n))
  let nsteps = 0

  while (t < tBound) {
    if (nsteps++ > maxSteps) return { success: false, message: 'Maximaal aantal stappen bereikt', t: tOut, y: yOut, nfev, nsteps }
    const minStep = 10 * Math.abs(nextAfterUp(t) - t)
    if (hAbs > maxStep) hAbs = maxStep
    else if (hAbs < minStep) hAbs = minStep

    let accepted = false
    let rejected = false
    let yNew = y
    let fNew = fy
    let h = 0
    let tNew = t
    while (!accepted) {
      if (hAbs < minStep) return { success: false, message: 'Stapgrootte te klein', t: tOut, y: yOut, nfev, nsteps }
      h = hAbs
      tNew = t + h
      if (tNew - tBound > 0) tNew = tBound
      h = tNew - t
      hAbs = Math.abs(h)

      // --- rk_step
      K[0].set(fy)
      for (let s = 1; s < N_STAGES; s++) {
        const ys = new Float64Array(n)
        for (let i = 0; i < n; i++) {
          let dy = 0
          for (let j = 0; j < s; j++) dy += K[j][i] * A[s][j]
          ys[i] = y[i] + dy * h
        }
        K[s].set(f(t + C[s] * h, ys))
      }
      yNew = new Float64Array(n)
      for (let i = 0; i < n; i++) {
        let s = 0
        for (let j = 0; j < N_STAGES; j++) s += K[j][i] * B[j]
        yNew[i] = y[i] + h * s
      }
      fNew = f(t + h, yNew)
      K[N_STAGES].set(fNew)

      // --- foutnorm
      const errScaled = new Float64Array(n)
      for (let i = 0; i < n; i++) {
        let e = 0
        for (let j = 0; j <= N_STAGES; j++) e += K[j][i] * E[j]
        const scale = atol + Math.max(Math.abs(y[i]), Math.abs(yNew[i])) * rtol
        errScaled[i] = (e * h) / scale
      }
      const errNorm = rmsNorm(errScaled)

      if (errNorm < 1) {
        let factor = errNorm === 0 ? MAX_FACTOR : Math.min(MAX_FACTOR, SAFETY * errNorm ** ERROR_EXPONENT)
        if (rejected) factor = Math.min(1, factor)
        hAbs *= factor
        accepted = true
      } else {
        hAbs *= Math.max(MIN_FACTOR, SAFETY * errNorm ** ERROR_EXPONENT)
        rejected = true
      }
    }

    // --- uitvoer
    if (tEval) {
      // dichte uitvoer: Q = K^T P ; y(t) = y_old + h · Q · [x, x², x³, x⁴]
      while (iEval < tEval.length && tEval[iEval] <= tNew) {
        // scipy: alle t_eval in (t_old, t_new], plus t0 in de eerste stap
        const te = tEval[iEval]
        const x = (te - t) / h
        const p = [x, x * x, x * x * x, x * x * x * x]
        for (let i = 0; i < n; i++) {
          let acc = 0
          for (let j = 0; j <= N_STAGES; j++) {
            acc += K[j][i] * (P[j][0] * p[0] + P[j][1] * p[1] + P[j][2] * p[2] + P[j][3] * p[3])
          }
          yOut[i].push(y[i] + h * acc)
        }
        tOut.push(te)
        iEval++
      }
    } else {
      tOut.push(tNew)
      for (let i = 0; i < n; i++) yOut[i].push(yNew[i])
    }

    t = tNew
    y = yNew
    fy = fNew
  }

  return { success: true, message: 'Oplossing succesvol', t: tOut, y: yOut, nfev, nsteps }
}
