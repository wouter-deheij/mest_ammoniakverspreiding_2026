import { useMemo, useState } from 'react'
import { ExportBar } from '../components/ExportBar'
import { Plot } from '../components/Plot'
import { ANIMALS, RAV_SOURCE, type AnimalGroup } from '../core/models/animals'
import type { Basis, RavMode } from '../core/models/ravTechniques'
import { RavModeSelect } from '../components/AnimalPanel'
import type { RavRow } from '../core/models/ravCompare'
import { useWorkerTask } from '../hooks/useWorkerTask'
import { Metric } from './KelderPage'
import { useFarm } from '../state/farm'
import { useNav } from '../state/nav'

const GROUPS: AnimalGroup[] = ['Rundvee', 'Varkens', 'Pluimvee', 'Kleinvee', 'Paarden']
const BASIS_COLOR: Record<Basis, string> = { omschrijving: '#00d4aa', gekalibreerd: '#4ea8de', aanname: '#f59e0b' }
const BASIS_TEXT: Record<Basis, string> = {
  omschrijving: 'getal uit de Rav-omschrijving',
  gekalibreerd: 'gekalibreerd op metingen',
  aanname: 'aanname (te toetsen)',
}
const GROUP_COLOR: Record<AnimalGroup, string> = { Rundvee: '#00d4aa', Varkens: '#ff6b9d', Pluimvee: '#f59e0b', Kleinvee: '#a78bfa', Paarden: '#4ea8de' }

export function TechniqueChips({ techniques }: { techniques: RavRow['techniques'] }) {
  if (!techniques.length) return <span className="muted small">geen techniek herkend</span>
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 4 }}>
      {techniques.map((t) => (
        <span key={t.id} title={`${t.how} — ${BASIS_TEXT[t.basis]}`}
          style={{ border: `1px solid ${BASIS_COLOR[t.basis]}`, color: BASIS_COLOR[t.basis], borderRadius: 10, padding: '0 7px', fontSize: 11, whiteSpace: 'nowrap' }}>
          {t.label}
        </span>
      ))}
    </span>
  )
}

const pct = (v: number) => `${v >= 0 ? '' : '−'}${Math.abs(v).toFixed(0)} %`

/** Alle Rav-systemen mechanistisch doorgerekend en vergeleken met de Rav-factoren (docs/03 G9). */
const round = (v: number, d: number) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : NaN)

