import { useMemo, useState } from 'react'
import { ExportBar } from '../components/ExportBar'
import { Plot } from '../components/Plot'
import { downloadText } from '../components/ScenarioBar'
import { toast } from '../components/Toast'
import { animalById } from '../core/models/animals'
import { CALIBRATED } from '../core/models/calibrated'
import {
  ALL_TARGETS, CALIBRATED_ANIMALS, CURRENT, DAIRY_CONDITIONS, fitSummary, PARAM_SPECS, UNCALIBRATED, toCalibratedSource,
  type CalibParams, type GlobalKey, type TargetEval, type TargetGroup,
} from '../core/models/calibration'
import type { CalibrateArgs } from '../core/tasks'
import { runTask, useWorkerTask } from '../hooks/useWorkerTask'
import { Metric } from './KelderPage'
import { SeasonValidation } from './SeasonValidation'

const GROUPS: Record<TargetGroup, string> = { melkvee: 'Melkvee (WLR-metingen)', maatregel: 'Maatregelen', diersoort: 'Diersoorten (Rav traditioneel)' }
const fmt = (v: number, unit: string) => (unit === '%' || unit === '%/°C' ? v.toFixed(1) : Math.abs(v) < 1 ? v.toFixed(3) : v.toFixed(2))
const chi2 = (ev: TargetEval[]) => ev.reduce((s, e) => s + e.z * e.z, 0)

type RunResult = Awaited<ReturnType<typeof runTask<'calibrateTask'>>>['result']

