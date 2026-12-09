import { useCallback, useMemo, useState } from 'react'
import { useAnimalSync, useFarm } from '../state/farm'
import { ScenarioBar } from '../components/ScenarioBar'
import { ANIMALS, animalById, applyAnimalToKelder } from '../core/models/animals'
import { toast } from '../components/Toast'
import { usePageState } from '../hooks/usePageState'
import { Field } from '../components/Field'
import { Plot } from '../components/Plot'
import { ExportBar } from '../components/ExportBar'
import { CumulativePlot } from '../components/CumulativePlot'
import { buildSeries, defaultSeriesSpec, SeriesPanel, type SeriesSpec } from '../components/SeriesPanel'
import { KELDER_DEFAULTS_2026, runKelder2026, type KelderConfig2026 } from '../core/models/kelder'
import { Metric } from './KelderPage'
import { fractionNH3 } from '../core/chemistry'
import { sig } from '../components/deposition'

/** "120:0.8, 250:0.8" → [{day:120, fraction:0.8}, ...] */
function parseEmptying(s: string): { day: number; fraction: number }[] {
  return s.split(/[,;]/).map((p) => p.trim()).filter(Boolean).map((p) => {
    const [d, f] = p.split(':').map((v) => parseFloat(v))
    return { day: d, fraction: Number.isFinite(f) ? f : 1 }
  }).filter((e) => Number.isFinite(e.day))
}

