import { describe, expect, it } from 'vitest'
import { latLonToLocal, localToLatLon, rdToWgs84, wgs84ToRd } from '../geo'
import { expectClose } from './helpers'

describe('geo', () => {
  it('RD-oorsprong (Amersfoort) → 52,15517° N, 5,38721° O', () => {
    const p = rdToWgs84(155000, 463000)
    expectClose(p.lat, 52.1551744, 1e-9)
    expectClose(p.lon, 5.38720621, 1e-9)
  })
  it('Domplein Utrecht: RD (136797,6; 455862,4) = 52,090721° N, 5,121602° O (PDOK Locatieserver)', () => {
    const p = rdToWgs84(136797.557, 455862.387)
    expect(Math.abs(p.lat - 52.09072066) * 111320).toBeLessThan(1)
    expect(Math.abs(p.lon - 5.1216017) * 111320 * Math.cos((52.09 * Math.PI) / 180)).toBeLessThan(1)
  })
  it('rondreis RD → WGS84 → RD binnen 1 m, door heel Nederland', () => {
    for (const [x, y] of [[13000, 380000], [250000, 600000], [180000, 320000], [100000, 500000]]) {
      const g = rdToWgs84(x, y)
      const b = wgs84ToRd(g.lat, g.lon)
      expect(Math.hypot(b.x - x, b.y - y)).toBeLessThan(1)
    }
  })
  it('lokale meters ↔ lat/lon', () => {
    const [lat, lon] = localToLatLon(52, 5.6, 1000, -500)
    const [x, y] = latLonToLocal(52, 5.6, lat, lon)
    expectClose(x, 1000, 1e-9)
    expectClose(y, -500, 1e-9)
    // 1 km noord ≈ 0,009° breedte
    expectClose(localToLatLon(52, 5, 0, 1000)[0] - 52, 0.008983, 1e-3)
  })
})
