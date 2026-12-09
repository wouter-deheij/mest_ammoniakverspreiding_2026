/**
 * Meteorologische statistiek voor jaargemiddelden: windroos × stabiliteitsklasse.
 *
 * Aanpak (long-term sectorgemiddelde, zoals ISCLT en in de geest van OPS):
 *  - Het jaar wordt samengevat als een gezamenlijke frequentietabel f[s][k] over windsectoren s
 *    (de richting waar de wind vandaan komt) en Pasquill-klassen k, met per cel een effectieve
 *    windsnelheid u_eff = 1 / gem(1/u), omdat de concentratie ∝ 1/u.
 *  - Binnen een sector is de windrichting uniform verdeeld. Gemiddeld over de sectorbreedte Δ
 *    wordt de Gaussische dwarswindsverdeling (kleine-hoekbenadering, x ≈ r, y ≈ r·δ):
 *      A = 1/(r·Δ) · ½ [erf((δ + Δ/2)·r / (√2 σy)) − erf((δ − Δ/2)·r / (√2 σy))]
 *    Voor σy ≪ r·Δ is dit de klassieke sectorformule 1/(r·Δ); voor r → 0 de gewone
 *    Gaussische piek 1/(√(2π) σy). Er ontstaan dus geen harde sectorranden.
 *  - C(r, φ, z) = Σ f · Q·D(r) / (u · √(2π) σz) · [exp(−(z−H)²/2σz²) + exp(−(z+H)²/2σz²)] · A
 *    met D(r) de fractie die na depositie nog in de lucht is (Plume2026) voor die klasse en windsnelheid.
 *
 * Stabiliteit uit KNMI-uurgegevens volgens Pasquill–Turner (1961 - Pasquill; 1964 - Turner):
 * overdag uit de inkomende straling (Q), 's nachts uit de bewolking (N). Dag/nacht volgt Turner uit de zonsstand
 * (nacht = 1 uur vóór zonsondergang tot 1 uur na zonsopgang), niet uit Q > 0.
 */
import { erf } from '../numeric'
import { flux_gNH3_per_m2_s_to_molN_per_ha_year } from '../units'
import { wetDeposition_molN_ha_yr, wetPlumeVelocity_m_s } from './deposition'
import { Plume2026, windAtHeight, type PlumeConfig2026, type Stability } from './plume'

export const CLASSES: Stability[] = ['A', 'B', 'C', 'D', 'E', 'F']

export interface MeteoStats {
  /** Aantal windsectoren; sector s heeft als middelpunt de herkomstrichting s·360/n graden (0 = noord) */
  nSectors: number
  /** Frequentie [s][k] (som = 1) */
  freq: number[][]
  /** Effectieve windsnelheid op 10 m [s][k] = 1/gem(1/u) [m/s] */
  u: number[][]
  /** Herkomst (bijv. "KNMI 260, 2024" of "indicatief") en aantal uren */
  source: string
  hours?: number
}

/** Herkomst → sectorindex */
export function sectorOf(dirFrom_deg: number, nSectors: number): number {
  const d = 360 / nSectors
  return Math.floor((((dirFrom_deg % 360) + 360 + d / 2) % 360) / d) % nSectors
}

/**
 * Indicatieve Nederlandse klimatologie: zuidwestelijke overheersing en ~60 % neutraal (D).
 * Ruwe schatting voor een eerste beeld, géén vervanging van KNMI-uurdata voor de eigen locatie.
 */
export const NL_INDICATIVE = {
  /** % per 30°-sector, herkomst N, 30, 60, … 330 */
  sectorPct: [6, 6, 7, 7, 6, 6, 8, 12, 14, 11, 9, 8],
  /** % per klasse A–F */
  classPct: [1, 5, 10, 60, 14, 10],
  /** typische windsnelheid per klasse op 10 m [m/s] */
  uClass: [2, 3, 4.5, 5, 3, 2],
}

