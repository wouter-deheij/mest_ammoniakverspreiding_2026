/**
 * Coördinaten: Rijksdriehoeksstelsel (RD, EPSG:28992) ↔ WGS84 met de benaderingsformules van
 * Schreutelkamp & Strang van Hees (nauwkeurig tot ~1 m binnen Nederland), en lokale meters
 * (x = oost, y = noord t.o.v. de stal) ↔ lat/lon (lokale tangentvlakbenadering, < 5 km).
 */
const X0 = 155000
const Y0 = 463000
const PHI0 = 52.1551744
const LAM0 = 5.38720621

const K: [number, number, number][] = [
  [0, 1, 3235.65389], [2, 0, -32.58297], [0, 2, -0.2475], [2, 1, -0.84978], [0, 3, -0.0655], [2, 2, -0.01709],
  [1, 0, -0.00738], [4, 0, 0.0053], [2, 3, -0.00039], [4, 1, 0.00033], [1, 1, -0.00012],
]
const L: [number, number, number][] = [
  [1, 0, 5260.52916], [1, 1, 105.94684], [1, 2, 2.45656], [3, 0, -0.81885], [1, 3, 0.05594], [3, 1, -0.05607],
  [0, 1, 0.01199], [3, 2, -0.00256], [1, 4, 0.00128], [0, 2, 0.00022], [2, 0, -0.00022], [5, 0, 0.00026],
]
// inverse: p = macht van dφ, q = macht van dλ
const R: [number, number, number][] = [
  [0, 1, 190094.945], [1, 1, -11832.228], [2, 1, -114.221], [0, 3, -32.391], [1, 0, -0.705], [3, 1, -2.34],
  [1, 3, -0.608], [0, 2, -0.008], [2, 3, 0.148],
]
const S: [number, number, number][] = [
  [1, 0, 309056.544], [0, 2, 3638.893], [2, 0, 73.077], [1, 2, -157.984], [3, 0, 59.788], [0, 1, 0.433],
  [2, 2, -6.439], [1, 1, -0.032], [0, 4, 0.092], [1, 4, -0.054],
]

export function rdToWgs84(x: number, y: number): { lat: number; lon: number } {
  const dX = (x - X0) * 1e-5
  const dY = (y - Y0) * 1e-5
  const lat = PHI0 + K.reduce((s, [p, q, k]) => s + k * dX ** p * dY ** q, 0) / 3600
  const lon = LAM0 + L.reduce((s, [p, q, l]) => s + l * dX ** p * dY ** q, 0) / 3600
  return { lat, lon }
}

export function wgs84ToRd(lat: number, lon: number): { x: number; y: number } {
  const dP = 0.36 * (lat - PHI0)
  const dL = 0.36 * (lon - LAM0)
  return {
    x: X0 + R.reduce((s, [p, q, r]) => s + r * dP ** p * dL ** q, 0),
    y: Y0 + S.reduce((s, [p, q, v]) => s + v * dP ** p * dL ** q, 0),
  }
}

const M_PER_DEG_LAT = 111_320

/** Lokale meters (oost, noord) t.o.v. (lat0, lon0) → lat/lon */
export function localToLatLon(lat0: number, lon0: number, x_m: number, y_m: number): [number, number] {
  return [lat0 + y_m / M_PER_DEG_LAT, lon0 + x_m / (M_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180))]
}

/** lat/lon → lokale meters (oost, noord) t.o.v. (lat0, lon0) */
export function latLonToLocal(lat0: number, lon0: number, lat: number, lon: number): [number, number] {
  return [(lon - lon0) * M_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180), (lat - lat0) * M_PER_DEG_LAT]
}
