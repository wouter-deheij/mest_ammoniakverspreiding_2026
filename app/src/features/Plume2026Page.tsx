import { useCallback, useMemo, useState } from 'react'
import { useAnimalSync, useFarm } from '../state/farm'
import { EmissionSourcePanel, useStalEmission, type EmissionSrc } from '../components/EmissionSource'
import { ScenarioBar } from '../components/ScenarioBar'
import { usePageState } from '../hooks/usePageState'
import { Field } from '../components/Field'
import { ResistanceControls } from '../components/ResistanceControls'
import { bandTraces, McControls } from '../components/McControls'
import { Plot } from '../components/Plot'
import { ExportBar } from '../components/ExportBar'
import { EmissionTile, VdTile, BackgroundDepositionTile } from '../components/CommonTiles'
import { AreaInputs, AreaMetrics, AreaTopMetrics, areaFromRelayout, areaShape, drawConfig, drawLayout } from '../components/AreaPanel'
import { BackgroundControl, BG_NOTE } from '../components/Background'
import { depositionOverArea, emission_gNH3_s_to_molN_yr, type AreaShape } from '../core/models/area'
import { AxisScaleSelect, axisTypes, type AxisScale } from '../components/AxisScale'
import { depBoth, depositionPlot, depositionSeries, sig } from '../components/deposition'
import { runMonteCarlo, type ParamDist } from '../core/montecarlo'
import { PLUME_DEFAULTS_2026, Plume2026, type PlumeConfig2026, type Stability } from '../core/models/plume'
import { linspace } from '../core/numeric'
import { MapView, type BaseLayer } from '../components/MapView'
import { rdToWgs84, wgs84ToRd } from '../core/geo'
import { kg_per_year_to_g_per_s, MW } from '../core/units'
import { Metric } from './KelderPage'

