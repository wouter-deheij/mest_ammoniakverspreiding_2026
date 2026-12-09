import { describe, expect, it } from 'vitest'
import { solveRK45 } from '../solvers/rk45'
import golden from '../__golden__/ode_scipy.json'
import { expectAllClose } from './helpers'

const problems: Record<string, { f: (t: number, y: Float64Array) => number[]; y0: number[]; span: [number, number] }> = {
  decay: { f: (_t, y) => [-0.5 * y[0]], y0: [2], span: [0, 10] },
  lotka_volterra: { f: (_t, y) => [1.5 * y[0] - y[0] * y[1], -3 * y[1] + y[0] * y[1]], y0: [10, 5], span: [0, 15] },
  van_der_pol: { f: (_t, y) => [y[1], (1 - y[0] ** 2) * y[1] - y[0]], y0: [2, 0], span: [0, 20] },
}

describe('RK45 (Dormand-Prince) vs scipy solve_ivp', () => {
  for (const g of golden) {
    it(g.name, () => {
      const p = problems[g.name]
      const sol = solveRK45(p.f, p.span, p.y0, { tEval: g.t, rtol: 1e-8, atol: 1e-10 })
      expect(sol.success).toBe(true)
      expectAllClose(sol.t, g.t, 0, 1e-12, 't')
      // zelfde algoritme -> verschil alleen door afronding
      g.y.forEach((row: number[], i: number) => expectAllClose(sol.y[i], row, 1e-9, 1e-12, `y${i}`))
    })
  }
  it('exacte oplossing exponentieel verval', () => {
    const sol = solveRK45((_t, y) => [-y[0]], [0, 5], [1], { tEval: [0, 1, 2, 5], rtol: 1e-10, atol: 1e-12 })
    expectAllClose(sol.y[0], [1, Math.exp(-1), Math.exp(-2), Math.exp(-5)], 1e-8)
  })
  it('respecteert maxStep', () => {
    const sol = solveRK45((_t, y) => [-y[0]], [0, 10], [1], { maxStep: 0.5 })
    for (let i = 1; i < sol.t.length; i++) expect(sol.t[i] - sol.t[i - 1]).toBeLessThanOrEqual(0.5 + 1e-12)
  })
})
