import { describe, expect, it } from 'vitest'
import { measuresCompare, stalMc } from '../tasks'
import { STAL_DEFAULTS_2026 } from '../models/stal'
import { CHAIN_DEFAULTS } from '../models/chain'
import { MEASURES } from '../models/measures'

const series = { day: [1, 2, 3, 4, 5], tan_gN_per_kg: [2.5, 2.5, 2.5, 2.5, 2.5], pH: [7.6, 7.6, 7.6, 7.6, 7.6], T_C: [12, 13, 14, 15, 16] }

describe('worker-taken (serialiseerbaar, deterministisch)', () => {
  it('stalMc: zelfde seed → zelfde uitkomst; invoer en uitvoer overleven structuredClone', () => {
    const args = {
      c: STAL_DEFAULTS_2026, series, n: 8, seed: 3,
      dists: { floorPH: { mean: 8.5, std: 0.2 }, floorAir: { mean: 0.3, std: 0.1, lower: 0.02 }, depth: { mean: 0.5, std: 0.1, lower: 0.1 }, urea: { mean: 5, std: 1, lower: 1 }, area: { mean: 0.8, std: 0.2, lower: 0.3 } },
    }
    const a = stalMc(structuredClone(args))
    const b = stalMc(args)
    expect(structuredClone(a)).toEqual(b)
    expect(a.outputs[0]).toHaveLength(series.day.length + 1)
  })
  it('measuresCompare: referentie plus elke maatregel', () => {
    const rows = measuresCompare({ cfg: CHAIN_DEFAULTS, series, combination: [] })
    expect(rows).toHaveLength(MEASURES.length + 1)
    expect(rows.every((r) => r.E > 0)).toBe(true)
  })
})
