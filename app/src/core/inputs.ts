/**
 * Invoerreeksen per dag (TAN, pH, temperatuur) — gedeeld door kelder-, stal- en ketenmodel.
 *
 * Neemt de invoeropties van de 2025-apps over:
 *   1. vaste waarden
 *   2. vaste waarden + standaarddeviatie (ruis per dag)
 *   3. CSV-bestand (kolommen Dag, TAN_g_N_per_kg, pH, Temperatuur_C)
 *   4. CSV-bestand + ruis
 * plus het seizoensprofiel uit de CSV-generator (csv_generator_corrected.py):
 *   temperatuur = sinus van start → piek/dal halverwege → start, TAN lineair, pH met trend.
 *
 * Verbetering: optionele autocorrelatie (AR(1)) van de ruis. Een kelder verandert traag van temperatuur,
 * dus onafhankelijke ruis per dag (zoals in 2025) overschat de dag-op-dagvariatie.
 * Random getallen zijn reproduceerbaar via een seed (zelfde seed → zelfde reeks), maar niet identiek aan
 * NumPy's generator.
 */

export interface DailySeries {
  day: number[]
  tan_gN_per_kg: number[]
  pH: number[]
  T_C: number[]
  /**
   * Buitentemperatuur in de 365 dagen vóór de eerste dag (optioneel). Daarmee warmt de keldermest
   * vooraf op, zodat een reeks die op 1 september begint ook met septembermest begint.
   */
  T_before_C?: number[]
  /** Weer (optioneel, uit KNMI-dagwaarden): wind op 10 m [m/s] en neerslag [mm/dag]; voor het uitrijden */
  wind10_m_s?: number[]
  rain_mm?: number[]
  /** Datum (ISO) van de eerste dag, als de reeks uit echte weergegevens komt */
  date0?: string
}

// ------------------------------------------------------------------ RNG

