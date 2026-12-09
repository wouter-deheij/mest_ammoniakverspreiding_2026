import { useMemo } from 'react'
import { Plot } from '../components/Plot'
import { useWorkerTask } from '../hooks/useWorkerTask'

const SEASON_COLOR = { winter: '#4ea8de', lente: '#00d4aa', zomer: '#f59e0b', herfst: '#ff6b35' } as const

const STATUS = {
  ja: { label: 'onafhankelijk', color: '#00d4aa' },
  deels: { label: 'deels onafhankelijk', color: '#f59e0b' },
  nee: { label: 'geen toets (gefit)', color: '#7a8a9e' },
} as const

/** B2: één samenvattende tegel per toets, met de mate van onafhankelijkheid van de kalibratie */
function ToetsTile({ label, value, unit, status, why }: { label: string; value: string; unit: string; status: keyof typeof STATUS; why: string }) {
  const st = STATUS[status]
  return (
    <div className="metric" style={{ borderLeft: `3px solid ${st.color}` }} title={why}>
      <div className="metric-label">{label} · <span style={{ color: st.color }}>{st.label}</span></div>
      <div className="metric-value">{value}</div>
      <div className="metric-unit">{unit}</div>
      <div className="metric-unit" style={{ fontStyle: 'italic' }}>{why}</div>
    </div>
  )
}