export function CalibrationPage() {
  const status = useWorkerTask('calibrationStatus', useMemo(() => ({}), []))
  const [targets, setTargets] = useState<string[]>(ALL_TARGETS.map((t) => t.id))
  const [free, setFree] = useState<GlobalKey[]>(PARAM_SPECS.map((s) => s.key))
  const [priorWeight, setPriorWeight] = useState(1)
  const [run, setRun] = useState<RunResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState<'kalibratie' | 'validatie'>('kalibratie')

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

  const start = async () => {
    setBusy(true)
    try {
      const args: CalibrateArgs = { targets, free, priorWeight }
      const { result, ms } = await runTask('calibrateTask', args)
      setRun(result)
      toast(`Kalibratie klaar in ${(ms / 1000).toFixed(0)} s: χ² ${result.chi2Before.toFixed(0)} → ${result.chi2After.toFixed(1)}`, 'success')
    } catch (e) {
      toast(`Kalibratie mislukt: ${(e as Error).message}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  const s = status.data
  // weergave: eigen run als die er is, anders de opgeslagen kalibratie
  const shown = run
    ? { label: 'Eigen kalibratie', before: run.before, after: run.after, params: run.params as CalibParams, dairy: run.dairy, posterior: run.posterior, free }
    : s ? { label: `Opgeslagen kalibratie (${CALIBRATED.date})`, before: s.start, after: s.current, params: CURRENT, dairy: s.dairyCurrent, posterior: s.posterior, free: PARAM_SPECS.map((p) => p.key) } : null
  const dairyStart = s?.dairyStart

  return (
    <div className="page">
      <aside className="inputs">
        <h3>Kalibratie (M1)</h3>
        <p className="small muted">
          Gewogen kleinste kwadraten met een zwakke prior op de parameters. Melkvee bepaalt de globale
          parameters; daarna per maatregel de efficiëntie en per diersoort één factor op de bronsterkte.
          Een volledige run duurt ongeveer 20–30 s (in de achtergrond).
        </p>
        {(Object.keys(GROUPS) as TargetGroup[]).map((g) => (
          <div key={g}>
            <h3>{GROUPS[g]}</h3>
            {ALL_TARGETS.filter((t) => t.group === g).map((t) => (
              <label key={t.id} className="field check" title={t.source}>
                <input type="checkbox" checked={targets.includes(t.id)} onChange={() => setTargets(toggle(targets, t.id))} />
                {g === 'diersoort' ? t.label.split(' (')[0] : t.label}
              </label>
            ))}
          </div>
        ))}
        <h3>Vrije parameters (melkvee)</h3>
        {PARAM_SPECS.map((p) => (
          <label key={p.key} className="field check" title={p.source}>
            <input type="checkbox" checked={free.includes(p.key)} onChange={() => setFree(toggle(free, p.key))} />
            {p.label}
          </label>
        ))}
        <label className="field"><span>Gewicht van de prior <em>(0 = geen)</em></span>
          <input type="number" min={0} step={0.5} value={priorWeight} onChange={(e) => setPriorWeight(Math.max(parseFloat(e.target.value) || 0, 0))} />
        </label>
        <div className="btnrow">
          <button className="btn btn-primary" disabled={busy || targets.length === 0} onClick={start}>{busy ? 'Bezig…' : 'Kalibreer'}</button>
          {run && <button className="btn btn-ghost" onClick={() => setRun(null)}>Toon opgeslagen</button>}
        </div>
        {busy && <p className="small muted"><span className="spinner" /> Kalibreren… (melkvee → maatregelen → diersoorten in de keten)</p>}
        {run && (
          <div className="btnrow" style={{ marginTop: 8 }}>
            <button className="btn btn-sm" onClick={() => { downloadText('kalibratie.json', JSON.stringify(run, null, 2)); toast('kalibratie.json gedownload', 'success') }}>Resultaat JSON ↓</button>
            <button className="btn btn-sm" onClick={() => { downloadText('calibrated-waarden.json', toCalibratedSource(run)); toast('Waarden voor calibrated.ts gedownload', 'success') }}>Waarden voor calibrated.ts ↓</button>
          </div>
        )}
        <p className="small muted">
          Een eigen kalibratie verandert de andere tabbladen niet: die rekenen met de opgeslagen waarden in
          <code> src/core/models/calibrated.ts</code>. Overnemen = de gedownloade waarden daar plakken.
        </p>
      </aside>

      <section className="results">
        {/* B2: validatie apart van de kalibratie */}
        <div className="seg noprint" role="group" aria-label="Weergave" style={{ alignSelf: 'flex-start', marginBottom: 8, width: 'fit-content' }}>
          <button className={view === 'kalibratie' ? 'active' : ''} onClick={() => setView('kalibratie')}>Kalibratie (fit op doelen)</button>
          <button className={view === 'validatie' ? 'active' : ''} onClick={() => setView('validatie')}>Validatie (losse toetsen)</button>
        </div>
        {view === 'validatie' ? <SeasonValidation /> : <>
        {status.error && <p className="error">{status.error}</p>}
        {!shown ? <p className="muted"><span className="spinner" /> Doelen doorrekenen met de startwaarden en de opgeslagen kalibratie…</p> : (
          <>
            <ExportBar
              name="kalibratie"
              title="StalEmissies 2026 — kalibratie"
              columns={() => [
                { name: 'doel', values: shown.after.map((e) => e.label) },
                { name: 'eenheid', values: shown.after.map((e) => e.unit) },
                { name: 'doelwaarde', values: shown.after.map((e) => e.value) },
                { name: 'sigma', values: shown.after.map((e) => e.sd) },
                { name: 'model_start', values: shown.before.map((e) => e.model) },
                { name: 'model_gekalibreerd', values: shown.after.map((e) => e.model) },
                { name: 'z_gekalibreerd', values: shown.after.map((e) => e.z) },
                { name: 'bron', values: shown.after.map((e) => e.source) },
              ]}
              summary={[
                ['Kalibratie', shown.label],
                ['χ²', `${chi2(shown.before).toFixed(1)} → ${chi2(shown.after).toFixed(1)}`],
                ...PARAM_SPECS.map((p) => [p.label, `${(shown.params[p.key] * p.scale).toPrecision(3)} ${p.unit}`] as [string, string]),
              ]}
            />
            <div className="metrics">
              {(() => {
                const fs = fitSummary(shown.after, shown.free)
                const nP = fs.reduce((a, g) => a + g.nParams, 0)
                return <Metric label={shown.label} value={chi2(shown.after).toFixed(1)} unit={`χ² (start ${chi2(shown.before).toFixed(0)}; ${shown.after.length} doelen, ${nP} parameters: vrijheidsgraden ${shown.after.length - nP}, dus geen toets van het model)`} />
              })()}
              <Metric label="Melkvee (WLR 1286: 13,9 ± 0,9)" value={shown.dairy.E.toFixed(1)} unit={`kg NH₃/dp/jaar (start ${dairyStart?.E.toFixed(1) ?? '…'})`} />
              <Metric label="Vloer / kelder melkvee" value={`${shown.dairy.floorShare_pct.toFixed(0)} / ${(100 - shown.dairy.floorShare_pct).toFixed(0)}`} unit={`% (start ${dairyStart?.floorShare_pct.toFixed(0) ?? '…'} / ${dairyStart ? (100 - dairyStart.floorShare_pct).toFixed(0) : '…'}; doel 70 / 30)`} />
              <Metric label="Temperatuureffect" value={shown.dairy.Teffect_pct_per_C.toFixed(1)} unit="%/°C (gemeten 1,5)" />
              {(() => {
                // B1: hoe goed passen de doelen, en welke doelen trekken de fit
                const ev = shown.after
                const n1 = ev.filter((e) => Math.abs(e.z) <= 1).length
                const n2 = ev.filter((e) => Math.abs(e.z) <= 2).length
                const tot = chi2(ev)
                const top = [...ev].sort((a, b) => b.z * b.z - a.z * a.z).slice(0, 3)
                return (
                  <>
                    <Metric label="Doelen binnen 1σ / 2σ" value={`${n1} / ${n2}`} unit={`van ${ev.length} doelen (verwacht bij een goede fit ~68 / 95 %)`} />
                    <Metric label="Grootste bijdrage aan χ²" value={top[0] ? `${(100 * top[0].z * top[0].z / Math.max(tot, 1e-12)).toFixed(0)} %` : '–'}
                      unit={top.map((e) => `${e.label.split(' (')[0]} (z ${e.z.toFixed(1)})`).join(' · ')} />
                  </>
                )
              })()}
            </div>

            <p className="note">
              Melkvee onder meetcondities van WLR 1286: buitentemperatuur gemiddeld {DAIRY_CONDITIONS.T_out_mean_C} °C (± {DAIRY_CONDITIONS.T_out_amp_C} °C seizoen,
              dagweer σ {DAIRY_CONDITIONS.T_noise_C} °C), {DAIRY_CONDITIONS.floorArea_m2} m² vloer per dier, kelder-TAN {DAIRY_CONDITIONS.pitTAN_gN_kg} g N/kg, pH {DAIRY_CONDITIONS.pitPH}.
              Het stalklimaatmodel geeft gemiddeld {shown.dairy.T_in_mean_C.toFixed(1)} °C in de stal (gemeten 14,6) en {shown.dairy.Q_mean_m3_h.toFixed(0)} m³/h/dier
              (gemeten 1290). Het temperatuureffect is de regressie van ln(dagemissie) op de buitentemperatuur, zoals in WLR 744. Diersoorten
              worden beoordeeld met de volledige keten (365 dagen, buitentemperatuur, profielinstellingen), zoals in het tabblad Keten.
            </p>

            <Plot
              data={[
                { type: 'bar', orientation: 'h', name: 'Startwaarden', y: shown.before.map((e) => e.label.split(' (')[0]), x: shown.before.map((e) => Math.max(Math.min(e.z, 15), -15)), marker: { color: '#7a8a9e' } },
                { type: 'bar', orientation: 'h', name: 'Gekalibreerd', y: shown.after.map((e) => e.label.split(' (')[0]), x: shown.after.map((e) => e.z), marker: { color: '#00d4aa' } },
              ]}
              layout={{
                title: { text: 'Gestandaardiseerde afwijking (model − doel) / σ<br><sub>startwaarden afgekapt op ±15; grijze band = ±1 σ</sub>' },
                barmode: 'group', xaxis: { title: { text: 'z' }, zeroline: true }, yaxis: { autorange: 'reversed', automargin: true },
                shapes: [{ type: 'rect', xref: 'x', yref: 'paper', x0: -1, x1: 1, y0: 0, y1: 1, fillcolor: 'rgba(122,138,158,0.12)', line: { width: 0 }, layer: 'below' }],
                margin: { l: 220 },
              }}
              style={{ height: 620 }}
            />

            <Plot
              data={[{
                type: 'scatter', mode: 'markers', name: 'Gekalibreerd',
                x: shown.after.map((e) => (e.value !== 0 ? e.model / e.value : null)), y: shown.after.map((e) => e.label.split(' (')[0]),
                error_x: { type: 'data', array: shown.after.map((e) => (e.value !== 0 ? e.sd / Math.abs(e.value) : 0)), color: '#7a8a9e', thickness: 1 },
                marker: { size: 8, color: shown.after.map((e) => (Math.abs(e.z) > 2 ? '#ff6b35' : Math.abs(e.z) > 1 ? '#f59e0b' : '#00d4aa')) },
                text: shown.after.map((e) => `doel ${fmt(e.value, e.unit)} ± ${fmt(e.sd, e.unit)} ${e.unit}<br>model ${fmt(e.model, e.unit)} ${e.unit}<br>z ${e.z.toFixed(2)}`),
                hovertemplate: '%{y}<br>%{text}<extra></extra>',
              }]}
              layout={{
                title: { text: 'Model ÷ doel per kalibratiedoel<br><sub>balk = ±σ van het doel; groen binnen 1σ, oranje 1–2σ, rood > 2σ; doelen met waarde 0 (mestschuif) alleen in de tabel</sub>' },
                xaxis: { title: { text: 'model / doel' } }, yaxis: { autorange: 'reversed', automargin: true },
                shapes: [{ type: 'line', xref: 'x', yref: 'paper', x0: 1, x1: 1, y0: 0, y1: 1, line: { color: '#7a8a9e', dash: 'dot' } }],
                margin: { l: 220 }, showlegend: false,
              }}
              style={{ height: 620 }}
            />

            <h3>Vrijheidsgraden</h3>
            <table className="table">
              <thead><tr><th>Groep</th><th>Doelen</th><th>Vrije parameters</th><th>Doelen − parameters</th><th>Betekenis</th></tr></thead>
              <tbody>
                {fitSummary(shown.after, shown.free).map((g) => (
                  <tr key={g.group}><td>{g.label}</td><td>{g.nTargets}</td><td>{g.nParams}</td><td>{g.dof}</td><td className="small">{g.note}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="small muted">
              Bij 0 of minder vrijheidsgraden zegt een lage χ² niets over de kwaliteit van het model: de doelen worden per constructie
              gehaald. Of het model klopt, blijkt alleen uit metingen die niet in de fit zitten (Validatie).
              {shown.posterior.ok && <> De melkveedoelen leggen effectief <b>{shown.posterior.effectiveParams.toFixed(1)}</b> van de {shown.posterior.params.length} globale
                parameters vast (Σ informatie uit de doelen); de rest volgt uit de prior.</>}
            </p>

            <h3>Parameters</h3>
            <table className="table">
              <thead><tr><th>Parameter</th><th>Start (prior)</th><th>Gekalibreerd</th><th>95 %-interval (posterior)</th><th>Informatie uit de doelen</th><th>Eenheid</th><th>Bron / onderbouwing</th></tr></thead>
              <tbody>
                {PARAM_SPECS.map((p) => {
                  const q = shown.posterior.ok ? shown.posterior.params.find((x) => x.key === p.key) : undefined
                  return (
                    <tr key={p.key}>
                      <td>{p.label}</td>
                      <td>{(UNCALIBRATED[p.key] * p.scale).toPrecision(3)}{p.key === 'pitSurfacePH_offset' ? ` (prior ${p.prior})` : ''}</td>
                      <td><b>{(shown.params[p.key] * p.scale).toPrecision(3)}</b></td>
                      <td>{q ? `${q.lo95.toPrecision(3)} – ${q.hi95.toPrecision(3)}` : '—'}</td>
                      <td title="1 − σ²_posterior/σ²_prior: deel van de priorvariantie dat de doelen wegnemen">{q ? `${Math.round(100 * Math.max(q.dataInfo, 0))} %` : '—'}</td>
                      <td>{p.unit}</td>
                      <td className="small">{p.source}</td>
                    </tr>
                  )
                })}
                <tr><td>Efficiëntie water sproeien</td><td>1</td><td><b>{shown.params.waterEfficiency.toFixed(2)}</b></td><td>fractie plassen weg per beurt</td><td className="small">Gefit op WLR 1304 (−37 tot −40 %)</td></tr>
                <tr><td>Efficiëntie mestschuif</td><td>1</td><td><b>{shown.params.scraperEfficiency.toFixed(2)}</b></td><td>fractie plassen weg per beurt</td><td className="small">Gefit op WLR 1304: geen significant effect op roostervloer (urinefilm blijft)</td></tr>
                <tr><td>Efficiëntie spoelen (Rav)</td><td>1</td><td><b>{shown.params.flushEfficiency.toFixed(2)}</b></td><td>fractie plassen weg per beurt</td><td className="small">Gefit op spoelen roostervloer: max. −17 % (De Boer et al. 1994; Ogink & Kroodsma 1996)</td></tr>
              </tbody>
            </table>
            <p className="small muted">
              Posterior: Laplace-benadering rond de kalibratie (Hessiaan van χ² inclusief prior, centrale differenties; covariantie 2·H⁻¹;
              log-parameters in ln-ruimte). Informatie ≈ 0 % betekent dat de doelen de parameter niet vastleggen: de waarde is de prior.
              {shown.posterior.ok ? (() => {
                const c = shown.posterior.corr
                const ps = shown.posterior.params
                let best = { r: 0, a: '', b: '' }
                for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) if (Math.abs(c[i][j]) > Math.abs(best.r)) best = { r: c[i][j], a: ps[i].label, b: ps[j].label }
                return best.a ? ` Sterkste correlatie: ${best.a} en ${best.b} (r = ${best.r.toFixed(2)}).` : ''
              })() : ` ${shown.posterior.message}`}
              {' '}De mestschuif krijgt efficiëntie ≈ 0: het model kan het gemeten "geen effect" alleen halen door het mechanisme uit te zetten.
              Het model voorspelt bij schuiven een reductie die in de metingen ontbreekt (waarschijnlijk de urinefilm die na het schuiven
              achterblijft en emitteert); dat is een modelbeperking, geen eigenschap van de schuif.
            </p>
            {run && run.atBound.length > 0 && <p className="error small">Tegen een grens: {run.atBound.join(', ')}. Dat wijst op een structurele afwijking van het model of een te smalle grens.</p>}

            <h3>Diersoortfactoren (bronsterkte vloer + kelderoppervlak)</h3>
            <table className="table">
              <thead><tr><th>Diersoort</th><th>Factor</th><th>Model start</th><th>Model gekalibreerd</th><th>Rav traditioneel</th></tr></thead>
              <tbody>
                {CALIBRATED_ANIMALS.map((a) => {
                  const b = shown.before.find((e) => e.id === `animal_${a.id}`)
                  const e = shown.after.find((x) => x.id === `animal_${a.id}`)
                  return (
                    <tr key={a.id}>
                      <td>{a.label}</td>
                      <td><b>{(shown.params.animalFactor[a.id] ?? 1).toFixed(2)}</b></td>
                      <td>{b ? fmt(b.model, b.unit) : '—'}</td>
                      <td>{e ? fmt(e.model, e.unit) : '—'}</td>
                      <td>{animalById(a.id) && e ? fmt(e.value, e.unit) : '—'} <span className="muted small">{a.ravTraditional}</span></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            <h3>Doelen</h3>
            <table className="table">
              <thead><tr><th>Doel</th><th>Doelwaarde ± σ</th><th>Start</th><th>Gekalibreerd</th><th>z</th><th>Bron</th></tr></thead>
              <tbody>
                {shown.after.map((e, i) => (
                  <tr key={e.id}>
                    <td>{e.label}{e.group !== 'melkvee' && <span className="muted small"> · per constructie</span>}</td>
                    <td>{fmt(e.value, e.unit)} ± {fmt(e.sd, e.unit)} <span className="muted small">{e.unit}</span></td>
                    <td>{fmt(shown.before[i].model, e.unit)}</td>
                    <td><b>{fmt(e.model, e.unit)}</b></td>
                    <td style={{ color: Math.abs(e.z) > 2 ? '#ff6b35' : Math.abs(e.z) > 1 ? '#f59e0b' : '#00d4aa' }}>{e.z.toFixed(2)}</td>
                    <td className="small">{e.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <p className="note">
              <b>Interpretatie.</b> De kelder was zonder kalibratie te zwak (vloer ~95 % van de emissie); een hogere pH aan het
              mestoppervlak (CO₂-ontgassing) brengt de verdeling naar ~70/30. Het temperatuureffect klopt pas met het stalklimaatmodel:
              de keldermest reageert met een tijdconstante van enkele maanden nauwelijks op dagweer, en bij natuurlijke ventilatie
              neemt het verschil stal − buiten af als het warmer wordt. Water sproeien werkt in het model als een gedeeltelijke
              verwijdering van de plassen; bij de mestschuif blijft vrijwel alles als film achter. De diersoortfactoren compenseren
              onzekere profielwaarden (oppervlakken, laagdikte, TAN): een factor ver van 1 betekent dat het profiel het meest onzeker is.
              Rav-factoren zijn wettelijke normen, geen meetgemiddelden.
            </p>
          </>
        )}
        <p className="small muted">Hoe goed het model het doet op metingen die niet (of maar deels) in de fit zitten: zie <button type="button" className="link" onClick={() => setView('validatie')}>Validatie →</button></p>
        </>}
      </section>
    </div>
  )
}