export function RavSystemsPage() {
  const [group, setGroup] = useState<'alle' | AnimalGroup>('alle')
  const [onlyCovered, setOnlyCovered] = useState(true)
  const [sort, setSort] = useState<'code' | 'verschil'>('code')
  const [mode, setMode] = useState<RavMode>('rav')
  // R1: verfijnen op diersoort, techniek en zoekterm (code of omschrijving)
  const [animal, setAnimal] = useState('alle')
  const [tech, setTech] = useState('alle')
  const [q, setQ] = useState('')
  const { setFarm } = useFarm()
  const nav = useNav()
  const ids = useMemo(() => ANIMALS.filter((a) => group === 'alle' || a.group === group).map((a) => a.id), [group])
  const task = useWorkerTask('ravCompare', useMemo(() => ({ ids, mode }), [ids, mode]))
  const data = task.data
  const rows = useMemo(() => {
    if (!data) return []
    const term = q.trim().toLowerCase()
    const r = data.rows.filter((x) => (!onlyCovered || x.techniques.length)
      && (animal === 'alle' || x.animalId === animal)
      && (tech === 'alle' || x.techniques.some((t) => t.id === tech))
      && (!term || x.code.toLowerCase().includes(term) || x.description.toLowerCase().includes(term)))
    return sort === 'verschil' ? [...r].sort((a, b) => Math.abs(b.modelReduction - b.ravReduction) - Math.abs(a.modelReduction - a.ravReduction)) : r
  }, [data, onlyCovered, sort, animal, tech, q])
  const techOptions = useMemo(() => {
    const m = new Map<string, string>()
    data?.rows.forEach((r) => r.techniques.forEach((t) => m.set(t.id, t.label)))
    return [...m].sort((a, b) => a[1].localeCompare(b[1], 'nl'))
  }, [data])
  // samenvatting van de selectie
  const sel = useMemo(() => {
    const v = rows.filter((r) => r.techniques.length && Number.isFinite(r.modelReduction) && Number.isFinite(r.ravReduction))
    const n = v.length
    if (!n) return null
    const mx = v.reduce((q, r) => q + r.ravReduction, 0) / n
    const my = v.reduce((q, r) => q + r.modelReduction, 0) / n
    const sxy = v.reduce((q, r) => q + (r.ravReduction - mx) * (r.modelReduction - my), 0)
    const sxx = v.reduce((q, r) => q + (r.ravReduction - mx) ** 2, 0)
    const syy = v.reduce((q, r) => q + (r.modelReduction - my) ** 2, 0)
    return { n, mae: v.reduce((q, r) => q + Math.abs(r.modelReduction - r.ravReduction), 0) / n, bias: my - mx, r: sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN }
  }, [rows])
  const filtered = animal !== 'alle' || tech !== 'alle' || q.trim() !== ''
  const open = (r: RavRow) => { setFarm({ animalId: r.animalId, ravCode: r.code, ravMode: mode }); nav('stal') }
  const s = data?.summary
  const animalLabel = (id: string) => ANIMALS.find((a) => a.id === id)?.label ?? id
  const groupOf = (id: string) => ANIMALS.find((a) => a.id === id)!.group

  return (
    <div className="page">
      <aside className="inputs">
        <h3>Rav-systemen mechanistisch</h3>
        <p className="small muted">
          Elke Rav-omschrijving wordt met trefwoorden en getallen vertaald naar technieken; elke techniek past
          modelparameters aan (kelderoppervlak, luchtuitwisseling door het rooster, laagdikte urine, pH,
          TAN, temperatuur, luchtwasser). De emissie volgt dan uit het model, niet uit de Rav-factor.
        </p>
        <label className="field"><span>Diergroep</span>
          <select value={group} onChange={(e) => { setGroup(e.target.value as typeof group); setAnimal('alle') }}>
            <option value="alle">Alle diersoorten</option>
            {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
        <label className="field"><span>Diersoort</span>
          <select value={animal} onChange={(e) => setAnimal(e.target.value)}>
            <option value="alle">Alle in de diergroep</option>
            {ANIMALS.filter((a) => group === 'alle' || a.group === group).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </label>
        <label className="field"><span>Techniek</span>
          <select value={tech} onChange={(e) => setTech(e.target.value)}>
            <option value="alle">Alle technieken</option>
            {techOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="field"><span>Zoeken <em>(code of omschrijving)</em></span>
          <input value={q} placeholder="bijv. A 1.13 of luchtwasser" onChange={(e) => setQ(e.target.value)} />
        </label>
        <RavModeSelect value={mode} onChange={setMode} />
        <label className="field check"><input type="checkbox" checked={onlyCovered} onChange={(e) => setOnlyCovered(e.target.checked)} /> <span>Alleen systemen met een herkende techniek</span></label>
        <label className="field"><span>Sorteren</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="code">Op Rav-code</option>
            <option value="verschil">Grootste verschil eerst</option>
          </select>
        </label>
        <h4>Basis van de modelkeuze</h4>
        {(Object.keys(BASIS_COLOR) as Basis[]).map((b) => (
          <p key={b} className="small" style={{ margin: '2px 0' }}><span style={{ color: BASIS_COLOR[b] }}>●</span> {BASIS_TEXT[b]}</p>
        ))}
        <p className="small muted">
          Snel doorgerekend: stal met klimaatmodel op elke 15e dag van de profielreeks, zoals de kalibratie. Reductie
          = 1 − systeem / traditioneel, voor Rav en model elk t.o.v. het eigen traditionele systeem.
        </p>
      </aside>

      <section className="results">
        {task.error && <p className="error">{task.error}</p>}
        {!data || !s ? <p className="muted"><span className="spinner" /> Rav-systemen doorrekenen…</p> : (
          <>
            <ExportBar
              name="rav_mechanistisch"
              title="StalEmissies 2026 — Rav-systemen mechanistisch"
              sheetName="Rav-systemen"
              columns={() => [
                { name: 'rav_code', values: rows.map((r) => r.code) },
                { name: 'diergroep', values: rows.map((r) => groupOf(r.animalId)) },
                { name: 'diersoort', values: rows.map((r) => animalLabel(r.animalId)) },
                { name: 'omschrijving', values: rows.map((r) => r.description) },
                { name: 'technieken', values: rows.map((r) => r.techniques.map((t) => t.label).join('; ')) },
                { name: 'basis_modelkeuze', values: rows.map((r) => [...new Set(r.techniques.map((t) => t.basis))].join('; ')) },
                { name: 'rav_kg_nh3_dp_jr', values: rows.map((r) => r.rav) },
                { name: 'rav_traditioneel_kg', values: rows.map((r) => r.ravTraditional) },
                { name: 'model_kg_nh3_dp_jr', values: rows.map((r) => round(r.model, 4)) },
                { name: 'model_traditioneel_kg', values: rows.map((r) => round(r.modelTraditional, 4)) },
                { name: 'rav_reductie_pct', values: rows.map((r) => round(r.ravReduction, 2)) },
                { name: 'model_reductie_pct', values: rows.map((r) => round(r.modelReduction, 2)) },
                { name: 'verschil_model_min_rav_pctpunt', values: rows.map((r) => round(r.modelReduction - r.ravReduction, 2)) },
              ]}
              extraSheets={() => [{
                name: 'Per techniek',
                filter: true,
                rows: [
                  ['techniek', 'systemen', 'gemiddeld_model_min_rav_pctpunt', 'gemiddeld_abs_verschil_pctpunt'],
                  ...s.perTechnique.map((t) => [t.label, t.n, round(t.bias, 2), round(t.mae, 2)]),
                ],
              }]}
              summary={[
                ['Diergroep', group],
                ['Diersoort', animal === 'alle' ? 'alle' : animalLabel(animal)],
                ['Techniek', tech === 'alle' ? 'alle' : techOptions.find(([id]) => id === tech)?.[1] ?? tech],
                ['Zoekterm', q.trim() || '–'],
                ['Alleen herkende techniek', onlyCovered ? 'ja' : 'nee'],
                ['Rav-effect', mode],
                ['Sortering', sort === 'code' ? 'op Rav-code' : 'grootste verschil eerst'],
                ['Systemen in export', String(rows.length)],
                ['Selectie: gemiddeld |model − Rav|', sel ? `${sel.mae.toFixed(1)} %-punt` : '–'],
                ['Selectie: model − Rav (bias)', sel ? `${sel.bias.toFixed(1)} %-punt` : '–'],
                ['Selectie: correlatie', sel && Number.isFinite(sel.r) ? sel.r.toFixed(2) : '–'],
                ['Alle systemen (herkend)', `${s.n} (${s.covered})`],
                ['Alle: gemiddeld absoluut verschil reductie', `${s.mae.toFixed(1)} %-punt`],
                ['Alle: correlatie Rav ↔ model', s.r.toFixed(2)],
                ['Tabblad Per techniek', 'over alle systemen van de diergroep, niet alleen de selectie'],
                ['Bron Rav', RAV_SOURCE.bron],
              ]}
            />
            <div className="metrics">
              <Metric label="Rav-systemen" value={String(s.n)} unit={`${s.covered} met herkende techniek (${((100 * s.covered) / Math.max(s.n, 1)).toFixed(0)} %)`} />
              <Metric label="Verschil in reductie" value={s.mae.toFixed(1)} unit="%-punt gemiddeld absoluut (model − Rav)" />
              <Metric label="Correlatie" value={Number.isFinite(s.r) ? s.r.toFixed(2) : '—'} unit="Rav-reductie ↔ modelreductie" />
              {filtered && (
                <Metric label={`Selectie (${rows.length} systemen)`} value={sel ? `${sel.mae.toFixed(1)} %-punt` : '–'}
                  unit={sel ? `gemiddeld |model − Rav| · model − Rav ${sel.bias >= 0 ? '+' : '−'}${Math.abs(sel.bias).toFixed(1)} %-punt · r ${Number.isFinite(sel.r) ? sel.r.toFixed(2) : '—'}` : 'geen systemen met herkende techniek'} />
              )}
            </div>

            <Plot
              data={[
                ...GROUPS.filter((g) => rows.some((r) => groupOf(r.animalId) === g)).map((g) => {
                  const sel = rows.filter((r) => groupOf(r.animalId) === g)
                  return {
                    type: 'scatter' as const, mode: 'markers' as const, name: g,
                    x: sel.map((r) => r.ravReduction), y: sel.map((r) => r.modelReduction),
                    text: sel.map((r) => `${r.code} (${animalLabel(r.animalId)})<br>${r.techniques.map((t) => t.label).join('<br>') || 'geen techniek'}`),
                    hovertemplate: '%{text}<br>Rav %{x:.0f} %, model %{y:.0f} %<extra></extra>',
                    marker: { color: GROUP_COLOR[g], size: 8, opacity: 0.8 },
                  }
                }),
                { type: 'scatter', mode: 'lines', name: '1 : 1', x: [-60, 100], y: [-60, 100], line: { color: '#7a8a9e', dash: 'dash', width: 1 }, hoverinfo: 'skip' },
              ]}
              layout={{
                title: { text: 'Emissiereductie t.o.v. traditioneel: Rav-factor tegen model<br><sub>op de stippellijn komen model en Rav overeen</sub>' },
                xaxis: { title: { text: 'Rav-reductie [%]' }, range: [-60, 100] },
                yaxis: { title: { text: 'Modelreductie [%]' }, range: [-60, 100] },
              }}
              style={{ height: 520 }}
            />

            <h3>Per techniek</h3>
            <table className="table">
              <thead><tr><th>Techniek</th><th>Systemen</th><th>Gemiddeld model − Rav</th><th>Gemiddeld |model − Rav|</th></tr></thead>
              <tbody>
                {s.perTechnique.map((t) => (
                  <tr key={t.id}>
                    <td>{t.label}</td>
                    <td>{t.n}</td>
                    <td style={{ color: Math.abs(t.bias) > 15 ? '#ff6b35' : Math.abs(t.bias) > 7 ? '#f59e0b' : '#00d4aa' }}>{t.bias >= 0 ? '+' : '−'}{Math.abs(t.bias).toFixed(0)} %-punt</td>
                    <td>{t.mae.toFixed(0)} %-punt</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="note">
              Positief = het model rekent meer reductie dan de Rav. Per techniek gemiddeld over alle systemen waarin hij voorkomt
              (combinaties tellen bij elke techniek mee).
            </p>

            <h3>Systemen ({rows.length})</h3>
            <table className="table">
              <thead><tr><th>Code</th><th>Diersoort</th><th>Omschrijving</th><th>Technieken in het model</th><th>Rav</th><th>Model</th><th>Reductie Rav</th><th>Reductie model</th><th></th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const d = r.modelReduction - r.ravReduction
                  return (
                    <tr key={`${r.animalId}-${r.code}`}>
                      <td style={{ whiteSpace: 'nowrap' }}>{r.code}</td>
                      <td className="small">{animalLabel(r.animalId)}</td>
                      <td className="small" title={r.description}>{r.description.length > 110 ? r.description.slice(0, 110) + '…' : r.description}</td>
                      <td><TechniqueChips techniques={r.techniques} /></td>
                      <td>{r.rav}</td>
                      <td>{r.model.toFixed(r.model < 1 ? 3 : 2)}</td>
                      <td>{pct(r.ravReduction)}</td>
                      <td style={{ color: Math.abs(d) > 20 ? '#ff6b35' : Math.abs(d) > 10 ? '#f59e0b' : '#00d4aa' }}>{pct(r.modelReduction)}</td>
                      <td><button className="link" title="Dit systeem kiezen voor het bedrijf en openen op het tabblad Stal" onClick={() => open(r)}>doorrekenen →</button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            <p className="note">
              <b>Interpretatie.</b> Luchtwassers komen vrijwel exact overeen: het rendement staat in de omschrijving en werkt op de
              uitgaande lucht. Waar de modelkeuze een aanname is, wijken model en Rav het meest af. Bij varkens geeft een kleiner
              emitterend mestoppervlak in het model minder reductie dan de Rav; dat wijst erop dat het varkensprofiel de vloer te
              zwaar laat wegen (~45 % van de emissie) en/of dat de Rav-factoren voor deze systemen gunstig zijn. Mestkoeling werkt in
              het model alleen via de temperatuur van de keldermest en blijft daardoor achter. Rav-factoren zijn wettelijke normen,
              geen meetgemiddelden; de vergelijking laat zien waar mechanisme en norm uiteenlopen, niet welke van de twee gelijk heeft.
              Bron: {RAV_SOURCE.bron}.
            </p>
          </>
        )}
      </section>
    </div>
  )
}