/** Reproduceerbare pseudo-random generator (mulberry32). Geeft getallen in [0, 1). */
export function createRng(seed = 42): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Standaardnormale trekking (Box-Muller). */
export function normal(rng: () => number, mean = 0, std = 1): number {
  let u = 0
  while (u === 0) u = rng()
  const v = rng()
  return mean + std * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

/** Afgeknot normaal (ondergrens/bovengrens) via verwerping, zoals scipy truncnorm in de pluim-MC. */
export function truncatedNormal(rng: () => number, mean: number, std: number, lower = -Infinity, upper = Infinity): number {
  if (std <= 0) return Math.min(Math.max(mean, lower), upper)
  for (let i = 0; i < 10_000; i++) {
    const x = normal(rng, mean, std)
    if (x >= lower && x <= upper) return x
  }
  return Math.min(Math.max(mean, lower), upper)
}

/** Ruisreeks met standaarddeviatie `std`; `rho` = lag-1 autocorrelatie (0 = onafhankelijk, zoals 2025). */
export function noiseSeries(rng: () => number, n: number, std: number, rho = 0): number[] {
  const out: number[] = []
  if (std <= 0) return Array(n).fill(0)
  let prev = normal(rng, 0, std)
  out.push(prev)
  const innov = std * Math.sqrt(1 - rho * rho)
  for (let i = 1; i < n; i++) {
    prev = rho * prev + normal(rng, 0, innov)
    out.push(prev)
  }
  return out
}

// ------------------------------------------------------------------ opties

export const CLIP = { pH: [6, 9.5] as const, T_C: [-5, 40] as const, tan: [0, 20] as const }
const clip = (x: number, [lo, hi]: readonly [number, number]) => Math.min(Math.max(x, lo), hi)

export interface NoiseSpec {
  tan: number
  pH: number
  T_C: number
  /** lag-1 autocorrelatie (0–0.99) */
  rho: number
  seed: number
}

export const NO_NOISE: NoiseSpec = { tan: 0, pH: 0, T_C: 0, rho: 0, seed: 42 }

export function days1toN(startDay: number, endDay: number): number[] {
  return Array.from({ length: Math.max(endDay - startDay + 1, 1) }, (_, i) => startDay + i)
}

/** Optie 1 en 2: vaste waarden (+ ruis). */
export function constantSeries(days: number[], tan: number, pH: number, T_C: number, noise: NoiseSpec = NO_NOISE): DailySeries {
  return addNoise({ day: days, tan_gN_per_kg: days.map(() => tan), pH: days.map(() => pH), T_C: days.map(() => T_C) }, noise)
}

export interface SeasonalSpec {
  /**
   * 'sinus' (standaard, zoals de 2025-generator): T_start op de eerste dag, T_middle halverwege de
   * periode, halve sinus. 'jaar': jaarcyclus op kalenderdag (cosinus), T_start = koudste dag
   * (15 januari), T_middle = warmste dag (half juli); gemiddelde = (T_start + T_middle)/2.
   */
  T_profile?: 'sinus' | 'jaar'
  /** Temperatuur op de eerste dag en halverwege de periode (piek of dal); bij 'jaar': koudste en warmste dag */
  T_start: number
  T_middle: number
  tan_start: number
  tan_end: number
  pH_mean: number
  /** pH-verandering per dag */
  pH_trend: number
}

/** Scenario's uit de 2025 CSV-generator */
export const SEASONAL_PRESETS: Record<string, { days: number; spec: SeasonalSpec; noise: Omit<NoiseSpec, 'rho' | 'seed'> }> = {
  'Jaar (365 d)': { days: 365, spec: { T_start: 7, T_middle: 22, tan_start: 1.8, tan_end: 4.5, pH_mean: 7.6, pH_trend: 0.0015 }, noise: { T_C: 3, tan: 0.6, pH: 0.3 } },
  'Winter (180 d)': { days: 180, spec: { T_start: 8, T_middle: 2, tan_start: 2.0, tan_end: 3.5, pH_mean: 7.6, pH_trend: 0.001 }, noise: { T_C: 2, tan: 0.4, pH: 0.2 } },
  'Zomer (120 d)': { days: 120, spec: { T_start: 14, T_middle: 24, tan_start: 2.5, tan_end: 4.0, pH_mean: 7.7, pH_trend: 0.001 }, noise: { T_C: 2, tan: 0.4, pH: 0.2 } },
}

/** Dag van het jaar met de laagste temperatuur in het jaarprofiel (15 januari) */
export const COLDEST_DAY = 15

/** Jaarcyclus: cosinus op kalenderdag, minimum op COLDEST_DAY */
export const annualCycleT = (day: number, T_min: number, T_max: number) =>
  (T_min + T_max) / 2 - ((T_max - T_min) / 2) * Math.cos((2 * Math.PI * (day - COLDEST_DAY)) / 365)

/**
 * Seizoensprofiel (csv_generator_corrected.py): T sinus start → midden → start (of een jaarcyclus op
 * kalenderdag, zie SeasonalSpec.T_profile); TAN lineair; pH met trend.
 */
export function seasonalSeries(days: number[], s: SeasonalSpec, noise: NoiseSpec = NO_NOISE): DailySeries {
  const n = days.length
  const mid = (n - 1) / 2
  const T_C = s.T_profile === 'jaar'
    ? days.map((d) => annualCycleT(d, s.T_start, s.T_middle))
    : days.map((_, i) => (n > 1 ? s.T_start + (s.T_middle - s.T_start) * Math.sin((Math.PI * i) / (2 * mid || 1)) : s.T_start))
  const tan = days.map((_, i) => (n > 1 ? s.tan_start + ((s.tan_end - s.tan_start) * i) / (n - 1) : s.tan_start))
  const pH = days.map((_, i) => s.pH_mean + s.pH_trend * i)
  const T_before_C = s.T_profile === 'jaar' && n
    ? Array.from({ length: 365 }, (_, i) => annualCycleT(days[0] - 365 + i, s.T_start, s.T_middle))
    : undefined
  return addNoise({ day: days, tan_gN_per_kg: tan, pH, T_C, ...(T_before_C ? { T_before_C } : {}) }, noise)
}

/** Optie 3 en 4: CSV inlezen. Herkent de 2025-kolomnamen en eenvoudige varianten; ',' of ';' als scheiding. */
export function parseSeriesCsv(text: string): DailySeries {
  const lines = text.trim().split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) throw new Error('CSV bevat geen gegevens')
  const sep = lines[0].includes(';') ? ';' : ','
  const head = lines[0].split(sep).map((h) => h.trim().toLowerCase())
  const find = (...names: string[]) => head.findIndex((h) => names.some((n) => h === n || h.startsWith(n)))
  const iDay = find('dag', 'day')
  const iTan = find('tan_g_n_per_kg', 'tan')
  const iPH = find('ph')
  const iT = find('temperatuur_c', 'temperatuur', 'temp', 't_c')
  const missing = [['Dag', iDay], ['TAN_g_N_per_kg', iTan], ['pH', iPH], ['Temperatuur_C', iT]].filter(([, i]) => i === -1).map(([n]) => n)
  if (missing.length) throw new Error(`Ontbrekende kolommen: ${missing.join(', ')}`)
  const num = (s: string) => parseFloat(s.trim().replace(sep === ';' ? ',' : '\u0000', '.'))
  const out: DailySeries = { day: [], tan_gN_per_kg: [], pH: [], T_C: [] }
  for (const line of lines.slice(1)) {
    const c = line.split(sep)
    const d = num(c[iDay])
    if (!Number.isFinite(d)) continue
    out.day.push(d)
    out.tan_gN_per_kg.push(num(c[iTan]))
    out.pH.push(num(c[iPH]))
    out.T_C.push(num(c[iT]))
  }
  const order = out.day.map((_, i) => i).sort((a, b) => out.day[a] - out.day[b])
  return {
    day: order.map((i) => out.day[i]),
    tan_gN_per_kg: order.map((i) => out.tan_gN_per_kg[i]),
    pH: order.map((i) => out.pH[i]),
    T_C: order.map((i) => out.T_C[i]),
  }
}

