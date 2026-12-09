import { useMemo } from 'react'
import {
  constantSeries, days1toN, parseSeriesCsv, resampleSeries, seasonalSeries, SEASONAL_PRESETS, seriesToCsv,
  addNoise, type DailySeries, type NoiseSpec, type SeasonalSpec,
} from '../core/inputs'
import { Field } from './Field'
import { dayOfYear, KNMI_STATIONS, knmiRange, knmiSeries } from '../core/weather'

export const KNMI_DEFAULT_START = '2025-09-01'

export type SeriesMode = 'vast' | 'vast_ruis' | 'seizoen' | 'knmi' | 'csv' | 'csv_ruis'

export interface SeriesSpec {
  mode: SeriesMode
  startDay: number
  endDay: number
  tan: number
  pH: number
  T_C: number
  noise: NoiseSpec
  seasonal: SeasonalSpec
  csvText?: string
  csvName?: string
  /** KNMI-dagwaarden: station en startdatum (ISO); lengte = einddag − startdag + 1 */
  knmiStation?: string
  knmiStart?: string
}

export const MODE_LABELS: Record<SeriesMode, string> = {
  vast: 'Optie 1: vaste waarden',
  vast_ruis: 'Optie 2: vaste waarden + standaarddeviatie',
  seizoen: 'Seizoensprofiel (CSV-generator)',
  knmi: 'KNMI-dagwaarden (buitentemperatuur, wind, neerslag)',
  csv: 'Optie 3: CSV-bestand',
  csv_ruis: 'Optie 4: CSV-bestand + ruis',
}

export function defaultSeriesSpec(over: Partial<SeriesSpec> = {}): SeriesSpec {
  const p = SEASONAL_PRESETS['Jaar (365 d)']
  return {
    mode: 'seizoen', startDay: 1, endDay: 365, tan: 2.5, pH: 7.6, T_C: 12,
    noise: { ...p.noise, rho: 0.7, seed: 42 }, seasonal: p.spec, ...over,
  }
}

/** Bouw de dagreeks uit de specificatie. */
export function buildSeries(s: SeriesSpec): { series: DailySeries | null; error?: string } {
  const days = days1toN(Math.round(s.startDay), Math.round(s.endDay))
  try {
    switch (s.mode) {
      case 'vast': return { series: constantSeries(days, s.tan, s.pH, s.T_C) }
      case 'vast_ruis': return { series: constantSeries(days, s.tan, s.pH, s.T_C, s.noise) }
      case 'seizoen': return { series: seasonalSeries(days, s.seasonal, s.noise) }
      case 'knmi': return { series: knmiSeries(s.knmiStation ?? '260', s.knmiStart ?? KNMI_DEFAULT_START, days.length, s.seasonal.pH_mean, s.seasonal.tan_start) }
      case 'csv':
      case 'csv_ruis': {
        if (!s.csvText) return { series: null, error: 'Kies een CSV-bestand (kolommen Dag, TAN_g_N_per_kg, pH, Temperatuur_C).' }
        const r = resampleSeries(parseSeriesCsv(s.csvText), days)
        return { series: s.mode === 'csv_ruis' ? addNoise(r, s.noise) : r }
      }
    }
  } catch (e) {
    return { series: null, error: (e as Error).message }
  }
}

interface Props {
  value: SeriesSpec
  onChange: (s: SeriesSpec) => void
  /** Welke grootheden de module gebruikt (bijv. de kelder berekent TAN zelf) */
  uses?: { tan?: boolean }
}

