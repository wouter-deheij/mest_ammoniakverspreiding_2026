/**
 * Windroos-meteo voor het jaargemiddelde (Jaargemiddelde en Keten): indicatieve NL-klimatologie of
 * KNMI-uurgegevens samengevat per station en jaar (`data/knmi_windrozen.json`, pas geladen bij keuze).
 */
import { useEffect, useMemo, useState } from 'react'
import { independentStats, NL_INDICATIVE, statsFromRose, type MeteoStats, type RoseYear } from '../core/models/meteo'
import { rdToWgs84 } from '../core/geo'

/**
 * Ligging van de KNMI-stations met windrozen (WGS84), uit de kop van de KNMI-uurgegevens
 * (daggegevens.knmi.nl/klimatologie/uurgegevens, opgevraagd 7-12-2026).
 */
export const ROSE_STATIONS: Record<string, { name: string; lat: number; lon: number }> = {
  '235': { name: 'De Kooy', lat: 52.928, lon: 4.781 },
  '240': { name: 'Schiphol', lat: 52.318, lon: 4.790 },
  '260': { name: 'De Bilt', lat: 52.100, lon: 5.180 },
  '269': { name: 'Lelystad', lat: 52.458, lon: 5.520 },
  '270': { name: 'Leeuwarden', lat: 53.224, lon: 5.752 },
  '275': { name: 'Deelen', lat: 52.056, lon: 5.873 },
  '279': { name: 'Hoogeveen', lat: 52.750, lon: 6.574 },
  '280': { name: 'Eelde', lat: 53.125, lon: 6.585 },
  '290': { name: 'Twenthe', lat: 52.274, lon: 6.891 },
  '310': { name: 'Vlissingen', lat: 51.442, lon: 3.596 },
  '344': { name: 'Rotterdam', lat: 51.962, lon: 4.447 },
  '350': { name: 'Gilze-Rijen', lat: 51.566, lon: 4.936 },
  '375': { name: 'Volkel', lat: 51.659, lon: 5.707 },
  '380': { name: 'Maastricht', lat: 50.906, lon: 5.762 },
}

/** Dichtstbijzijnde KNMI-windroosstation bij een punt in RD-coördinaten [m] */
export function nearestRoseStation(rdX: number, rdY: number): { id: string; name: string; km: number } {
  const p = rdToWgs84(rdX, rdY)
  const kx = 111.32 * Math.cos((p.lat * Math.PI) / 180)
  let best = { id: '260', name: 'De Bilt', km: Infinity }
  for (const [id, st] of Object.entries(ROSE_STATIONS)) {
    const km = Math.hypot((st.lon - p.lon) * kx, (st.lat - p.lat) * 110.57)
    if (km < best.km) best = { id, name: st.name, km }
  }
  return best
}

export interface KnmiRoses { source: string; stations: Record<string, { name: string; years: Record<string, RoseYear> }> }

/** Gedeelde keuze van de windroos; station 'auto' = dichtstbijzijnd bij de stal (J1, standaard) */
export interface WindChoice { src: 'nl' | 'knmi'; station: string; year: string }
export const WIND_DEFAULTS: WindChoice = { src: 'knmi', station: 'auto', year: 'alle' }
/** Ligging van de stal (RD) voor de kaart en het dichtstbijzijnde station; standaard in de Gelderse Vallei */
export const RD_DEFAULT = { x: 175000, y: 452000 }

/** Werkelijk station bij een keuze ('auto' → dichtstbijzijnd) */
export function resolveStation(w: WindChoice, rd: { x: number; y: number }): string {
  return w.station === 'auto' ? nearestRoseStation(rd.x, rd.y).id : w.station
}

let cache: KnmiRoses | null = null

/** KNMI-windrozen, geladen zodra `needed` waar is */
export function useKnmiRoses(needed: boolean): KnmiRoses | null {
  const [roses, setRoses] = useState<KnmiRoses | null>(cache)
  useEffect(() => {
    if (!needed || roses) return
    import('../data/knmi_windrozen.json').then((m) => { cache = m.default as unknown as KnmiRoses; setRoses(cache) })
  }, [needed, roses])
  return roses
}

/** Meteostatistiek bij een windroos-keuze */
export function windStats(w: WindChoice, roses: KnmiRoses | null, nSect: number, classPct: number[] = NL_INDICATIVE.classPct, uClass: number[] = NL_INDICATIVE.uClass, rd = RD_DEFAULT): { stats: MeteoStats | null; error?: string } {
  if (w.src === 'knmi') {
    if (w.station === 'auto') {
      const n = nearestRoseStation(rd.x, rd.y)
      const r = windStats({ ...w, station: n.id }, roses, nSect, classPct, uClass, rd)
      return r.stats ? { stats: { ...r.stats, source: `${r.stats.source}; dichtstbijzijnd, ${n.km.toFixed(0)} km` } } : r
    }
    if (!roses) return { stats: null, error: 'KNMI-windrozen laden…' }
    const st = roses.stations[w.station]
    if (!st) return { stats: null, error: `Geen windroos voor station ${w.station}` }
    const ys = w.year === 'alle' ? Object.keys(st.years) : [w.year]
    const years = ys.map((y) => st.years[y]).filter(Boolean)
    if (!years.length) return { stats: null, error: `Geen gegevens voor ${w.year}` }
    return { stats: statsFromRose(years, nSect, `KNMI ${st.name} (${w.station}), ${w.year === 'alle' ? `${ys[0]}–${ys[ys.length - 1]}` : w.year}`) }
  }
  return { stats: independentStats(NL_INDICATIVE.sectorPct, classPct, uClass, 'indicatieve NL-klimatologie (geen meetdata)') }
}

/** Windroos-statistiek voor een keuze (laadt de KNMI-rozen indien nodig) */
export function useWindStats(w: WindChoice, rd: { x: number; y: number }, nSect = 12) {
  const roses = useKnmiRoses(w.src === 'knmi')
  return { roses, ...useMemo(() => windStats(w, roses, nSect, undefined, undefined, rd), [w, roses, nSect, rd]) }
}

/** Opties voor een stationskeuze: 'auto' (dichtstbijzijnd) en alle stations */
export function stationOptions(rd: { x: number; y: number }): [string, string][] {
  const n = nearestRoseStation(rd.x, rd.y)
  return [['auto', `Dichtstbijzijnd: ${n.name} (${n.id}, ${n.km.toFixed(0)} km)`], ...Object.entries(ROSE_STATIONS).map(([k, v]): [string, string] => [k, `${v.name} (${k})`])]
}
