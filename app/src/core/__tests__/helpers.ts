import { expect } from 'vitest'

/** Vergelijk met relatieve + absolute tolerantie (zoals numpy.allclose). */
export function expectClose(actual: number, expected: number, rtol = 1e-6, atol = 1e-12, label = ''): void {
  const ok = Math.abs(actual - expected) <= atol + rtol * Math.abs(expected)
  if (!ok) expect.fail(`${label} actual=${actual} expected=${expected} (rel. afwijking ${(Math.abs(actual - expected) / Math.abs(expected || 1)).toExponential(2)})`)
}

export function expectAllClose(actual: ArrayLike<number>, expected: ArrayLike<number>, rtol = 1e-6, atol = 1e-12, label = ''): void {
  expect(actual.length, `${label} lengte`).toBe(expected.length)
  for (let i = 0; i < expected.length; i++) expectClose(actual[i], expected[i], rtol, atol, `${label}[${i}]`)
}