export function Plume2026Page() {
  // gedeeld bedrijf (T2): aantal dieren, diersoort, gebied en achtergrond gelijk op alle tabbladen
  const shared = useFarm()
  const sf = shared.farm
  const setShared = shared.setFarm
  const [cLocal, setCLocal] = useState<PlumeConfig2026>(PLUME_DEFAULTS_2026)
  const c = useMemo<PlumeConfig2026>(() => ({ ...cLocal, background_ug_m3: sf.background_ug_m3, compensation: sf.compensation, wet: sf.wet }), [cLocal, sf.background_ug_m3, sf.compensation, sf.wet])
  const setC = useCallback((n: PlumeConfig2026) => {
    setCLocal(n)
    setShared({ background_ug_m3: n.background_ug_m3, ...(n.compensation ? { compensation: n.compensation } : {}), ...(n.wet ? { wet: n.wet } : {}) })
  }, [setShared])
  const [appliedAnimal, setAppliedAnimal] = useState('melkkoe')
  // afmetingen van de stal uit het diersoortprofiel als de diersoort hier of elders verandert
  useAnimalSync(sf.animalId, appliedAnimal, setAppliedAnimal, (a) => setC({ ...c, buildingWidth_m: a.building.width_m, buildingHeight_m: a.building.height_m }))
  const nCows = sf.nAnimals
  // stalemissie per dierplaats: standaard uit de Keten (T2), met de herkomst in de tegel (T3)
  const [efOwn, setEfOwn] = useState(12)
  const [emisSrc, setEmisSrc] = useState<EmissionSrc>('keten')
  const em = useStalEmission(emisSrc, efOwn)
  const ef = em.ef
  const [zMap, setZMap] = useState(1.5)
  const [scale, setScale] = useState<AxisScale>('logy')
  const ax = axisTypes(scale)
  const [mcOn, setMcOn] = useState(false)
  const [mcN, setMcN] = useState(300)
  const [dists, setDists] = useState<Record<string, ParamDist>>({
    ef: { mean: 12, std: 1.6, lower: 1e-6 },
    u: { mean: 4, std: 1.5, lower: 0.5 },
  })
  const bgOn = sf.bgOn
  const setBgOn = (on: boolean) => setShared({ bgOn: on })
  const area = sf.area
  const setArea = (a: AreaShape) => setShared({ area: a })
  // V1: kaart met ondergrond; de pluim in een te kiezen windrichting (waar de wind vandaan komt, ° vanaf noord)
  const [windFrom, setWindFrom] = useState(225)
  const [mapR, setMapR] = useState(1500)
  const [mapBase, setMapBase] = useState<BaseLayer>('dark')
  const [n2k, setN2k] = useState(true)
  const [mapLayer, setMapLayer] = useState<'dep' | 'conc' | 'geen'>('dep')
  const [mapOpacity, setMapOpacity] = useState(0.6)
  const rd = sf.rd
  const ll = rdToWgs84(rd.x, rd.y)
  const scen = usePageState({ windFrom: [windFrom, setWindFrom], mapR: [mapR, setMapR], mapBase: [mapBase, setMapBase], n2k: [n2k, setN2k], mapLayer: [mapLayer, setMapLayer], mapOpacity: [mapOpacity, setMapOpacity], c: [c, setC], ef: [efOwn, setEfOwn], emisSrc: [emisSrc, setEmisSrc], animal: [appliedAnimal, setAppliedAnimal], zMap: [zMap, setZMap], scale: [scale, setScale], mcOn: [mcOn, setMcOn], mcN: [mcN, setMcN], dists: [dists, setDists] } as const)
  const set = (k: keyof PlumeConfig2026) => (v: number) => setC({ ...c, [k]: v })
  const cfg = useMemo(() => ({ ...c, Q_g_s: nCows * kg_per_year_to_g_per_s(ef) }), [c, nCows, ef])

  const p = useMemo(() => new Plume2026(cfg), [cfg])
  const pNoDep = useMemo(() => new Plume2026({ ...cfg, depletion: false }), [cfg])
  const xs = useMemo(() => linspace(10, 3000, 300), [])
  const map = useMemo(() => {
    const x = linspace(5, 1000, 150)
    const y = linspace(-250, 250, 120)
    return { x, y, c: y.map((yj) => x.map((xi) => p.concentration_ug_m3(xi, yj, zMap, bgOn))) }
  }, [p, zMap, bgOn])

  const mc = useMemo(() => {
    if (!mcOn) return null
    return runMonteCarlo(dists, mcN, (q) => {
      const pm = new Plume2026({ ...c, Q_g_s: nCows * kg_per_year_to_g_per_s(q.ef), u_m_s: q.u }, 4000)
      return xs.map((x) => pm.concentration_ug_m3(x, 0, zMap, bgOn))
    }, 42)
  }, [mcOn, mcN, dists, c, nCows, xs, zMap, bgOn])

  const at = (x: number) => p.concentration_ug_m3(x, 0, zMap, bgOn)
  // afstand op de pluimas waarboven de bijdrage van de stal onder 1 µg/m³ blijft
  const below1 = useMemo(() => {
    const x = linspace(5, 5000, 1000)
    const v = x.map((xi) => p.concentration_ug_m3(xi, 0, zMap, false))
    let i = v.length - 1
    if (v[i] >= 1) return NaN
    while (i > 0 && v[i - 1] < 1) i--
    return x[i]
  }, [p, zMap])
  const emis_kg = nCows * ef
  const areaDep = useMemo(() => ({
    stal: depositionOverArea((x, y) => p.deposition_molN_ha_yr(x, y), area, 60, emission_gNH3_s_to_molN_yr(cfg.Q_g_s)),
    total: c.background_ug_m3 > 0 ? depositionOverArea((x, y) => p.deposition_molN_ha_yr(x, y, true), area, 60) : undefined,
  }), [p, area, c.background_ug_m3, cfg.Q_g_s])

  // kaartraster in wereldcoördinaten (x oost, y noord); de wind waait naar windFrom + 180°
  const toPlume = useCallback((x: number, y: number) => {
    const t = ((windFrom + 180) * Math.PI) / 180
    const dx = Math.sin(t)
    const dy = Math.cos(t)
    return [x * dx + y * dy, x * dy - y * dx] as const
  }, [windFrom])
  const mapGrid = useMemo(() => {
    const g = linspace(-mapR, mapR, 121)
    const C = g.map((y) => g.map((x) => { const [a, b] = toPlume(x, y); return p.concentration_ug_m3(a, b, zMap, bgOn) }))
    const D = g.map((y) => g.map((x) => { const [a, b] = toPlume(x, y); return p.deposition_molN_ha_yr(a, b, bgOn) }))
    const lim = (z: number[][], floor: number, span: number) => {
      const mx = Math.log10(Math.max(...z.flat(), 10 ** floor))
      return [Math.max(mx - span, floor), mx] as const
    }
    return { g, C, D, cLog: lim(C, -3, 3), dLog: lim(D, -1, 3) }
  }, [mapR, toPlume, p, zMap, bgOn])
  const recMap = sf.receptors.map((r) => {
    const x = r.rdX - rd.x
    const y = r.rdY - rd.y
    const [a, b] = toPlume(x, y)
    return { name: r.name, x, y, dist: Math.hypot(x, y), conc: p.concentration_ug_m3(a, b, zMap, false), dep: p.deposition_molN_ha_yr(a, b) }
  })
  const compass = (deg: number) => ['N', 'NO', 'O', 'ZO', 'Z', 'ZW', 'W', 'NW'][Math.round((((deg % 360) + 360) % 360) / 45) % 8]

  return (
    <div className="page">
      <aside className="inputs">
        <ScenarioBar page="pluim" state={scen.state} defaults={scen.defaults} onLoad={scen.load} />
        <h3>Bron</h3>
        <EmissionSourcePanel src={emisSrc} setSrc={setEmisSrc} efOwn={efOwn} setEfOwn={setEfOwn} em={em} />
        <Field label="Bronhoogte" unit="m" value={c.H_m} onChange={set('H_m')} step={0.5} />
        <Field label="Breedte stal" unit="m" value={c.buildingWidth_m} onChange={set('buildingWidth_m')} step={5} />
        <Field label="Hoogte stal" unit="m" value={c.buildingHeight_m} onChange={set('buildingHeight_m')} step={1} />
        <h3>Meteo</h3>
        <label className="field"><span>Stabiliteitsklasse (Pasquill)</span>
          <select value={c.stability} onChange={(e) => setC({ ...c, stability: e.target.value as Stability })}>
            {['A', 'B', 'C', 'D', 'E', 'F'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <Field label="Windsnelheid op bronhoogte" unit="m/s" value={c.u_m_s} onChange={set('u_m_s')} step={0.5} min={0.5} />
        <Field label={`Windrichting (wind uit, ${compass(windFrom)})`} unit="°" value={windFrom} onChange={(v) => setWindFrom(((Math.round(v) % 360) + 360) % 360)} step={15} />
        <p className="small muted" style={{ margin: 0 }}>Alleen voor de kaart; de grafieken gelden langs de pluimas. Klik op de kaart om de pluim naar dat punt te richten.</p>
        <h3>Depositie</h3>
        <label className="field check"><input type="checkbox" checked={c.depletion} onChange={(e) => setC({ ...c, depletion: e.target.checked })} /> <span>Depositie onttrekken aan de pluim</span></label>
        <ResistanceControls c={c} setC={setC}
          info={`Gebruikt: R_a ${p.Ra_s_m.toFixed(0)}, R_b ${p.Rb_s_m.toFixed(0)}, R_c ${p.Rc_s_m.toFixed(0)} s/m (niet-stomataal ${p.Rns_s_m.toFixed(0)}${Number.isFinite(p.Rs_s_m) ? `, huidmondjes ${p.Rs_s_m.toFixed(0)}` : ', huidmondjes dicht'})${p.ustar_m_s !== undefined ? `, u* ${p.ustar_m_s.toFixed(2)} m/s` : ''} → v_d ${(100 * p.vd_m_s).toFixed(2)} cm/s.`} />
        <BackgroundControl on={bgOn} setOn={setBgOn} value={c.background_ug_m3} setValue={set('background_ug_m3')}
          compensation={c.compensation} setCompensation={(cp) => setC({ ...c, compensation: cp })}
        wet={c.wet} setWet={(w) => setC({ ...c, wet: w })} />
        <h3>Gebied (depositie-integraal)</h3>
        <AreaInputs value={area} onChange={setArea} xLabel="Middelpunt x (benedenwinds)" yLabel="Middelpunt y (dwarswinds)" />
        <Field label="Hoogte kaart" unit="m" value={zMap} onChange={setZMap} step={0.5} />
        <AxisScaleSelect value={scale} onChange={setScale} />
        <h3>Onzekerheid</h3>
        <McControls enabled={mcOn} setEnabled={setMcOn} n={mcN} setN={setMcN} dists={dists} setDist={(k, d) => setDists({ ...dists, [k]: d })}
          params={[{ key: 'ef', label: 'Emissie per dierplaats', unit: 'kg/jaar', step: 0.5 }, { key: 'u', label: 'Windsnelheid', unit: 'm/s', step: 0.5 }]} />
      </aside>
      <section className="results">
        <ExportBar
          name="pluim-profiel"
          title="StalEmissies 2026 — verspreiding (één windrichting)"
          columns={() => [
            { name: 'afstand_m', values: xs },
            { name: `C_ugm3_z${zMap}m${bgOn ? '_incl_achtergrond' : ''}`, values: xs.map(at) },
            { name: 'depositie_stal_molN_ha_jr', values: xs.map((x) => p.deposition_molN_ha_yr(x, 0)) },
            { name: 'depositie_stal_kgN_ha_jr', values: xs.map((x) => (p.deposition_molN_ha_yr(x, 0) * 14.007) / 1000) },
            { name: 'fractie_nog_in_lucht', values: xs.map((x) => p.airborneFraction(x)) },
          ]}
          summary={[
            ['Bron', `${nCows} dierplaatsen × ${ef} kg NH₃/jaar, bronhoogte ${c.H_m} m`],
            ['Meteo', `klasse ${c.stability}, ${c.u_m_s} m/s`],
            ['Weerstanden', `R_a ${p.Ra_s_m.toFixed(0)}, R_b ${p.Rb_s_m.toFixed(0)}, R_c ${p.Rc_s_m.toFixed(0)} s/m, χ_eff ${p.chiEff_ug_m3.toFixed(1)} µg/m³ (${(c.resistances ?? 'vast') === 'stabiliteit' ? 'uit wind en stabiliteit, OPS' : 'vast'})`],
          ]}
        />
        <div className="metrics">
          <EmissionTile kgNH3_yr={emis_kg} g_s={cfg.Q_g_s} origin={em.origin} />
          <Metric label="Op 100 m" value={at(100).toFixed(1)} unit={bgOn ? 'µg/m³ incl. achtergrond' : 'µg/m³ bijdrage'} />
          <Metric label="Op 500 m" value={at(500).toFixed(1)} unit={bgOn ? 'µg/m³ incl. achtergrond' : 'µg/m³ bijdrage'} />
          <Metric label="Op 1 km" value={at(1000).toFixed(2)} unit={bgOn ? 'µg/m³ incl. achtergrond' : 'µg/m³ bijdrage'} />
          <Metric label="Bijdrage < 1 µg/m³ vanaf" value={Number.isFinite(below1) ? `${sig(below1)} m` : '> 5 km'} unit="op de pluimas" />
          <Metric label="Depositie stal op 100 m" value={depBoth(p.deposition_molN_ha_yr(100, 0))} unit="per ha per jaar, op de as" />
          <Metric label="Depositie stal op de as" value={`${sig(p.deposition_molN_ha_yr(250, 0))} / ${sig(p.deposition_molN_ha_yr(500, 0))}`} unit="mol N/ha/jaar op 250 / 500 m" />
          <Metric label="Stalemissie gedeponeerd < 250 m / < 500 m" value={`${(100 * (1 - p.airborneFraction(250))).toFixed(1)} / ${(100 * (1 - p.airborneFraction(500))).toFixed(1)}`} unit={`% van de stalemissie; < 1 km: ${sig(((1 - p.airborneFraction(1000)) * emis_kg * 14.007) / 17.031)} kg N/jaar`} />
          <Metric label="Stalemissie gedeponeerd < 1 km / < 3 km" value={`${(100 * (1 - p.airborneFraction(1000))).toFixed(1)} / ${(100 * (1 - p.airborneFraction(3000))).toFixed(1)}`} unit={`% van de stalemissie; nog in de lucht op 1 km: ${(100 * p.airborneFraction(1000)).toFixed(1)} %`} />
          <AreaTopMetrics shape={area} stal={areaDep.stal} total={areaDep.total} />
          <VdTile vd_m_s={p.vd_m_s} detail={`R_a ${sig(p.Ra_s_m, 2)} · R_b ${sig(p.Rb_s_m, 2)} · R_c ${sig(p.Rc_s_m, 2)} s/m${p.ustar_m_s !== undefined ? ` · u* ${p.ustar_m_s.toFixed(2)} m/s` : ''}`} />
          <BackgroundDepositionTile total_molN={p.backgroundDeposition_molN_ha_yr} dry_molN={p.backgroundDryDeposition_molN_ha_yr} wet_molN={p.wetDeposition_molN_ha_yr} C_ug_m3={c.background_ug_m3} />
          <Metric label="Weer" value={`klasse ${c.stability} · ${sig(c.u_m_s)} m/s`} unit="vaste wind langs de x-as (worst case: altijd dezelfde richting)" />
        </div>
        <p className="note">
          Momentopname bij één windrichting en één stabiliteitsklasse; de windsnelheid geldt op bronhoogte. Het jaargemiddelde (windroos × stabiliteit, zoals OPS) staat op het tabblad Jaargemiddelde. Depositie geldt bij continu deze meteo en is daarom een bovengrens benedenwinds.
          {bgOn ? ` ${BG_NOTE} Achtergronddepositie: ${depBoth(p.backgroundDeposition_molN_ha_yr)} /ha/jaar (droog ${depBoth(p.backgroundDryDeposition_molN_ha_yr)}, nat ${depBoth(p.wetDeposition_molN_ha_yr)}).` : ''}
        </p>
        <Plot
          data={[
            { x: xs, y: xs.map(at), name: 'Met depositie uit de pluim', mode: 'lines' },
            { x: xs, y: xs.map((x) => pNoDep.concentration_ug_m3(x, 0, zMap, bgOn)), name: 'Zonder depositie uit de pluim', mode: 'lines', line: { dash: 'dot' } },
          ]}
          layout={{ title: { text: `Concentratie langs de pluimas (z = ${zMap} m)` }, xaxis: { title: { text: 'afstand [m]' }, type: ax.x }, yaxis: { title: { text: 'µg NH₃/m³' }, type: ax.y } }}
        />
        {mc && (
          <Plot
            data={bandTraces(xs, mc.bands, 'Concentratie', 'rgb(200,90,40)')}
            layout={{ title: { text: `Onzekerheid concentratie (${mcN} simulaties, emissie en wind)` }, xaxis: { title: { text: 'afstand [m]' }, type: ax.x }, yaxis: { title: { text: 'µg NH₃/m³' }, type: ax.y } }}
          />
        )}
        <Plot {...depositionPlot(xs, depositionSeries(xs.map((x) => p.deposition_molN_ha_yr(x, 0)), p.backgroundDeposition_molN_ha_yr), 'Depositie op de pluimas (stal droog; achtergrond droog + nat; bij continu deze meteo)', scale)} />
        {(() => {
          // V2: deel van de stalemissie dat binnen afstand x is neergeslagen (over de hele pluimbreedte) = 1 − fractie nog in de lucht
          const kgN = (emis_kg * MW.N) / MW.NH3
          const fx = xs.map((x) => 1 - p.airborneFraction(x))
          const marks = [250, 500, 1000, 3000]
          const fMax = Math.max(...fx, 1e-9)
          return (
            <Plot
              data={[
                { x: xs, y: fx.map((f) => 100 * f), name: 'Gedeponeerd binnen afstand', mode: 'lines', line: { color: '#00d4aa' },
                  customdata: fx.map((f) => f * kgN), hovertemplate: 'binnen %{x:.0f} m: %{y:.2f} % = %{customdata:.1f} kg N/jaar<extra></extra>' },
                { x: marks, y: marks.map((m) => 100 * (1 - p.airborneFraction(m))), mode: 'text+markers', marker: { color: '#ff6b35', size: 7 },
                  text: marks.map((m) => `${(100 * (1 - p.airborneFraction(m))).toFixed(1)} %`), textposition: 'top left', textfont: { color: '#e2e8f0', size: 11 }, hoverinfo: 'skip', showlegend: false },
                { x: [xs[1]], y: [0], yaxis: 'y2', mode: 'markers', marker: { opacity: 0 }, showlegend: false, hoverinfo: 'skip' },
              ]}
              layout={{
                title: { text: `Cumulatief gedeponeerd benedenwinds (bijdrage stal; klasse ${c.stability}, ${sig(c.u_m_s)} m/s, altijd deze richting)` },
                xaxis: { title: { text: 'afstand benedenwinds [m]' }, type: ax.x },
                yaxis: { title: { text: '% van de stalemissie' }, range: [0, 100 * fMax * 1.12], rangemode: 'tozero' },
                yaxis2: { title: { text: 'kg N/jaar' }, overlaying: 'y', side: 'right', showgrid: false, range: [0, fMax * kgN * 1.12] },
                margin: { r: 80 }, showlegend: false,
              }}
              style={{ height: 320 }}
            />
          )
        })()}
        <h3>Depositie over een oppervlak (bij continu deze meteo)</h3>
        <AreaMetrics stal={areaDep.stal} total={areaDep.total} />
        <Plot
          data={[{ type: 'heatmap', x: map.x, y: map.y, z: map.c, colorscale: 'YlOrRd', reversescale: true, zmax: 50, colorbar: { title: { text: 'µg/m³' } } }]}
          layout={{ title: { text: `Bovenaanzicht op ${zMap} m hoogte (wind langs x-as${bgOn ? ', incl. achtergrond' : ''})` }, xaxis: { title: { text: 'x [m]' } }, yaxis: { title: { text: 'y [m]' }, scaleanchor: 'x' }, ...drawLayout, shapes: [areaShape(area)] }}
          onRelayout={(ev) => { const a = areaFromRelayout(ev as Record<string, unknown>, area); if (a) setArea(a) }} config={drawConfig}
          style={{ height: 420 }}
        />

        <h3>Kaart: pluim bij wind uit {windFrom}° ({compass(windFrom)})</h3>
        <div className="row3">
          <label className="field"><span>Ondergrond</span>
            <select value={mapBase} onChange={(e) => setMapBase(e.target.value as BaseLayer)}>
              <option value="dark">Donker (PDOK BRT, geïnverteerd)</option>
              <option value="grijs">Topografisch grijs (PDOK BRT)</option>
              <option value="brt">Topografisch (PDOK BRT)</option>
              <option value="luchtfoto">Luchtfoto (PDOK)</option>
              <option value="osm">OpenStreetMap</option>
            </select>
          </label>
          <label className="field"><span>Overlay</span>
            <select value={mapLayer} onChange={(e) => setMapLayer(e.target.value as 'dep' | 'conc' | 'geen')}>
              <option value="dep">Depositie</option>
              <option value="conc">Concentratie</option>
              <option value="geen">Geen</option>
            </select>
          </label>
          <Field label="Kaartstraal" unit="m" value={mapR} onChange={(v) => setMapR(Math.min(Math.max(Math.round(v), 200), 10_000))} step={250} />
        </div>
        <div className="row3">
          <Field label="Doorzichtigheid overlay" unit="0–1" value={mapOpacity} onChange={(v) => setMapOpacity(Math.min(Math.max(v, 0), 1))} step={0.1} />
          <label className="field check"><input type="checkbox" checked={n2k} onChange={(e) => setN2k(e.target.checked)} /><span>Natura 2000-gebieden</span></label>
        </div>
        <MapView
          lat={ll.lat} lon={ll.lon} base={mapBase} natura2000={n2k} opacity={mapOpacity}
          overlay={mapLayer === 'geen' ? null : mapLayer === 'dep'
            ? { g: mapGrid.g, z: mapGrid.D, logMin: mapGrid.dLog[0], logMax: mapGrid.dLog[1], label: `Depositie [mol N/ha/jaar]${bgOn ? ', incl. achtergrond' : ''}` }
            : { g: mapGrid.g, z: mapGrid.C, logMin: mapGrid.cLog[0], logMax: mapGrid.cLog[1], label: `Concentratie [µg/m³] op ${zMap} m${bgOn ? ', incl. achtergrond' : ''}` }}
          receptors={recMap.map((r) => ({ name: r.name, x: r.x, y: r.y }))}
          onMoveStal={(la, lo) => { const q = wgs84ToRd(la, lo); setShared({ rd: { x: Math.round(q.x), y: Math.round(q.y) } }) }}
          onClick={(x, y) => { if (x || y) setWindFrom(Math.round((((Math.atan2(x, y) * 180) / Math.PI + 180) % 360 + 360) % 360)) }}
        />
        <p className="small muted">
          Klik op de kaart om de pluim daarheen te laten waaien; sleep het vierkantje om de stal te verplaatsen (geldt voor het
          hele bedrijf, ook Jaargemiddelde). Momentopname: de wind waait continu uit deze richting, dus benedenwinds een
          bovengrens. Het gebied voor de depositie-integraal ligt in pluimcoördinaten (x benedenwinds) en staat daarom niet op
          de kaart. Ondergrond: PDOK (Kadaster, Beeldmateriaal Nederland) of OpenStreetMap; Natura 2000: RVO via PDOK.
        </p>
        {recMap.length > 0 && (
          <table className="table">
            <thead><tr><th>Vaste receptor</th><th>Afstand</th><th>Concentratie stal</th><th>Depositie stal</th></tr></thead>
            <tbody>
              {recMap.map((r) => (
                <tr key={r.name + r.x + r.y}>
                  <td>{r.name}</td><td>{sig(r.dist)} m</td><td>{sig(r.conc)} µg/m³</td><td>{depBoth(r.dep)} /ha/jaar</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