export function Kelder2026Page() {
  // gedeeld bedrijf (T2): diersoort en aantal dieren gelijk op alle tabbladen
  const shared = useFarm()
  const sf = shared.farm
  const setShared = shared.setFarm
  const [cLocal, setCLocal] = useState<KelderConfig2026>(() => applyAnimalToKelder(KELDER_DEFAULTS_2026, animalById('melkkoe')!))
  const c = useMemo<KelderConfig2026>(() => ({ ...cLocal, n_animals: sf.nAnimals }), [cLocal, sf.nAnimals])
  const setC = useCallback((n: KelderConfig2026) => { setCLocal(n); setShared({ nAnimals: n.n_animals }) }, [setShared])
  const [appliedAnimal, setAppliedAnimal] = useState('melkkoe')
  const [spec, setSpec] = useState<SeriesSpec>(defaultSeriesSpec({ seasonal: { T_start: 6, T_middle: 18, tan_start: 2.5, tan_end: 2.5, pH_mean: 7.6, pH_trend: 0 }, noise: { tan: 0, pH: 0.05, T_C: 1, rho: 0.8, seed: 42 } }))
  const [emptyStr, setEmptyStr] = useState('120:0.8, 250:0.8')
  // profiel toepassen als de diersoort hier of op een ander tabblad verandert (alleen dieren met drijfmest)
  useAnimalSync(sf.animalId, appliedAnimal, setAppliedAnimal, (a) => {
    if (a.pitArea_m2 === 0) return
    setC({ ...applyAnimalToKelder(c, a), n_animals: sf.nAnimals })
    setSpec({ ...spec, seasonal: { ...spec.seasonal, T_profile: 'sinus', T_start: a.T_start_C, T_middle: a.T_middle_C, pH_mean: a.pitPH } })
  })
  const noPit = (animalById(sf.animalId)?.pitArea_m2 ?? 1) === 0
  const scen = usePageState({ c: [c, setC], spec: [spec, setSpec], emptyStr: [emptyStr, setEmptyStr], animal: [appliedAnimal, setAppliedAnimal] } as const)
  const set = (k: keyof KelderConfig2026) => (v: number) => setC({ ...c, [k]: v })

  const built = useMemo(() => buildSeries(spec), [spec])
  const days = built.series ? built.series.day.length : 0
  const r = useMemo(() => {
    const se = built.series
    if (!se) return null
    // modeltijd t = 0 .. N; dag k van de reeks geldt op t = k − startdag
    const env = { day: se.day.map((d) => d - se.day[0]), pH: se.pH, T_C: se.T_C }
    return runKelder2026({ ...c, emptying: parseEmptying(emptyStr) }, env, Math.max(days, 2))
  }, [c, built, days, emptyStr])
  if (!r) {
    return (
      <div className="page">
        <aside className="inputs"><h3>Omgeving (pH, T in de kelder)</h3><SeriesPanel value={spec} onChange={setSpec} uses={{ tan: false }} /></aside>
        <section className="results"><p className="error">{built.error}</p></section>
      </div>
    )
  }
  const L = r.time.length - 1

  return (
    <div className="page">
      <aside className="inputs">
        <ScenarioBar page="kelder" state={scen.state} defaults={scen.defaults} onLoad={scen.load} />
        <h3>Dieren en mest</h3>
        <label className="field"><span>Diersoort (mestsamenstelling uit de excretie)</span>
          <select value={noPit ? '' : sf.animalId} onChange={(e) => {
            const a = animalById(e.target.value)
            if (!a) return
            if (a.pitArea_m2 === 0) { toast(`${a.label}: geen mestkelder (vaste mest); kies een dier met drijfmest`, 'error'); return }
            setShared({ animalId: a.id, ravCode: a.ravTraditional, nAnimals: a.n })
            toast(`Kelder: ${a.label}`, 'success')
          }}>
            {noPit && <option value="">— {animalById(sf.animalId)?.label}: geen mestkelder —</option>}
            {ANIMALS.filter((a) => a.pitArea_m2 > 0).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </label>
        <Field label="Aantal dieren" value={c.n_animals} onChange={set('n_animals')} step={1} />
        <Field label="Mestproductie" unit="kg/dier/dag" value={c.production_kg_per_animal_day} onChange={set('production_kg_per_animal_day')} />
        <Field label="TAN verse mest" unit="g N/kg" value={c.tan_in} onChange={set('tan_in')} step={0.05} />
        <Field label="Ureum verse mest" unit="g N/kg" value={c.urea_in} onChange={set('urea_in')} step={0.05} />
        <Field label="Organische N" unit="g N/kg" value={c.orgN_in} onChange={set('orgN_in')} step={0.05} />
        <h3>Kelder</h3>
        <Field label="Mestoppervlak" unit="m²/dier" value={c.pitArea_m2_per_animal} onChange={set('pitArea_m2_per_animal')} />
        <Field label="Startinhoud" unit="ton" value={c.initial.mass_kg / 1000} onChange={(v) => setC({ ...c, initial: { ...c.initial, mass_kg: v * 1000 } })} step={10} />
        <Field label="Luchtsnelheid boven mest" unit="m/s" value={c.headspaceAirVelocity_m_s} onChange={set('headspaceAirVelocity_m_s')} step={0.01} />
        <Field label="Uitwisseling via roosters" unit="m³/h per m²" value={c.slatExchange_m3_per_h_per_m2} onChange={set('slatExchange_m3_per_h_per_m2')} step={1} />
        <Field label="NH₃ stallucht" unit="µg/m³" value={c.barnAir_ug_per_m3} onChange={set('barnAir_ug_per_m3')} step={100} />
        <label className="field"><span>Leegpompen <em>[dag:fractie, …]</em></span>
          <input value={emptyStr} onChange={(e) => setEmptyStr(e.target.value)} />
        </label>
        <h3>Omgeving (pH, T in de kelder)</h3>
        <SeriesPanel value={spec} onChange={setSpec} uses={{ tan: false }} />
        <p className="small muted">TAN wordt in de kelder berekend; alleen pH en temperatuur uit de reeks worden gebruikt. Leegpompdagen tellen vanaf de startdag.</p>
      </aside>
      <section className="results">
        {!r.success ? <p className="error">Simulatie mislukt: {r.message}</p> : (
          <>
            <ExportBar
              name="kelder"
              title="StalEmissies 2026 — mestkelder"
              columns={() => [
                { name: 'dag', values: r.time },
                { name: 'massa_kg', values: r.mass_kg },
                { name: 'TAN_gN_kg', values: r.tan },
                { name: 'ureum_gN_kg', values: r.urea },
                { name: 'orgN_gN_kg', values: r.orgN },
                { name: 'pH', values: r.pH },
                { name: 'T_C', values: r.T_C },
                { name: 'E_gNH3_dag', values: r.emission_gNH3_per_day },
                { name: 'E_cumulatief_kgNH3', values: r.cumEmission_kgNH3 },
                { name: 'TAN_aanvoer_kgN_dag', values: r.tanFlux_kgN_per_day.inflow },
                { name: 'TAN_ureumhydrolyse_kgN_dag', values: r.tanFlux_kgN_per_day.hydrolysis },
                { name: 'TAN_mineralisatie_kgN_dag', values: r.tanFlux_kgN_per_day.mineralisation },
                { name: 'TAN_emissie_kgN_dag', values: r.tanFlux_kgN_per_day.emission },
              ]}
              summary={[
                ['Cumulatieve emissie', `${r.cumEmission_kgNH3[L].toFixed(0)} kg NH₃`],
                ['Aantal dieren', String(c.n_animals)],
                ['N-balans', `aanvoer ${r.balance.in_kgN.toFixed(0)} kg N; afgevoerd ${r.balance.removed_kgN.toFixed(0)}; geëmitteerd ${r.balance.emitted_kgN.toFixed(1)}`],
              ]}
            />
            <div className="metrics">
              <Metric label="Cumulatieve emissie" value={r.cumEmission_kgNH3[L].toFixed(0)} unit="kg NH₃" />
              <Metric label="Per dier (geschaald naar jaar)" value={((r.cumEmission_kgNH3[L] / c.n_animals) * (365 / days)).toFixed(2)} unit="kg NH₃/jaar" />
              {(() => {
                // C1: kengetallen van de kelder over de periode
                const mean = (a: number[]) => a.reduce((q, x) => q + x, 0) / a.length
                const area_m2 = c.pitArea_m2_per_animal * c.n_animals
                const h = r.mass_kg.map((m) => (area_m2 > 0 ? m / 1000 / area_m2 : NaN))
                const alpha = r.T_C.map((T, i) => 100 * fractionNH3(T, r.pH[i]))
                const perM2 = area_m2 > 0 ? (r.cumEmission_kgNH3[L] * 1000) / area_m2 / Math.max(days, 1) : NaN
                return (
                  <>
                    <Metric label="Emissie / N-aanvoer" value={`${(100 * r.balance.emitted_kgN / r.balance.in_kgN).toFixed(1)} %`} unit={`${r.balance.emitted_kgN.toFixed(0)} van ${r.balance.in_kgN.toFixed(0)} kg N`} />
                    <Metric label="Emissie per m² kelder" value={perM2.toFixed(2)} unit={`g NH₃/m²/dag · ${sig(area_m2)} m² mestoppervlak`} />
                    <Metric label="TAN begin → eind" value={`${r.tan[0].toFixed(2)} → ${r.tan[L].toFixed(2)}`} unit={`g N/kg · ureum eind ${r.urea[L].toFixed(2)}`} />
                    <Metric label="pH kelder" value={mean(r.pH).toFixed(2)} unit={`gemiddeld · min ${Math.min(...r.pH).toFixed(2)} · max ${Math.max(...r.pH).toFixed(2)}`} />
                    <Metric label="Keldermesttemperatuur" value={`${mean(r.T_C).toFixed(1)} °C`} unit={`min ${Math.min(...r.T_C).toFixed(1)} · max ${Math.max(...r.T_C).toFixed(1)} °C`} />
                    <Metric label="NH₃-fractie van de TAN" value={`${mean(alpha).toFixed(2)} %`} unit={`gemiddeld (pKa Emerson) · max ${Math.max(...alpha).toFixed(2)} %`} />
                    <Metric label="Mesthoogte" value={`${mean(h).toFixed(2)} m`} unit={`gemiddeld · max ${Math.max(...h).toFixed(2)} m (bij 1000 kg/m³)`} />
                    {(() => {
                      // C2: herkomst van de TAN over de periode (trapeziumregel)
                      const f = r.tanFlux_kgN_per_day
                      const integ = (a: number[]) => a.reduce((q, v, i) => (i ? q + 0.5 * (v + a[i - 1]) * (r.time[i] - r.time[i - 1]) : q), 0)
                      const [inn, hyd, min] = [integ(f.inflow), integ(f.hydrolysis), integ(f.mineralisation)]
                      const tot = inn + hyd + min
                      const pc = (v: number) => (tot > 0 ? `${((100 * v) / tot).toFixed(0)} %` : '–')
                      return <Metric label="Herkomst TAN (hydrolyse / aanvoer / mineralisatie)" value={`${pc(hyd)} / ${pc(inn)} / ${pc(min)}`} unit={`van ${sig(tot)} kg N TAN gevormd of aangevoerd; emissie ${sig(integ(f.emission))} kg N`} />
                    })()}
                    <Metric label="N-balans sluit tot" value={Math.abs(r.balance.closure_rel).toExponential(0)} unit="relatief" />
                  </>
                )
              })()}
            </div>
            <p className="note">
              N-balans: aanvoer {r.balance.in_kgN.toFixed(0)} kg N = in kelder {r.balance.inPit_kgN.toFixed(0)} + afgevoerd
              {' '}{r.balance.removed_kgN.toFixed(0)} + geëmitteerd {r.balance.emitted_kgN.toFixed(1)} kg N. De emissie volgt nu uit TAN, pH,
              temperatuur en mestoppervlak, via de kelderlucht en de roosters naar de stal.
            </p>
            <Plot
              data={[
                { x: r.time, y: r.emission_gNH3_per_day.map((g) => g / 1000), name: 'Emissie (kg NH₃/dag)', mode: 'lines' },
                { x: r.time, y: r.T_C, name: 'Temperatuur (°C)', mode: 'lines', yaxis: 'y2', line: { dash: 'dot' } },
              ]}
              layout={{
                title: { text: 'Emissie uit de kelder' }, xaxis: { title: { text: 'dag' } },
                yaxis: { title: { text: 'kg NH₃/dag' } }, yaxis2: { title: { text: '°C' }, overlaying: 'y', side: 'right' },
              }}
            />
            <CumulativePlot x={r.time} series={[{ name: 'Kelder', y: r.cumEmission_kgNH3 }]} nAnimals={c.n_animals} title="Cumulatieve emissie uit de kelder" />
            <Plot
              data={[
                { x: r.time, y: r.tan, name: 'TAN', mode: 'lines' },
                { x: r.time, y: r.urea, name: 'Ureum', mode: 'lines' },
                { x: r.time, y: r.orgN, name: 'Organische N', mode: 'lines' },
              ]}
              layout={{ title: { text: 'Concentraties' }, xaxis: { title: { text: 'dag' } }, yaxis: { title: { text: 'g N/kg' } } }}
            />
            {(() => {
              const f = r.tanFlux_kgN_per_day
              const net = r.time.map((_, i) => f.inflow[i] + f.hydrolysis[i] + f.mineralisation[i] - f.emission[i])
              return (
                <Plot
                  data={[
                    { x: r.time, y: f.hydrolysis, name: 'Ureumhydrolyse', mode: 'lines', stackgroup: 'bron', line: { width: 0.5, color: '#f59e0b' } },
                    { x: r.time, y: f.inflow, name: 'Aanvoer TAN met de mest', mode: 'lines', stackgroup: 'bron', line: { width: 0.5, color: '#4ea8de' } },
                    { x: r.time, y: f.mineralisation, name: 'Mineralisatie organische N', mode: 'lines', stackgroup: 'bron', line: { width: 0.5, color: '#00d4aa' } },
                    { x: r.time, y: f.emission.map((v) => -v), name: 'Emissie (NH₃-N)', mode: 'lines', fill: 'tozeroy', line: { width: 0.5, color: '#ff6b35' } },
                    { x: r.time, y: net, name: 'Netto verandering TAN-voorraad', mode: 'lines', line: { color: '#e2e8f0', width: 1.5, dash: 'dot' } },
                  ]}
                  layout={{
                    title: { text: 'TAN-balans van de kelder per dag<br><sub>boven nul: TAN erbij; onder nul: emissie; leegpompen staat er niet in</sub>' },
                    xaxis: { title: { text: 'dag' } }, yaxis: { title: { text: 'kg N/dag' }, zeroline: true },
                  }}
                />
              )
            })()}
            <Plot
              data={[{ x: r.time, y: r.mass_kg.map((m) => m / 1000), name: 'Inhoud', mode: 'lines', fill: 'tozeroy' }]}
              layout={{ title: { text: 'Kelderinhoud' }, xaxis: { title: { text: 'dag' } }, yaxis: { title: { text: 'ton' } } }}
              style={{ height: 260 }}
            />
          </>
        )}
      </section>
    </div>
  )
}