/** Stats als product van een sectorverdeling en een (sectoronafhankelijke) klasseverdeling. */
export function independentStats(sectorPct: number[], classPct: number[], uClass: number[], source = 'indicatief'): MeteoStats {
  const sS = sectorPct.reduce((a, b) => a + b, 0)
  const sK = classPct.reduce((a, b) => a + b, 0)
  return {
    nSectors: sectorPct.length,
    freq: sectorPct.map((ps) => classPct.map((pk) => (ps / sS) * (pk / sK))),
    u: sectorPct.map(() => uClass.slice()),
    source,
  }
}

export interface MeteoHour {
  /** Herkomstrichting [graden]; NaN = variabel/windstil */
  dir_deg: number
  u_m_s: number
  stability: Stability
}

/** Bouw de frequentietabel uit uurwaarden. Variabele/windstille uren worden gelijk over de sectoren verdeeld. */
export function statsFromHours(hours: MeteoHour[], nSectors = 12, uMin = 0.5, source = 'uurdata'): MeteoStats {
  const w = Array.from({ length: nSectors }, () => CLASSES.map(() => 0))
  const inv = Array.from({ length: nSectors }, () => CLASSES.map(() => 0))
  let n = 0
  for (const h of hours) {
    const k = CLASSES.indexOf(h.stability)
    if (k < 0 || !Number.isFinite(h.u_m_s)) continue
    const u = Math.max(h.u_m_s, uMin)
    n++
    if (Number.isFinite(h.dir_deg)) {
      const s = sectorOf(h.dir_deg, nSectors)
      w[s][k] += 1
      inv[s][k] += 1 / u
    } else {
      for (let s = 0; s < nSectors; s++) {
        w[s][k] += 1 / nSectors
        inv[s][k] += 1 / u / nSectors
      }
    }
  }
  if (n === 0) throw new Error('Geen bruikbare uren gevonden')
  const fallbackU = [2, 3, 4.5, 5, 3, 2]
  return {
    nSectors,
    freq: w.map((row) => row.map((v) => v / n)),
    u: w.map((row, s) => row.map((v, k) => (v > 0 ? v / inv[s][k] : fallbackU[k]))),
    source,
    hours: n,
  }
}

/** Windroos uit KNMI-uurgegevens, samengevat per 10°-richting × klasse (src/data/knmi_windrozen.json) */
export interface RoseYear {
  hours: number
  /** [36 richtingen][6 klassen]: aantal uren en som 1/max(u, 0,5); richting b = herkomst b·10° (0 = noord) */
  n: number[][]
  inv: number[][]
  /** Windstil of variabel per klasse */
  varN: number[]
  varInv: number[]
}

/**
 * MeteoStats uit een of meer jaren van een KNMI-windroos. Gelijk aan statsFromHours op de uurdata,
 * omdat KNMI de windrichting in stappen van 10° geeft.
 */
export function statsFromRose(years: RoseYear[], nSectors = 12, source = 'KNMI'): MeteoStats {
  const w = Array.from({ length: nSectors }, () => CLASSES.map(() => 0))
  const inv = Array.from({ length: nSectors }, () => CLASSES.map(() => 0))
  let n = 0
  for (const y of years) {
    for (let b = 0; b < 36; b++) {
      const s = sectorOf(b * 10, nSectors)
      for (let k = 0; k < 6; k++) { w[s][k] += y.n[b][k]; inv[s][k] += y.inv[b][k]; n += y.n[b][k] }
    }
    for (let k = 0; k < 6; k++) {
      n += y.varN[k]
      for (let s = 0; s < nSectors; s++) { w[s][k] += y.varN[k] / nSectors; inv[s][k] += y.varInv[k] / nSectors }
    }
  }
  if (n === 0) throw new Error('Geen uren in de windroos')
  const fallbackU = [2, 3, 4.5, 5, 3, 2]
  return {
    nSectors,
    freq: w.map((row) => row.map((v) => v / n)),
    u: w.map((row, s) => row.map((v, k) => (v > 0 ? v / inv[s][k] : fallbackU[k]))),
    source,
    hours: n,
  }
}