/** Invoerpaneel voor dagreeksen van TAN, pH en temperatuur (opties uit de 2025-apps). */
export function SeriesPanel({ value: s, onChange, uses = { tan: true } }: Props) {
  const set = (p: Partial<SeriesSpec>) => onChange({ ...s, ...p })
  const setN = (k: keyof NoiseSpec) => (v: number) => set({ noise: { ...s.noise, [k]: v } })
  const setS = (k: keyof SeasonalSpec) => (v: number) => set({ seasonal: { ...s.seasonal, [k]: v } })
  const noisy = s.mode === 'vast_ruis' || s.mode === 'seizoen' || s.mode === 'csv_ruis'
  const built = useMemo(() => buildSeries(s), [s])

  const download = () => {
    if (!built.series) return
    const url = URL.createObjectURL(new Blob([seriesToCsv(built.series)], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'invoerreeks.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <label className="field"><span>Invoermethode</span>
        <select value={s.mode} onChange={(e) => set({ mode: e.target.value as SeriesMode })}>
          {Object.entries(MODE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      {s.mode === 'knmi' ? (
        <>
          <label className="field"><span>KNMI-station</span>
            <select value={s.knmiStation ?? '260'} onChange={(e) => set({ knmiStation: e.target.value })}>
              {Object.entries(KNMI_STATIONS).map(([k, f]) => <option key={k} value={k}>{f.name} ({k})</option>)}
            </select>
          </label>
          <div className="row2">
            <label className="field"><span>Startdatum</span>
              <input type="date" value={s.knmiStart ?? KNMI_DEFAULT_START} min={knmiRange(s.knmiStation ?? '260').start} max={knmiRange(s.knmiStation ?? '260').end}
                onChange={(e) => {
                  const v = e.target.value
                  if (!v) return
                  const d0 = dayOfYear(v)
                  set({ knmiStart: v, startDay: d0, endDay: d0 + (s.endDay - s.startDay) })
                }} />
            </label>
            <Field label="Aantal dagen" value={s.endDay - s.startDay + 1} onChange={(v) => set({ endDay: s.startDay + Math.max(Math.round(v) || 1, 1) - 1 })} step={10} />
          </div>
          <div className="row2">
            {uses.tan && <Field label="TAN" unit="g N/kg" value={s.seasonal.tan_start} onChange={(v) => set({ seasonal: { ...s.seasonal, tan_start: v, tan_end: v } })} />}
            <Field label="pH" value={s.seasonal.pH_mean} onChange={setS('pH_mean')} />
          </div>
          <p className="small muted">Buitentemperatuur per dag (KNMI {knmiRange(s.knmiStation ?? '260').start} t/m {knmiRange(s.knmiStation ?? '260').end}); de keldermest warmt op met de 365 dagen ervóór. Wind en neerslag gaan naar de emissie bij het uitrijden.</p>
        </>
      ) : (
        <div className="row2">
          <Field label="Startdag" value={s.startDay} onChange={(v) => set({ startDay: v })} step={1} />
          <Field label="Einddag" value={s.endDay} onChange={(v) => set({ endDay: Math.max(v, s.startDay) })} step={1} />
        </div>
      )}
      {(s.mode === 'vast' || s.mode === 'vast_ruis') && (
        <>
          {uses.tan && <Field label="TAN" unit="g N/kg" value={s.tan} onChange={(v) => set({ tan: v })} />}
          <Field label="pH" value={s.pH} onChange={(v) => set({ pH: v })} />
          <Field label="Temperatuur" unit="°C" value={s.T_C} onChange={(v) => set({ T_C: v })} step={1} />
        </>
      )}
      {s.mode === 'seizoen' && (
        <>
          <label className="field"><span>Scenario</span>
            <select value="" onChange={(e) => {
              const p = SEASONAL_PRESETS[e.target.value]
              if (p) set({ seasonal: p.spec, endDay: s.startDay + p.days - 1, noise: { ...s.noise, ...p.noise } })
            }}>
              <option value="">— laad scenario —</option>
              {Object.keys(SEASONAL_PRESETS).map((k) => <option key={k}>{k}</option>)}
            </select>
          </label>
          <label className="field"><span>Temperatuurverloop</span>
            <select value={s.seasonal.T_profile ?? 'sinus'} onChange={(e) => set({ seasonal: { ...s.seasonal, T_profile: e.target.value as 'sinus' | 'jaar' } })}
              title="Jaarcyclus: cosinus op kalenderdag (koudst 15 januari, warmst half juli). Halve sinus: van de eerste dag naar halverwege de periode en terug (2025-generator).">
              <option value="jaar">Jaarcyclus op kalenderdag (koudst 15 jan)</option>
              <option value="sinus">Halve sinus over de periode (2025)</option>
            </select>
          </label>
          <div className="row2">
            <Field label={s.seasonal.T_profile === 'jaar' ? 'T koudste dag' : 'T start'} unit="°C" value={s.seasonal.T_start} onChange={setS('T_start')} step={1} />
            <Field label={s.seasonal.T_profile === 'jaar' ? 'T warmste dag' : 'T midden'} unit="°C" value={s.seasonal.T_middle} onChange={setS('T_middle')} step={1} />
          </div>
          {uses.tan && (
            <div className="row2">
              <Field label="TAN start" unit="g N/kg" value={s.seasonal.tan_start} onChange={setS('tan_start')} />
              <Field label="TAN eind" unit="g N/kg" value={s.seasonal.tan_end} onChange={setS('tan_end')} />
            </div>
          )}
          <div className="row2">
            <Field label="pH gem." value={s.seasonal.pH_mean} onChange={setS('pH_mean')} />
            <Field label="pH trend" unit="/dag" value={s.seasonal.pH_trend} onChange={setS('pH_trend')} step={0.0005} />
          </div>
        </>
      )}
      {(s.mode === 'csv' || s.mode === 'csv_ruis') && (
        <label className="field"><span>CSV-bestand {s.csvName && <em>({s.csvName})</em>}</span>
          <input type="file" accept=".csv,text/csv" onChange={async (e) => {
            const f = e.target.files?.[0]
            if (f) set({ csvText: await f.text(), csvName: f.name })
          }} />
        </label>
      )}
      {noisy && (
        <>
          <div className="row3">
            {uses.tan && <Field label="σ TAN" value={s.noise.tan} onChange={setN('tan')} step={0.05} />}
            <Field label="σ pH" value={s.noise.pH} onChange={setN('pH')} step={0.05} />
            <Field label="σ T" unit="°C" value={s.noise.T_C} onChange={setN('T_C')} step={0.5} />
          </div>
          <div className="row2">
            <Field label="Autocorrelatie" value={s.noise.rho} onChange={(v) => setN('rho')(Math.min(Math.max(v, 0), 0.99))} step={0.1} />
            <Field label="Seed" value={s.noise.seed} onChange={setN('seed')} step={1} />
          </div>
        </>
      )}
      {built.error && <p className="error small">{built.error}</p>}
      {built.series && <button className="link" onClick={download}>Reeks downloaden als CSV</button>}
    </>
  )
}