/** Selecteer [startDay, endDay] uit een reeks; ontbrekende dagen lineair geïnterpoleerd. */
export function resampleSeries(s: DailySeries, days: number[]): DailySeries {
  const lin = (x: number, xs: number[], ys: number[]) => {
    if (x <= xs[0]) return ys[0]
    if (x >= xs[xs.length - 1]) return ys[ys.length - 1]
    let i = 1
    while (xs[i] < x) i++
    const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1])
    return ys[i - 1] + t * (ys[i] - ys[i - 1])
  }
  return {
    day: days,
    tan_gN_per_kg: days.map((d) => lin(d, s.day, s.tan_gN_per_kg)),
    pH: days.map((d) => lin(d, s.day, s.pH)),
    T_C: days.map((d) => lin(d, s.day, s.T_C)),
  }
}

export function addNoise(s: DailySeries, noise: NoiseSpec): DailySeries {
  const n = s.day.length
  const rng = createRng(noise.seed)
  const nT = noiseSeries(rng, n, noise.T_C, noise.rho)
  const nTan = noiseSeries(rng, n, noise.tan, noise.rho)
  const nPH = noiseSeries(rng, n, noise.pH, noise.rho)
  return {
    day: s.day,
    T_C: s.T_C.map((v, i) => clip(v + nT[i], CLIP.T_C)),
    tan_gN_per_kg: s.tan_gN_per_kg.map((v, i) => clip(v + nTan[i], CLIP.tan)),
    pH: s.pH.map((v, i) => clip(v + nPH[i], CLIP.pH)),
    ...(s.T_before_C ? { T_before_C: s.T_before_C } : {}),
    ...(s.wind10_m_s ? { wind10_m_s: s.wind10_m_s } : {}),
    ...(s.rain_mm ? { rain_mm: s.rain_mm } : {}),
    ...(s.date0 ? { date0: s.date0 } : {}),
  }
}

/** CSV-export in het 2025-formaat. */
export function seriesToCsv(s: DailySeries): string {
  const rows = s.day.map((d, i) => `${d},${s.tan_gN_per_kg[i].toFixed(3)},${s.pH[i].toFixed(3)},${s.T_C[i].toFixed(2)}`)
  return ['Dag,TAN_g_N_per_kg,pH,Temperatuur_C', ...rows].join('\n')
}