/**
 * Zonsopgang en -ondergang [uur UT] op dag n van het jaar (benadering: declinatie en tijdvereffening, geometrisch;
 * nauwkeurig tot enkele minuten). Standaardligging: midden van Nederland.
 */
export function sunTimesUT(dayOfYear: number, lat_deg = 52.1, lon_deg = 5.2): { rise: number; set: number } {
  const rad = Math.PI / 180
  const decl = 23.44 * rad * Math.sin((2 * Math.PI * (284 + dayOfYear)) / 365)
  const B = (2 * Math.PI * (dayOfYear - 81)) / 364
  const eot_min = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B)
  const noon = 12 - lon_deg / 15 - eot_min / 60
  const x = -Math.tan(lat_deg * rad) * Math.tan(decl)
  const w0 = Math.acos(Math.min(Math.max(x, -1), 1)) / rad / 15 // halve daglengte [h]
  return { rise: noon - w0, set: noon + w0 }
}

/**
 * Overdag volgens Turner (1964): 'nacht' loopt van 1 uur vóór zonsondergang tot 1 uur na zonsopgang.
 * @param yyyymmdd datum (KNMI-kolom YYYYMMDD)
 * @param hourEndingUT KNMI-uur HH (1–24, uurvak dat eindigt op HH UT)
 */
export function isTurnerDay(yyyymmdd: string | number, hourEndingUT: number, lat_deg = 52.1, lon_deg = 5.2): boolean {
  const d = String(yyyymmdd)
  const y = +d.slice(0, 4), m = +d.slice(4, 6), dd = +d.slice(6, 8)
  const n = Math.round((Date.UTC(y, m - 1, dd) - Date.UTC(y, 0, 1)) / 86_400_000) + 1
  const { rise, set } = sunTimesUT(n, lat_deg, lon_deg)
  const mid = hourEndingUT - 0.5
  return mid > rise + 1 && mid < set - 1
}

/**
 * Pasquill–Turner-klasse uit windsnelheid (10 m), globale straling en bewolking.
 * Tussenklassen (A–B, B–C, C–D) worden naar de neutralere klasse afgerond.
 * @param radiation_W_m2 globale straling (instraling sterk > 600, matig 300–600, zwak < 300 W/m²)
 * @param cloud_octa bewolking 0–8 (9 = hemel onzichtbaar → 8)
 * @param day dag of nacht volgens Turner (zonsstand, `isTurnerDay`); ontbreekt: straling > 0 = dag
 */
export function pasquillTurner(u_m_s: number, radiation_W_m2: number, cloud_octa: number, day?: boolean): Stability {
  const N = Math.min(Number.isFinite(cloud_octa) ? cloud_octa : 4, 8)
  if (N >= 8) return 'D'
  const ui = u_m_s < 2 ? 0 : u_m_s < 3 ? 1 : u_m_s < 5 ? 2 : u_m_s < 6 ? 3 : 4
  if (day ?? radiation_W_m2 > 0) {
    const ins = radiation_W_m2 > 600 ? 0 : radiation_W_m2 > 300 ? 1 : 2 // sterk, matig, zwak
    const day: Stability[][] = [
      ['A', 'B', 'B'], // <2: A, A–B, B
      ['B', 'B', 'C'], // 2–3: A–B, B, C
      ['B', 'C', 'C'], // 3–5: B, B–C, C
      ['C', 'D', 'D'], // 5–6: C, C–D, D
      ['C', 'D', 'D'], // >6
    ]
    return day[ui][ins]
  }
  const night: Stability[][] = [
    ['F', 'F'], // <2 (eigenlijk G; F als ondergrens van het schema)
    ['E', 'F'],
    ['D', 'E'],
    ['D', 'D'],
    ['D', 'D'],
  ]
  return night[ui][N >= 4 ? 0 : 1]
}

/**
 * Lees KNMI-uurgegevens (export van daggegevens.knmi.nl, kolommen o.a. DD, FH, Q, N) of een
 * eenvoudige CSV met kolommen richting, windsnelheid, klasse (A–F).
 */
