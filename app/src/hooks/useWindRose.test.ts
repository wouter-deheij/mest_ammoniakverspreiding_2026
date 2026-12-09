import { describe, expect, it } from 'vitest'
import { wgs84ToRd } from '../core/geo'
import { nearestRoseStation, resolveStation, ROSE_STATIONS, WIND_DEFAULTS } from './useWindRose'

describe('dichtstbijzijnd KNMI-windroosstation (J1)', () => {
  it('elk station is zijn eigen dichtstbijzijnde station', () => {
    for (const [id, st] of Object.entries(ROSE_STATIONS)) {
      const p = wgs84ToRd(st.lat, st.lon)
      const n = nearestRoseStation(p.x, p.y)
      expect(n.id).toBe(id)
      expect(n.km).toBeLessThan(1)
    }
  })
  it('Groningen-stad → Eelde, Utrecht → De Bilt; standaard auto', () => {
    expect(nearestRoseStation(233000, 582000).id).toBe('280')
    expect(nearestRoseStation(136000, 456000).id).toBe('260')
    expect(WIND_DEFAULTS).toMatchObject({ src: 'knmi', station: 'auto' })
    expect(resolveStation({ ...WIND_DEFAULTS, station: '310' }, { x: 0, y: 0 })).toBe('310')
  })
})