/** Validatie met echt weer, los van de kalibratie (docs/03 G12, plan B2) */
export function SeasonValidation() {
  const task = useWorkerTask('seasonValidation', useMemo(() => ({}), []))
  const v = task.data
  return (
    <>
      <h3>Validatie: losse toetsen met KNMI-weer</h3>
      {task.error && <p className="error">{task.error}</p>}
      {!v ? <p className="muted"><span className="spinner" /> Toetsing doorrekenen…</p> : (() => {
        const noGraze = v.dairy.points.filter((p) => p.grazing_h === 0)
        const graze = v.dairy.points.filter((p) => p.grazing_h > 0)
        const mean = (a: number[]) => a.reduce((q, x) => q + x, 0) / Math.max(a.length, 1)
        const ng = (() => {
          const x = noGraze.map((p) => p.measured)
          const y = noGraze.map((p) => p.model)
          const mx = mean(x)
          const my = mean(y)
          const sxy = x.reduce((q, xi, i) => q + (xi - mx) * (y[i] - my), 0)
          const sxx = x.reduce((q, xi) => q + (xi - mx) ** 2, 0)
          const syy = y.reduce((q, yi) => q + (yi - my) ** 2, 0)
          return { rmse: Math.sqrt(mean(x.map((xi, i) => (y[i] - xi) ** 2))), r: sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN }
        })()
        return (
          <>
            <p className="note">
              Elke toets vergelijkt het model met metingen. Per toets staat erbij of die metingen buiten de fit vallen
              (<b style={{ color: STATUS.ja.color }}>onafhankelijk</b>), er deels in zitten (<b style={{ color: STATUS.deels.color }}>deels</b>)
              of juist gebruikt zijn om iets af te stellen (<b style={{ color: STATUS.nee.color }}>geen toets</b>). Alleen de eerste soort zegt echt iets over de voorspelkracht.
            </p>
            <div className="metrics">
              <ToetsTile label="Seizoensverloop stalemissie" status="ja" value={`${v.dairy.Teffect.model.toFixed(1)} / ${v.dairy.Teffect.measured.toFixed(1)} %/°C`}
                unit={`temperatuureffect model / gemeten over 83 meetdagen (WLR 1286); per dag zonder weiden RMSE ${ng.rmse.toFixed(1)} kg, r ${ng.r.toFixed(2)} (${noGraze.length} dagen)`}
                why="Kalibratie op het temperatuureffect van WLR 744 (+1,5 %/°C); het verloop over de meetdagen van WLR 1286 zit niet in de fit." />
              <ToetsTile label="Keldermesttemperatuur" status="deels" value={`RMSE ${v.pit.rmse.toFixed(2)} °C`}
                unit={`bias ${v.pit.bias >= 0 ? '+' : ''}${v.pit.bias.toFixed(2)} °C · 23 metingen in 3 kelders (WLR 1419/1486), weer Eelde`}
                why="Andere bedrijven en jaren dan de fit, maar de prior voor τ (55 d) is uit deze metingen afgeleid." />
              <ToetsTile label="Staltemperatuur" status="deels" value={`RMSE ${v.barn.rmse.toFixed(2)} °C`}
                unit={`bias ${v.barn.bias >= 0 ? '+' : ''}${v.barn.bias.toFixed(2)} °C · helling model ${v.barn.fit.model[0].toFixed(2)}, gemeten ${v.barn.fit.measured[0].toFixed(2)} per °C buiten`}
                why="Warmteproductie en ventilatiebereik zijn zo gekozen dat het gemiddelde verschil met WLR 1286 klopt; het verloop met de buitentemperatuur is de toets." />
              <ToetsTile label="Niveau stalemissie melkvee" status="nee" value={`${v.dairy.mean.model.toFixed(1)} / ${v.dairy.mean.measured.toFixed(1)}`}
                unit="kg NH₃/dp/jaar, model / gemeten (83 meetdagen)"
                why="Het gemiddelde van WLR 1286 (13,9 kg) is een kalibratiedoel." />
              <ToetsTile label="Weidedagen" status="nee" value={`${mean(graze.map((p) => p.model)).toFixed(1)} / ${mean(graze.map((p) => p.measured)).toFixed(1)}`}
                unit={`kg NH₃/dp/jaar, model / gemeten (${graze.length} dagen, gem. ${mean(graze.map((p) => p.grazing_h)).toFixed(1)} h weiden)`}
                why="Het effect van weiden op de vloeremissie (k ≈ 0) is op deze dagen gefit." />
            </div>
            <Plot
              data={[
                { x: v.barn.points.map((p) => p.T_out), y: v.barn.points.map((p) => p.T_in), text: v.barn.points.map((p) => `${p.loc} ${p.date}`), name: 'Gemeten (WLR 1286)', mode: 'markers', marker: { color: '#ff6b35', size: 7 }, hovertemplate: '%{text}<br>buiten %{x:.1f} °C, stal %{y:.1f} °C<extra></extra>' },
                (() => { const xs = [-3, 26]; return { x: xs, y: xs.map((x) => v.barn.fit.measured[0] * x + v.barn.fit.measured[1]), name: 'Regressie gemeten', mode: 'lines' as const, line: { color: '#ff6b35', dash: 'dot' as const } } })(),
                (() => { const s = [...v.barn.points].sort((a, b) => a.T_out - b.T_out); return { x: s.map((p) => p.T_out), y: s.map((p) => p.T_in_model), name: 'Model (stalklimaat)', mode: 'lines' as const, line: { color: '#00d4aa', width: 2 } } })(),
              ]}
              layout={{ title: { text: 'Staltemperatuur tegen buitentemperatuur (WLR 1286, 11 roostervloerstallen)' }, xaxis: { title: { text: 'buiten [°C]' } }, yaxis: { title: { text: 'stal [°C]' } } }}
              style={{ height: 340 }}
            />
            <Plot
              data={[
                { x: v.pit.series.date, y: v.pit.series.T_out, name: 'Buiten (KNMI Eelde)', mode: 'lines', line: { color: 'rgba(122,138,158,0.5)', width: 1 } },
                { x: v.pit.series.date, y: v.pit.series.T_pit, name: 'Keldermest (model)', mode: 'lines', line: { color: '#00d4aa', width: 2 } },
                { x: v.pit.points.map((p) => p.date), y: v.pit.points.map((p) => p.measured), text: v.pit.points.map((p) => p.site), name: 'Gemeten (WLR 1419/1486)', mode: 'markers', marker: { color: '#ff6b35', size: 8 }, hovertemplate: '%{text}<br>%{x}: %{y:.1f} °C<extra></extra>' },
              ]}
              layout={{ title: { text: 'Keldermesttemperatuur met het werkelijke weer (Groningen, 2019–2022)' }, xaxis: { type: 'date' }, yaxis: { title: { text: '°C' } } }}
              style={{ height: 340 }}
            />
            <Plot
              data={[
                ...(['winter', 'lente', 'zomer', 'herfst'] as const).map((s) => {
                  const sel = v.dairy.points.filter((p) => p.season === s)
                  return {
                    x: sel.map((p) => p.measured), y: sel.map((p) => p.model), name: s, mode: 'markers' as const, type: 'scatter' as const,
                    text: sel.map((p) => `${p.loc} ${p.date}, ${p.T_out} °C${p.grazing_h ? `, ${p.grazing_h} h weiden` : ''}`),
                    marker: { color: SEASON_COLOR[s], size: 8, symbol: sel.map((p) => (p.grazing_h > 0 ? 'circle-open' : 'circle')) },
                    hovertemplate: '%{text}<br>gemeten %{x:.1f}, model %{y:.1f}<extra></extra>',
                  }
                }),
                { x: [0, 30], y: [0, 30], mode: 'lines', name: '1 : 1', line: { color: '#7a8a9e', dash: 'dash', width: 1 }, hoverinfo: 'skip' },
              ]}
              layout={{ title: { text: 'Stalemissie per meetdag (WLR 1286, 11 roostervloerstallen)<br><sub>open = weidedag</sub>' }, xaxis: { title: { text: 'gemeten [kg NH₃/dp/jaar]' }, range: [0, 30] }, yaxis: { title: { text: 'model [kg NH₃/dp/jaar]' }, range: [0, 30] } }}
              style={{ height: 420 }}
            />
            <table className="table">
              <thead><tr><th>Seizoen</th><th>Meetdagen</th><th>T buiten</th><th>Gemeten</th><th>Model</th><th>Zonder weiden: gemeten</th><th>Zonder weiden: model</th></tr></thead>
              <tbody>
                {v.dairy.seasons.map((s) => {
                  const ng = noGraze.filter((p) => p.season === s.season)
                  return (
                    <tr key={s.season}>
                      <td>{s.season}</td><td>{s.n}</td><td>{s.T_out.toFixed(1)} °C</td><td>{s.measured.toFixed(1)}</td><td>{s.model.toFixed(1)}</td>
                      <td>{ng.length ? mean(ng.map((p) => p.measured)).toFixed(1) : '—'}</td><td>{ng.length ? mean(ng.map((p) => p.model)).toFixed(1) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="note">
              Gegevens. Keldertemperaturen: 3 niet-gekoelde melkveekelders in Groningen (WLR 1419, WLR 1486) tegen het klimaatmodel met
              de dagtemperatuur van Eelde. Stalemissie en staltemperatuur: 83 meetdagen in 11 ligboxenstallen met roostervloer (WLR 1286,
              Mosquera et al. 2021) tegen het stalmodel (melkvee-referentie) met het weer van De Bilt en de weide-uren van de meetdag.
              Uitkomst: het model volgt het seizoen in grote lijnen (r {ng.r.toFixed(2)} per dag zonder weiden), maar het gemeten
              temperatuureffect ({v.dairy.Teffect.measured.toFixed(1)} %/°C) is sterker dan in het model ({v.dairy.Teffect.model.toFixed(1)} %/°C).
              De spreiding per dag is groot (RMSE {ng.rmse.toFixed(1)} kg); het model rekent alle stallen met één referentie-instelling.
            </p>
          </>
        )
      })()}
    </>
  )
}