export function parseMeteoCsv(text: string): { hours: MeteoHour[]; kind: 'knmi' | 'simpel'; station?: string } {
  const lines = text.split(/\r?\n/)
  const headerIdx = lines.findIndex((l) => /YYYYMMDD/.test(l) && /\bDD\b/.test(l) && /\bFH\b/.test(l))
  if (headerIdx >= 0) {
    const cols = lines[headerIdx].replace(/^#/, '').split(',').map((s) => s.trim())
    const iDD = cols.indexOf('DD')
    const iFH = cols.indexOf('FH')
    const iQ = cols.indexOf('Q')
    const iN = cols.indexOf('N')
    const iSTN = cols.indexOf('STN')
    const iDate = cols.indexOf('YYYYMMDD')
    const iHH = cols.indexOf('HH')
    const hours: MeteoHour[] = []
    let station: string | undefined
    for (const l of lines.slice(headerIdx + 1)) {
      if (!l.trim() || l.trim().startsWith('#')) continue
      const v = l.split(',').map((s) => s.trim())
      const dd = parseFloat(v[iDD])
      const fh = parseFloat(v[iFH])
      if (!Number.isFinite(fh) || !Number.isFinite(dd)) continue
      if (iSTN >= 0 && !station) station = v[iSTN]
      const u = fh / 10 // 0.1 m/s
      const q = iQ >= 0 ? parseFloat(v[iQ]) : NaN // J/cm² per uur
      const rad = Number.isFinite(q) ? (q * 10_000) / 3600 : 0
      const nCloud = iN >= 0 ? parseFloat(v[iN]) : NaN
      hours.push({
        dir_deg: dd === 0 || dd === 990 ? NaN : dd,
        u_m_s: u,
        stability: pasquillTurner(u, rad, nCloud === 9 ? 8 : nCloud, iDate >= 0 && iHH >= 0 && v[iDate] && Number.isFinite(parseFloat(v[iHH])) ? isTurnerDay(v[iDate], parseFloat(v[iHH])) : undefined),
      })
    }
    return { hours, kind: 'knmi', station }
  }
  const hours: MeteoHour[] = []
  const sep = /[;\t]/.test(text) ? /[;\t]/ : /,/ // ';' of tab → decimale komma toegestaan
  for (const l of lines) {
    const v = l.split(sep).map((s) => s.trim())
    if (v.length < 3) continue
    const d = parseFloat(v[0].replace(',', '.'))
    const u = parseFloat(v[1].replace(',', '.'))
    const k = v[2].toUpperCase() as Stability
    if (!Number.isFinite(u) || !CLASSES.includes(k)) continue
    hours.push({ dir_deg: Number.isFinite(d) ? d : NaN, u_m_s: u, stability: k })
  }
  return { hours, kind: 'simpel' }
}

const SQRT2 = Math.SQRT2
const SQRT2PI = Math.sqrt(2 * Math.PI)
const wrapPi = (a: number) => {
  let x = (a + Math.PI) % (2 * Math.PI)
  if (x < 0) x += 2 * Math.PI
  return x - Math.PI
}

/** Jaargemiddelde pluim over een windroos × stabiliteit. Coördinaten: x = oost, y = noord [m]. */
export class AnnualPlume {
  readonly stats: MeteoStats
  readonly base: Omit<PlumeConfig2026, 'u_m_s' | 'stability'>
  /** Frequentiegewogen depositiesnelheid [m/s] (bij 'stabiliteit' verschilt v_d per klasse en wind) */
  readonly vd_m_s: number
  private readonly cells: { heading: number; f: number; p: Plume2026 }[] = []
  private readonly dTheta: number

  /** Factor wind bronhoogte / wind in de statistiek bij neutrale stratificatie (klasse D; z₀ = 0,1 m) */
  readonly windFactor: number
  /** Dezelfde factor per stabiliteitsklasse (Monin–Obukhov-profiel, zoals voor u* en R_a) */
  readonly windFactorByClass: Record<Stability, number>

  /**
   * @param windHeight_m hoogte van de windsnelheden in `stats` (KNMI: 10 m); ze worden omgerekend naar
   *   de bronhoogte `base.H_m`, net als op de Keten-pagina. Geef `base.H_m` mee om niet om te rekenen.
   */
  constructor(base: Omit<PlumeConfig2026, 'u_m_s' | 'stability'>, stats: MeteoStats, xMax_m = 20_000, windHeight_m = 10) {
    this.base = base
    this.stats = stats
    this.dTheta = (2 * Math.PI) / stats.nSectors
    const same = Math.abs(windHeight_m - base.H_m) < 1e-9
    this.windFactorByClass = Object.fromEntries(CLASSES.map((k) => [k, same ? 1 : windAtHeight(1, base.H_m, undefined, k) / windAtHeight(1, windHeight_m, undefined, k)])) as Record<Stability, number>
    this.windFactor = this.windFactorByClass.D
    const cache = new Map<string, Plume2026>()
    for (let s = 0; s < stats.nSectors; s++) {
      // pluim waait naar herkomst + 180°
      const heading = ((s * 360) / stats.nSectors + 180) * (Math.PI / 180)
      CLASSES.forEach((k, ki) => {
        const f = stats.freq[s][ki]
        if (!(f > 0)) return
        const u = Math.max(stats.u[s][ki] * this.windFactorByClass[k], 0.5)
        const key = `${k}:${u.toFixed(4)}`
        let p = cache.get(key)
        if (!p) {
          p = new Plume2026({ ...base, stability: k, u_m_s: u }, xMax_m)
          cache.set(key, p)
        }
        this.cells.push({ heading, f, p })
      })
    }
    const fTot = this.cells.reduce((q, x) => q + x.f, 0)
    this.vd_m_s = fTot > 0 ? this.cells.reduce((q, x) => q + x.f * x.p.vd_m_s, 0) / fTot : 0
  }

  /** Jaargemiddelde pluimbijdrage [g/m³] (zonder achtergrond) */
  concentration_g_m3(xEast: number, yNorth: number, z: number): number {
    return this.sum(xEast, yNorth, z, false)
  }

  /** Jaargemiddelde droge depositieflux van de pluim [g NH3/m²/s]: Σ f·v_d·C per sector en klasse */
  depositionFlux_g_m2_s(xEast: number, yNorth: number): number {
    return this.sum(xEast, yNorth, 0, true)
  }

  private sum(xEast: number, yNorth: number, z: number, flux: boolean): number {
    const r = Math.hypot(xEast, yNorth)
    const phi = Math.atan2(xEast, yNorth) // kompasrichting van bron naar receptor
    const half = this.dTheta / 2
    const vWet = flux ? wetPlumeVelocity_m_s(this.base.wet) : 0
    let c = 0
    for (const { heading, f, p } of this.cells) {
      const sy = p.sy(r)
      const sz = p.sz(r)
      let A: number
      if (r < 1e-6) {
        A = 1 / (SQRT2PI * sy)
      } else {
        const d = wrapPi(phi - heading)
        const k = r / (SQRT2 * sy)
        A = (0.5 * (erf((d + half) * k) - erf((d - half) * k))) / (r * this.dTheta)
        if (A <= 0) continue
      }
      const H = p.c.H_m
      const V = Math.exp(-((z - H) ** 2) / (2 * sz * sz)) + Math.exp(-((z + H) ** 2) / (2 * sz * sz))
      c += ((flux ? p.vd_m_s + vWet : 1) * f * p.c.Q_g_s * p.airborneFraction(r) * V * A) / (p.c.u_m_s * SQRT2PI * sz)
    }
    return c
  }

  concentration_ug_m3(xEast: number, yNorth: number, z: number, withBackground = true): number {
    return this.concentration_g_m3(xEast, yNorth, z) * 1e6 + (withBackground ? this.base.background_ug_m3 : 0)
  }

  /**
   * Droge depositie door de achtergrondconcentratie [mol N/ha/jaar] = Σ f·v_d·(C_achtergrond − χ_eff) per sector
   * en klasse (canopymodel: huidmondjes overdag open, 's nachts dicht).
   */
  get backgroundDryDeposition_molN_ha_yr(): number {
    const fTot = this.cells.reduce((q, x) => q + x.f, 0)
    return fTot > 0 ? this.cells.reduce((q, x) => q + x.f * x.p.backgroundDryDeposition_molN_ha_yr, 0) / fTot : 0
  }

  /** Effectief compensatiepunt over het jaar [µg/m³]: Σ f·v_d·χ_eff / Σ f·v_d */
  get chiEff_ug_m3(): number {
    const w = this.cells.reduce((q, x) => q + x.f * x.p.vd_m_s, 0)
    return w > 0 ? this.cells.reduce((q, x) => q + x.f * x.p.vd_m_s * x.p.chiEff_ug_m3, 0) / w : 0
  }

  /** Natte depositie uit de achtergrond [mol N/ha/jaar] */
  get wetDeposition_molN_ha_yr(): number {
    return wetDeposition_molN_ha_yr(this.base.wet, this.base.background_ug_m3)
  }

  /** Achtergronddepositie [mol N/ha/jaar] = droog + nat */
  get backgroundDeposition_molN_ha_yr(): number {
    return this.backgroundDryDeposition_molN_ha_yr + this.wetDeposition_molN_ha_yr
  }

  /** Jaargemiddelde droge depositie van de stal [mol N/ha/jaar]; optioneel plus achtergrond (droog + nat) */
  deposition_molN_ha_yr(xEast: number, yNorth: number, withBackground = false): number {
    return flux_gNH3_per_m2_s_to_molN_per_ha_year(this.depositionFlux_g_m2_s(xEast, yNorth)) +
      (withBackground ? this.backgroundDeposition_molN_ha_yr : 0)
  }

  /** Fractie van de emissie die op afstand r nog in de lucht is, frequentiegewogen over sectoren en klassen */
  airborneFraction(r: number): number {
    const fTot = this.cells.reduce((q, x) => q + x.f, 0)
    return fTot > 0 ? this.cells.reduce((q, x) => q + x.f * x.p.airborneFraction(r), 0) / fTot : 1
  }

  /**
   * Cumulatief gedeponeerde fractie van de emissie binnen straal r, plus het ringgemiddelde [mol N/ha/jaar] op
   * elke straal. De fractie is exact 1 − Σ f·(fractie nog in de lucht op r) (massabehoud per sector en klasse);
   * een polaire integratie van de sectorgemiddelde depositie mist dicht bij de bron enkele procenten door de
   * kleine-hoekbenadering (review 2026, §3.5). Het ringgemiddelde komt uit de polaire integratie.
   */
  depositionCurve(Rmax_m: number, nR = 120, nPhi = 144): { r: number[]; cumFraction: number[]; ringMean_molN_ha_yr: number[] } {
    const r0 = 0.5
    const ratio = (Rmax_m / r0) ** (1 / (nR - 1))
    const rs = [0, ...Array.from({ length: nR }, (_, i) => r0 * ratio ** i)]
    const ringMean = rs.map((r) => {
      let s = 0
      for (let j = 0; j < nPhi; j++) {
        const a = (2 * Math.PI * j) / nPhi
        s += this.depositionFlux_g_m2_s(r * Math.sin(a), r * Math.cos(a))
      }
      return s / nPhi // g/m²/s
    })
    const cum = rs.map((r) => (r > 0 ? 1 - this.airborneFraction(r) : 0))
    return { r: rs, cumFraction: cum, ringMean_molN_ha_yr: ringMean.map((c) => flux_gNH3_per_m2_s_to_molN_per_ha_year(c)) }
  }

  /** Fractie van de emissie die binnen straal R [m] wordt gedeponeerd: 1 − gewogen fractie nog in de lucht */
  depositedFractionWithin(R_m: number, _nR = 120, _nPhi = 144): number {
    return R_m > 0 ? 1 - this.airborneFraction(R_m) : 0
  }
}
