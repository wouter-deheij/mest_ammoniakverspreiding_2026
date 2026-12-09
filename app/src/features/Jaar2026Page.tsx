import { useCallback, useMemo, useState } from 'react'
import { stationOptions, useKnmiRoses, windStats } from '../hooks/useWindRose'
import { useAnimalSync, useFarm } from '../state/farm'
import { EmissionSourcePanel, useStalEmission, type EmissionSrc } from '../components/EmissionSource'
import { downloadText, ScenarioBar } from '../components/ScenarioBar'
import { usePageState } from '../hooks/usePageState'
import { Field } from '../components/Field'
import { Plot } from '../components/Plot'
import { MapView, type BaseLayer } from '../components/MapView'
import { rdToWgs84, wgs84ToRd } from '../core/geo'
import { ExportBar } from '../components/ExportBar'
import { EmissionTile, VdTile, BackgroundDepositionTile } from '../components/CommonTiles'
import { AreaInputs, AreaMetrics, AreaTopMetrics, areaFromRelayout, areaShape, drawConfig, drawLayout } from '../components/AreaPanel'
import { BackgroundControl, BG_NOTE } from '../components/Background'
import { depositionOverArea, emission_gNH3_s_to_molN_yr, type AreaShape } from '../core/models/area'
import { AxisScaleSelect, axisTypes, type AxisScale } from '../components/AxisScale'
import { depBoth, depositionPlot, depositionSeries, sig } from '../components/deposition'
import {
  AnnualPlume, CLASSES, NL_INDICATIVE, parseMeteoCsv, statsFromHours, type MeteoStats,
} from '../core/models/meteo'
import { PLUME_DEFAULTS_2026, type PlumeConfig2026 } from '../core/models/plume'
import { interp, linspace } from '../core/numeric'
import { kg_per_year_to_g_per_s, molN_to_kgN } from '../core/units'
import { Metric } from './KelderPage'
import { ResistanceControls } from '../components/ResistanceControls'

type Base = Omit<PlumeConfig2026, 'u_m_s' | 'stability'>
const { u_m_s: _u, stability: _s, ...BASE_DEFAULT } = PLUME_DEFAULTS_2026
const CLASS_COLORS = ['#ef4444', '#ff6b35', '#f59e0b', '#7a8a9e', '#4facfe', '#a78bfa']
const COMPASS = ['N', 'NO', 'O', 'ZO', 'Z', 'ZW', 'W', 'NW']

/** log10-as voor kaarten met tick-labels in gewone getallen */
function logAxis(min: number, max: number) {
  const vals: number[] = []
  const text: string[] = []
  for (let e = Math.floor(min); e <= Math.ceil(max); e++) {
    for (const m of max - min < 1.2 ? [1, 1.5, 2, 3, 5, 7] : [1, 3]) {
      const v = e + Math.log10(m)
      if (v >= min - 1e-9 && v <= max + 1e-9) {
        vals.push(v)
        text.push(String(+(m * 10 ** e).toPrecision(2)))
      }
    }
  }
  return { tickvals: vals, ticktext: text }
}

/** idem, met labels "mol (kg N)" */
function logAxisBoth(min: number, max: number) {
  const a = logAxis(min, max)
  return { tickvals: a.tickvals, ticktext: a.tickvals.map((v) => `${sig(10 ** v, 2)} (${sig(molN_to_kgN(10 ** v), 2)})`) }
}


export function Jaar2026Page() {
  // gedeeld bedrijf (T2): aantal dieren, diersoort, gebied en achtergrond gelijk op alle tabbladen
  const shared = useFarm()
  const sf = shared.farm
  const setShared = shared.setFarm
  const [baseLocal, setBaseLocal] = useState<Base>(BASE_DEFAULT)
  const base = useMemo<Base>(() => ({ ...baseLocal, background_ug_m3: sf.background_ug_m3, compensation: sf.compensation, wet: sf.wet }), [baseLocal, sf.background_ug_m3, sf.compensation, sf.wet])
  const setBase = useCallback((n: Base) => {
    setBaseLocal(n)
    setShared({ background_ug_m3: n.background_ug_m3, ...(n.compensation ? { compensation: n.compensation } : {}), ...(n.wet ? { wet: n.wet } : {}) })
  }, [setShared])
  const [appliedAnimal, setAppliedAnimal] = useState('melkkoe')
  // afmetingen van de stal uit het diersoortprofiel als de diersoort hier of elders verandert
  useAnimalSync(sf.animalId, appliedAnimal, setAppliedAnimal, (a) => setBase({ ...base, buildingWidth_m: a.building.width_m, buildingHeight_m: a.building.height_m }))
  const nCows = sf.nAnimals
  // stalemissie per dierplaats: standaard uit de Keten (T2), met de herkomst in de tegel (T3)
  const [efOwn, setEfOwn] = useState(12.7)
  const [emisSrc, setEmisSrc] = useState<EmissionSrc>('keten')
  const em = useStalEmission(emisSrc, efOwn)
  const ef = em.ef
  const [zMap, setZMap] = useState(1.5)
  const [R, setR] = useState(1000)
  const [classPct, setClassPct] = useState(NL_INDICATIVE.classPct)
  const [uClass, setUClass] = useState(NL_INDICATIVE.uClass)
  const [upload, setUpload] = useState<{ name: string; text: string } | null>(null)
  // windroos: gedeeld met de Keten (bedrijf); uurdata uit een bestand alleen op deze pagina
  const [uploadOn, setUploadOn] = useState(false)
  const meteoSrc: 'nl' | 'knmi' | 'upload' = uploadOn ? 'upload' : sf.wind.src
  const setMeteoSrc = (v: 'nl' | 'knmi' | 'upload') => { if (v === 'upload') { setUploadOn(true); return } setUploadOn(false); setShared({ wind: { ...sf.wind, src: v } }) }
  const knmiSt = sf.wind.station
  const setKnmiSt = (v: string) => setShared({ wind: { ...sf.wind, station: v } })
  const knmiYear = sf.wind.year
  const setKnmiYear = (v: string) => setShared({ wind: { ...sf.wind, year: v } })
  // windrozen KNMI (2021–2025, 14 stations) pas laden als ze gekozen worden
  const roses = useKnmiRoses(meteoSrc === 'knmi')
  const useUpload = meteoSrc === 'upload' && !!upload
  const [nSect, setNSect] = useState(12)
  // J5: vaste receptoren (bijv. punten in een Natura 2000-gebied), in RD bij het bedrijf, zodat ze blijven liggen als de stal verschuift en na herladen
  const receptors = sf.receptors
  const setReceptors = (r: typeof sf.receptors) => setShared({ receptors: r })
  const [recName, setRecName] = useState('')
  const [rdIn, setRdIn] = useState({ x: 0, y: 0 })
  const [rx, setRx] = useState(300)
  const [ry, setRy] = useState(300)
  const [scale, setScale] = useState<AxisScale>('logy')
  const ax = axisTypes(scale)
  const bgOn = sf.bgOn
  const setBgOn = (on: boolean) => setShared({ bgOn: on })
  // kaart met ondergrond: stal op RD-coördinaten
  const rd = sf.rd
  const setRd = (p: { x: number; y: number }) => setShared({ rd: p })
  const [mapBase, setMapBase] = useState<BaseLayer>('dark')
  const [n2k, setN2k] = useState(true)
  const [mapLayer, setMapLayer] = useState<'dep' | 'conc' | 'geen'>('dep')
  const [mapOpacity, setMapOpacity] = useState(0.6)
  const ll = rdToWgs84(rd.x, rd.y)
  const area = sf.area
  const setArea = (a: AreaShape) => setShared({ area: a })
  const scen = usePageState({ base: [base, setBase], ef: [efOwn, setEfOwn], emisSrc: [emisSrc, setEmisSrc], animal: [appliedAnimal, setAppliedAnimal], zMap: [zMap, setZMap], R: [R, setR], classPct: [classPct, setClassPct], uClass: [uClass, setUClass], nSect: [nSect, setNSect], rx: [rx, setRx], ry: [ry, setRy], meteoSrc: [meteoSrc, setMeteoSrc], knmiSt: [knmiSt, setKnmiSt], knmiYear: [knmiYear, setKnmiYear], scale: [scale, setScale], mapBase: [mapBase, setMapBase], n2k: [n2k, setN2k], mapLayer: [mapLayer, setMapLayer], mapOpacity: [mapOpacity, setMapOpacity] } as const)

  const set = (k: keyof Base) => (v: number) => setBase({ ...base, [k]: v })

  const meteo = useMemo((): { stats: MeteoStats | null; error?: string } => {
    if (useUpload && upload) {
      try {
        const p = parseMeteoCsv(upload.text)
        const src = p.kind === 'knmi' ? `KNMI-station ${p.station ?? '?'} (${upload.name})` : upload.name
        return { stats: statsFromHours(p.hours, nSect, 0.5, src) }
      } catch (e) {
        return { stats: null, error: (e as Error).message }
      }
    }
    return windStats({ src: meteoSrc === 'knmi' ? 'knmi' : 'nl', station: knmiSt, year: knmiYear }, roses, nSect, classPct, uClass, rd)
  }, [useUpload, upload, nSect, classPct, uClass, meteoSrc, roses, knmiSt, knmiYear, rd])

  const cfg = useMemo(() => ({ ...base, Q_g_s: nCows * kg_per_year_to_g_per_s(ef) }), [base, nCows, ef])
  const ap = useMemo(() => (meteo.stats ? new AnnualPlume(cfg, meteo.stats) : null), [cfg, meteo])

  const grid = useMemo(() => {
    if (!ap) return null
    const g = linspace(-R, R, 101)
    const C = g.map((y) => g.map((x) => ap.concentration_ug_m3(x, y, zMap, bgOn)))
    const D = g.map((y) => g.map((x) => ap.deposition_molN_ha_yr(x, y, bgOn)))
    return { g, C, D }
  }, [ap, R, zMap, bgOn])

  // cumulatieve depositie (onafhankelijk van de achtergrondkeuze)
  const curve = useMemo(() => (ap ? ap.depositionCurve(3000) : null), [ap])

  const ring = useMemo(() => {
    if (!ap || !curve) return null
    const at = (r: number) => {
      let best = { a: 0, c: -1 }
      for (let i = 0; i < 360; i += 2) {
        const a = (i * Math.PI) / 180
        const c = ap.concentration_g_m3(r * Math.sin(a), r * Math.cos(a), zMap)
        if (c > best.c) best = { a: i, c }
      }
      return best
    }
    const max250 = at(250)
    const rs = linspace(25, 3000, 120)
    const dir = (max250.a * Math.PI) / 180
    const opp = dir + Math.PI
    return {
      max250,
      rs,
      cMax: rs.map((r) => ap.concentration_ug_m3(r * Math.sin(dir), r * Math.cos(dir), zMap, bgOn)),
      cOpp: rs.map((r) => ap.concentration_ug_m3(r * Math.sin(opp), r * Math.cos(opp), zMap, bgOn)),
      dMax: rs.map((r) => ap.deposition_molN_ha_yr(r * Math.sin(dir), r * Math.cos(dir))),
      curve,
      f250: interp(250, curve.r, curve.cumFraction),
      f500: interp(500, curve.r, curve.cumFraction),
      f1: interp(1000, curve.r, curve.cumFraction),
      f3: curve.cumFraction[curve.cumFraction.length - 1],
      // afstand in de hoofdrichting waarboven de bijdrage van de stal onder 1 µg/m³ blijft
      below1: (() => {
        const c = rs.map((r) => ap.concentration_g_m3(r * Math.sin(dir), r * Math.cos(dir), zMap) * 1e6)
        let i = c.length - 1
        if (c[i] >= 1) return NaN
        while (i > 0 && c[i - 1] < 1) i--
        return rs[i]
      })(),
    }
  }, [ap, zMap, curve, bgOn])

  const emission_molN_yr = emission_gNH3_s_to_molN_yr(cfg.Q_g_s)
  // aandeel stabiele klassen en gemiddelde wind uit de meteostatistiek
  const { stableShare, meanWind } = useMemo(() => {
    const st = meteo.stats
    if (!st) return { stableShare: NaN, meanWind: NaN }
    let f = 0, fs = 0, fu = 0
    st.freq.forEach((row, s) => row.forEach((x, k) => {
      f += x
      fu += x * st.u[s][k]
      if (CLASSES[k] === 'E' || CLASSES[k] === 'F') fs += x
    }))
    return { stableShare: f > 0 ? fs / f : NaN, meanWind: f > 0 ? fu / f : NaN }
  }, [meteo])
  const areaDep = useMemo(() => {
    if (!ap) return null
    return {
      stal: depositionOverArea((x, y) => ap.deposition_molN_ha_yr(x, y), area, 60, emission_molN_yr),
      total: base.background_ug_m3 > 0 ? depositionOverArea((x, y) => ap.deposition_molN_ha_yr(x, y, true), area, 60) : undefined,
    }
  }, [ap, area, base.background_ug_m3, emission_molN_yr])

  const onFile = (f: File | undefined) => {
    if (!f) return
    f.text().then((text) => { setUpload({ name: f.name, text }); setMeteoSrc('upload') })
  }

  const inputs = (
    <aside className="inputs">
        <ScenarioBar page="jaar" state={scen.state} defaults={scen.defaults} onLoad={scen.load} />
      <h3>Bron</h3>
        <EmissionSourcePanel src={emisSrc} setSrc={setEmisSrc} efOwn={efOwn} setEfOwn={setEfOwn} em={em} />
      <Field label="Bronhoogte" unit="m" value={base.H_m} onChange={set('H_m')} step={0.5} />
      <div className="row2">
        <Field label="Breedte stal" unit="m" value={base.buildingWidth_m} onChange={set('buildingWidth_m')} step={5} />
        <Field label="Hoogte stal" unit="m" value={base.buildingHeight_m} onChange={set('buildingHeight_m')} step={1} />
      </div>
      <h3>Meteo (jaar)</h3>
      <label className="field"><span>Bron meteo</span>
        <select value={meteoSrc === 'upload' && !upload ? 'nl' : meteoSrc} onChange={(e) => setMeteoSrc(e.target.value as typeof meteoSrc)}>
          <option value="nl">Indicatief Nederland</option>
          <option value="knmi">KNMI-station (uurgegevens 2021–2025)</option>
          <option value="upload" disabled={!upload}>Uurdata uit bestand{upload ? `: ${upload.name}` : ''}</option>
        </select>
      </label>
      <label className="field"><span>Uurdata laden <em>[KNMI-uurgegevens of CSV richting;u;klasse]</em></span>
        <input type="file" accept=".txt,.csv" onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {meteoSrc === 'knmi' && (
        <div className="row2">
          <label className="field"><span>Station</span>
            <select value={knmiSt} onChange={(e) => setKnmiSt(e.target.value)}>
              {stationOptions(rd).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="field"><span>Jaar</span>
            <select value={knmiYear} onChange={(e) => setKnmiYear(e.target.value)}>
              <option value="alle">Gemiddeld 2021–2025</option>
              {['2021', '2022', '2023', '2024', '2025'].map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
        </div>
      )}
      {useUpload || meteoSrc === 'knmi' ? (
        <label className="field"><span>Aantal sectoren</span>
          <select value={nSect} onChange={(e) => setNSect(parseInt(e.target.value))}>
            {[8, 12, 16, 36].map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
      ) : (
        <>
          <p className="small muted">Klasseverdeling [%] en windsnelheid op 10 m [m/s] per Pasquill-klasse (de pluim rekent met de wind op bronhoogte):</p>
          <div className="row3">
            {CLASSES.map((k, i) => (
              <Field key={k} label={`${k} %`} value={classPct[i]} step={1}
                onChange={(v) => setClassPct(classPct.map((p, j) => (j === i ? Math.max(v || 0, 0) : p)))} />
            ))}
          </div>
          <div className="row3">
            {CLASSES.map((k, i) => (
              <Field key={k} label={`u ${k}`} value={uClass[i]} step={0.5}
                onChange={(v) => setUClass(uClass.map((p, j) => (j === i ? Math.max(v || 0.5, 0.5) : p)))} />
            ))}
          </div>
        </>
      )}
      <h3>Depositie</h3>
      <label className="field check"><input type="checkbox" checked={base.depletion} onChange={(e) => setBase({ ...base, depletion: e.target.checked })} /> <span>Depositie onttrekken aan de pluim</span></label>
      <ResistanceControls c={base} setC={setBase}
        info={ap ? `Jaargemiddelde v_d ${(100 * ap.vd_m_s).toFixed(2)} cm/s (frequentiegewogen over sectoren en klassen).` : undefined} />
      <BackgroundControl on={bgOn} setOn={setBgOn} value={base.background_ug_m3} setValue={set('background_ug_m3')}
        compensation={base.compensation} setCompensation={(cp) => setBase({ ...base, compensation: cp })}
        wet={base.wet} setWet={(w) => setBase({ ...base, wet: w })} />
      <h3>Gebied (depositie-integraal)</h3>
      <AreaInputs value={area} onChange={setArea} />
      <h3>Kaart en receptor</h3>
      <div className="row2">
        <Field label="Kaartstraal" unit="m" value={R} onChange={(v) => setR(Math.min(Math.max(v || 100, 100), 5000))} step={250} />
        <Field label="Hoogte" unit="m" value={zMap} onChange={setZMap} step={0.5} />
      </div>
      <div className="row2">
        <Field label="Receptor x (oost)" unit="m" value={rx} onChange={setRx} step={50} />
        <Field label="Receptor y (noord)" unit="m" value={ry} onChange={setRy} step={50} />
      </div>
      <h3>Vaste receptoren ({receptors.length})</h3>
      <label className="field"><span>Naam</span>
        <input value={recName} placeholder={`R${receptors.length + 1}, bijv. Veluwe rand`} onChange={(e) => setRecName(e.target.value)} />
      </label>
      <div className="btnrow">
        <button className="btn btn-sm" onClick={() => {
          setReceptors([...receptors, { name: recName.trim() || `R${receptors.length + 1}`, rdX: Math.round(rd.x + rx), rdY: Math.round(rd.y + ry) }])
          setRecName('')
        }}>+ Huidige receptor vastleggen</button>
      </div>
      <div className="row2">
        <Field label="RD x" unit="m" value={rdIn.x} onChange={(v) => setRdIn({ ...rdIn, x: v })} step={100} />
        <Field label="RD y" unit="m" value={rdIn.y} onChange={(v) => setRdIn({ ...rdIn, y: v })} step={100} />
      </div>
      <div className="btnrow">
        <button className="btn btn-sm" disabled={!(rdIn.x > 0 && rdIn.y > 0)} onClick={() => {
          setReceptors([...receptors, { name: recName.trim() || `R${receptors.length + 1}`, rdX: Math.round(rdIn.x), rdY: Math.round(rdIn.y) }])
          setRecName('')
        }}>+ Op RD-coördinaten</button>
      </div>
      <p className="small muted">Klik op de kaart om de receptor te verplaatsen en leg hem dan vast, bijvoorbeeld op de rand van een Natura 2000-gebied. Vaste receptoren liggen op RD-coördinaten en blijven liggen als de stal verschuift; de tabel staat onder de kaart.</p>
      <AxisScaleSelect value={scale} onChange={setScale} />
    </aside>
  )

  if (!ap || !grid || !ring || !areaDep || !meteo.stats) {
    return <div className="page">{inputs}<section className="results"><p className="error">{meteo.error}</p></section></div>
  }

  const st = meteo.stats
  const rose = CLASSES.map((k, ki) => ({
    type: 'barpolar' as const,
    name: k,
    r: st.freq.map((row) => 100 * row[ki]),
    theta: st.freq.map((_, s) => (s * 360) / st.nSectors),
    width: st.freq.map(() => 360 / st.nSectors),
    marker: { color: CLASS_COLORS[ki] },
  }))
  const logC = grid.C.map((row) => row.map((v) => Math.log10(Math.max(v, 1e-3))))
  const logD = grid.D.map((row) => row.map((v) => Math.log10(Math.max(v, 0.1))))
  const cMaxLog = Math.max(...logC.flat())
  const dMaxLog = Math.max(...logD.flat())
  // kleurschaal: hoogstens 3 decaden, maar niet onder het laagste kaartniveau (belangrijk met achtergrond)
  const cMinLog = Math.max(cMaxLog - 3, Math.min(...logC.flat()), -3)
  const dMinLog = Math.max(dMaxLog - 3, Math.min(...logD.flat()), -1)
  const recDist = Math.hypot(rx, ry)
  const recRows = receptors.map((r) => {
    const x = r.rdX - rd.x
    const y = r.rdY - rd.y
    const d = Math.hypot(x, y)
    const deg = Math.round(((Math.atan2(x, y) * 180) / Math.PI + 360) % 360)
    const dep = ap.deposition_molN_ha_yr(x, y)
    return { ...r, x, y, d, deg, c: ap.concentration_ug_m3(x, y, zMap, false), dep, depTot: ap.deposition_molN_ha_yr(x, y, true) }
  })
  const recTrace = { x: recRows.map((r) => r.x), y: recRows.map((r) => r.y), text: recRows.map((r) => r.name), mode: 'text+markers' as const, textposition: 'top center' as const, textfont: { color: '#f59e0b', size: 10 }, marker: { size: 8, color: '#f59e0b' }, name: 'vaste receptoren', showlegend: false }
  const fmtDir = (deg: number) => `${COMPASS[Math.round(deg / 45) % 8]} (${deg}°)`
  const mapLayout = (title: string) => ({
    title: { text: title },
    xaxis: { title: { text: 'oost [m]' } },
    yaxis: { title: { text: 'noord [m]' }, scaleanchor: 'x' as const },
  })
  const receptorTrace = { x: [rx], y: [ry], mode: 'markers' as const, marker: { symbol: 'x', size: 10, color: '#e2e8f0' }, name: 'receptor', showlegend: false }
  const stalTrace = { x: [0], y: [0], mode: 'markers' as const, marker: { symbol: 'square', size: 10, color: '#00d4aa' }, name: 'stal', showlegend: false }

  return (
    <div className="page">
      {inputs}
      <section className="results">
        <ExportBar
          name="jaargemiddelde-profiel"
          csvLabel="Download CSV (profiel hoofdrichting)"
          title="StalEmissies 2026 — jaargemiddelde (windroos)"
          columns={() => [
            { name: 'afstand_m', values: ring.rs },
            { name: `C_hoofdrichting_${ring.max250.a}gr_ugm3`, values: ring.cMax },
            { name: 'C_tegenover_ugm3', values: ring.cOpp },
            { name: 'depositie_hoofdrichting_molN_ha_jr', values: ring.dMax },
            { name: '', values: [] },
            { name: 'ring_r_m', values: ring.curve.r },
            { name: 'ring_gem_depositie_molN_ha_jr', values: ring.curve.ringMean_molN_ha_yr },
            { name: 'cumulatief_gedeponeerd_fractie', values: ring.curve.cumFraction },
          ]}
          summary={[
            ['Meteo', `${st.source}${st.hours ? `, ${st.hours} uur` : ''}, ${st.nSectors} sectoren`],
            ['Stalemissie gedeponeerd < 1 km / < 3 km', `${(100 * ring.f1).toFixed(1)} / ${(100 * ring.f3).toFixed(1)} % van de stalemissie`],
            ['Gebied', `${areaDep.stal.area_ha.toFixed(1)} ha: ${areaDep.stal.total_kgN_yr.toFixed(1)} kg N/jaar (bijdrage stal)`],
            ...recRows.map((r): [string, string] => [`Receptor ${r.name} (RD ${r.rdX}, ${r.rdY}; ${r.d.toFixed(0)} m ${fmtDir(r.deg)})`, `${r.c.toFixed(3)} µg/m³ · ${sig(r.dep)} mol N = ${sig(molN_to_kgN(r.dep))} kg N/ha/jaar (stal)`]),
          ]}
        />
        <div className="metrics">
          <EmissionTile kgNH3_yr={nCows * ef} g_s={cfg.Q_g_s} origin={em.origin} />
          <Metric label={`Max. op 250 m, richting ${fmtDir(ring.max250.a)}`} value={(ring.max250.c * 1e6).toFixed(2)} unit="µg/m³ bijdrage" />
          <Metric label={`Receptor (${recDist.toFixed(0)} m)`} value={ap.concentration_ug_m3(rx, ry, zMap, bgOn).toFixed(2)} unit={bgOn ? 'µg/m³ incl. achtergrond' : 'µg/m³ bijdrage'} />
          <Metric label="Bijdrage < 1 µg/m³ vanaf" value={Number.isFinite(ring.below1) ? `${sig(ring.below1)} m` : '> 3 km'} unit={`in de hoofdrichting (${fmtDir(ring.max250.a)})`} />
          <Metric label="Depositie receptor" value={depBoth(ap.deposition_molN_ha_yr(rx, ry, bgOn))} unit={bgOn ? 'per ha per jaar, incl. achtergrond' : 'per ha per jaar'} />
          <Metric label="Depositie stal hoofdrichting" value={`${sig(interp(250, ring.rs, ring.dMax))} / ${sig(interp(500, ring.rs, ring.dMax))}`} unit="mol N/ha/jaar op 250 / 500 m" />
          <Metric label="Stalemissie gedeponeerd < 250 m / < 500 m" value={`${(100 * ring.f250).toFixed(1)} / ${(100 * ring.f500).toFixed(1)}`} unit={`% van de stalemissie; < 1 km: ${sig(molN_to_kgN(ring.f1 * emission_molN_yr))} kg N/jaar`} />
          <Metric label="Stalemissie gedeponeerd < 1 km / < 3 km" value={`${(100 * ring.f1).toFixed(1)} / ${(100 * ring.f3).toFixed(1)}`} unit="% van de stalemissie" />
          <AreaTopMetrics shape={area} stal={areaDep.stal} total={areaDep.total} />
          <VdTile label="v_d jaargemiddeld" vd_m_s={ap.vd_m_s} detail={`frequentiegewogen over sectoren en klassen; R_c niet-stomataal ${sig(base.Rc_s_m, 2)} s/m, huidmondjes overdag open; χ_eff ${sig(ap.chiEff_ug_m3, 2)} µg/m³`} />
          <BackgroundDepositionTile total_molN={ap.backgroundDeposition_molN_ha_yr} dry_molN={ap.backgroundDryDeposition_molN_ha_yr} wet_molN={ap.wetDeposition_molN_ha_yr} C_ug_m3={base.background_ug_m3} />
          <Metric label="Stabiel weer (E, F)" value={`${sig(100 * stableShare)} %`} unit={`van de tijd; gemiddelde wind ${sig(meanWind)} m/s (10 m)`} />
        </div>
        <p className="note">
          Jaargemiddelde over {st.nSectors} windsectoren × 6 stabiliteitsklassen ({st.source}{st.hours ? `, ${st.hours} uur` : ''}).
          Binnen een sector is de windrichting uniform verdeeld (sectorgemiddelde Gaussische pluim zonder harde randen).
          {bgOn ? ` ${BG_NOTE} Achtergronddepositie hier: ${depBoth(ap.backgroundDeposition_molN_ha_yr)} /ha/jaar (droog ${depBoth(ap.backgroundDryDeposition_molN_ha_yr)}, nat ${depBoth(ap.wetDeposition_molN_ha_yr)}).` : ''}
          {useUpload || meteoSrc === 'knmi' ? ' Stabiliteit uit Pasquill–Turner (straling overdag, bewolking ’s nachts).' : ' De indicatieve klimatologie is een ruwe schatting; laad voor een echte locatie KNMI-uurgegevens van het dichtstbijzijnde station.'}
          {` Windsnelheden gelden op 10 m; de pluim rekent met de wind op bronhoogte (${cfg.H_m} m) uit het stabiliteitsafhankelijke windprofiel (z₀ = 0,1 m), hetzelfde als voor u* en R_a: × ${ap.windFactorByClass.A.toFixed(2)} (A), ${ap.windFactor.toFixed(2)} (D), ${ap.windFactorByClass.F.toFixed(2)} (F).`}
        </p>
          <Plot
            data={rose}
            layout={{
              title: { text: 'Windroos (herkomst) per stabiliteitsklasse' },
              polar: {
                angularaxis: { direction: 'clockwise', rotation: 90, tickvals: [0, 45, 90, 135, 180, 225, 270, 315], ticktext: COMPASS },
                radialaxis: { ticksuffix: '%', angle: 90, tickangle: 90, tickfont: { size: 9 } },
              },
              barmode: 'stack', legend: { title: { text: 'Klasse' } },
            }}
            style={{ height: 420 }}
          />
          <Plot
            data={[
              { x: ring.rs, y: ring.cMax, name: `Benedenwinds ${fmtDir(ring.max250.a)}`, mode: 'lines' },
              { x: ring.rs, y: ring.cOpp, name: 'Tegenovergestelde richting', mode: 'lines', line: { dash: 'dot' } },
            ]}
            layout={{
              title: { text: `Jaargemiddelde langs de hoofdrichting (z = ${zMap} m)` },
              xaxis: { title: { text: 'afstand [m]' }, type: ax.x },
              yaxis: { title: { text: bgOn ? 'µg NH₃/m³ (incl. achtergrond)' : 'µg NH₃/m³ (bijdrage)' }, type: ax.y },
              legend: { orientation: 'h', y: -0.25 }, margin: { r: 80 },
            }}
            style={{ height: 380 }}
          />
        <Plot {...depositionPlot(ring.rs, depositionSeries(ring.dMax, ap.backgroundDeposition_molN_ha_yr, '#00d4aa', `Bijdrage stal ${fmtDir(ring.max250.a)}`), 'Jaargemiddelde depositie langs de hoofdrichting', scale)} style={{ height: 340 }} />
        <h3>Depositie over een oppervlak</h3>
        <AreaMetrics stal={areaDep.stal} total={areaDep.total} />
        <Plot
          data={[
            { x: ring.curve.r, y: ring.curve.cumFraction.map((f) => 100 * f), name: 'Gedeponeerd binnen straal', mode: 'lines', line: { color: '#00d4aa' },
              customdata: ring.curve.cumFraction.map((f) => molN_to_kgN(f * emission_molN_yr)),
              hovertemplate: 'binnen %{x:.0f} m: %{y:.2f} % = %{customdata:.1f} kg N/jaar<extra></extra>' },
            { x: [ring.curve.r[1]], y: [0], yaxis: 'y2', mode: 'markers', marker: { opacity: 0 }, showlegend: false, hoverinfo: 'skip' },
          ]}
          layout={{
            title: { text: 'Cumulatief gedeponeerd rond de stal (bijdrage stal)' },
            xaxis: { title: { text: 'straal [m]' }, type: ax.x },
            yaxis: { title: { text: '% van de stalemissie' }, range: [0, 100 * ring.f3 * 1.05], rangemode: 'tozero' },
            yaxis2: { title: { text: 'kg N/jaar' }, overlaying: 'y', side: 'right', showgrid: false,
              range: [0, molN_to_kgN(ring.f3 * emission_molN_yr) * 1.05] },
            margin: { r: 80 }, showlegend: false,
          }}
          style={{ height: 320 }}
        />
        <Plot
          data={[
            { type: 'heatmap', x: grid.g, y: grid.g, z: logC, colorscale: 'YlOrRd', reversescale: true, zmin: cMinLog, zmax: cMaxLog,
              colorbar: { title: { text: 'µg/m³' }, ...logAxis(cMinLog, cMaxLog) },
              hovertemplate: 'x %{x:.0f} m, y %{y:.0f} m<extra></extra>' },
            stalTrace, receptorTrace, recTrace,
          ]}
          layout={{ ...mapLayout(`Jaargemiddelde concentratie (${bgOn ? 'incl. achtergrond' : 'bijdrage stal'}) op ${zMap} m`), ...drawLayout, shapes: [areaShape(area)] }}
          onRelayout={(ev) => { const a = areaFromRelayout(ev as Record<string, unknown>, area); if (a) setArea(a) }} config={drawConfig}
          style={{ height: 520 }}
        />
        <Plot
          data={[
            { type: 'contour', x: grid.g, y: grid.g, z: logD, colorscale: 'Greens', reversescale: true,
              zmin: dMinLog, zmax: dMaxLog,
              contours: { coloring: 'heatmap', showlabels: false, start: dMinLog, end: dMaxLog, size: Math.max((dMaxLog - dMinLog) / 6, 0.02) },
              colorbar: { title: { text: 'mol N (kg N)<br>/ha/jaar' }, ...logAxisBoth(dMinLog, dMaxLog) },
              customdata: grid.D.map((row) => row.map((v) => [v, molN_to_kgN(v)])),
              hovertemplate: 'x %{x:.0f} m, y %{y:.0f} m<br>%{customdata[0]:.3g} mol N · %{customdata[1]:.3g} kg N /ha/jaar<extra></extra>' },
            stalTrace, receptorTrace, recTrace,
          ]}
          layout={{ ...mapLayout(bgOn ? 'Jaargemiddelde droge depositie (incl. achtergrond)' : 'Jaargemiddelde droge depositie (bijdrage stal)'), ...drawLayout, shapes: [areaShape(area)] }}
          onRelayout={(ev) => { const a = areaFromRelayout(ev as Record<string, unknown>, area); if (a) setArea(a) }} config={drawConfig}
          style={{ height: 520 }}
        />
        <h3>Kaart met ondergrond en Natura 2000</h3>
        <div className="row3">
          <Field label="Stal RD x" unit="m" value={rd.x} onChange={(v) => setRd({ ...rd, x: v })} step={100} />
          <Field label="Stal RD y" unit="m" value={rd.y} onChange={(v) => setRd({ ...rd, y: v })} step={100} />
          <label className="field"><span>Ondergrond</span>
            <select value={mapBase} onChange={(e) => setMapBase(e.target.value as BaseLayer)}>
              <option value="dark">Donker (PDOK BRT, geïnverteerd)</option>
              <option value="grijs">Topografisch grijs (PDOK BRT)</option>
              <option value="brt">Topografisch (PDOK BRT)</option>
              <option value="luchtfoto">Luchtfoto (PDOK)</option>
              <option value="osm">OpenStreetMap</option>
            </select>
          </label>
        </div>
        <div className="row3">
          <label className="field"><span>Overlay</span>
            <select value={mapLayer} onChange={(e) => setMapLayer(e.target.value as 'dep' | 'conc' | 'geen')}>
              <option value="dep">Depositie</option>
              <option value="conc">Concentratie</option>
              <option value="geen">Geen</option>
            </select>
          </label>
          <Field label="Doorzichtigheid overlay" unit="0–1" value={mapOpacity} onChange={(v) => setMapOpacity(Math.min(Math.max(v, 0), 1))} step={0.1} />
          <label className="field check"><input type="checkbox" checked={n2k} onChange={(e) => setN2k(e.target.checked)} /><span>Natura 2000-gebieden</span></label>
        </div>
        <MapView
          lat={ll.lat} lon={ll.lon} base={mapBase} natura2000={n2k} opacity={mapOpacity}
          overlay={mapLayer === 'geen' ? null : mapLayer === 'dep'
            ? { g: grid.g, z: grid.D, logMin: dMinLog, logMax: dMaxLog, label: `Depositie [mol N/ha/jaar]${bgOn ? ', incl. achtergrond' : ''}` }
            : { g: grid.g, z: grid.C, logMin: cMinLog, logMax: cMaxLog, label: `Concentratie [µg/m³] op ${zMap} m${bgOn ? ', incl. achtergrond' : ''}` }}
          area={area} receptor={[rx, ry]} receptors={recRows.map((r) => ({ name: r.name, x: r.x, y: r.y }))}
          onMoveStal={(la, lo) => { const p = wgs84ToRd(la, lo); setRd({ x: Math.round(p.x), y: Math.round(p.y) }) }}
          onClick={(x, y) => { setRx(x); setRy(y) }}
        />
        <p className="small muted">
          Sleep het vierkantje om de stal te verplaatsen; klik op de kaart om de receptor (×-punt, metrics bovenaan) daar te
          leggen, bijvoorbeeld in een Natura 2000-gebied. De overlay beslaat de kaartstraal ({R} m). Ondergrond: PDOK
          (Kadaster, Beeldmateriaal Nederland) of OpenStreetMap; Natura 2000: RVO via PDOK. Coördinaten RD ↔ WGS84 met de
          benaderingsformules (±1 m).
        </p>
        <h3>Vaste receptoren</h3>
        {recRows.length === 0 ? <p className="small muted">Nog geen vaste receptoren. Leg de huidige receptor vast of voer RD-coördinaten in (zijbalk, Kaart en receptor).</p> : (
          <>
            <table className="table">
              <thead><tr><th>Naam</th><th>RD x, y</th><th>Afstand, richting</th><th>Concentratie stal</th><th>Depositie stal</th><th>Incl. achtergrond</th><th></th></tr></thead>
              <tbody>
                {recRows.map((r, i) => (
                  <tr key={`${r.name}-${i}`}>
                    <td>{r.name}</td>
                    <td className="small">{r.rdX}, {r.rdY}</td>
                    <td>{r.d.toFixed(0)} m {fmtDir(r.deg)}</td>
                    <td>{r.c.toFixed(r.c < 0.1 ? 3 : 2)} µg/m³</td>
                    <td>{sig(r.dep)} mol N · <b>{sig(molN_to_kgN(r.dep))} kg N</b>/ha/jaar</td>
                    <td>{sig(molN_to_kgN(r.depTot))} kg N/ha/jaar</td>
                    <td><button className="link" onClick={() => { setRx(Math.round(r.x)); setRy(Math.round(r.y)) }}>als receptor</button> · <button className="link" onClick={() => setReceptors(receptors.filter((_, j) => j !== i))}>verwijderen</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="small muted">
              Jaargemiddeld met de gekozen windroos en de stalemissie {em.origin}; concentratie op {zMap} m. Depositie stal = droge depositie van de
              bijdrage van deze stal; incl. achtergrond = plus droge (met compensatiepunt) en natte achtergronddepositie.{' '}
              <button className="link" onClick={() => downloadText('receptoren.csv', ['naam;rd_x;rd_y;afstand_m;richting_graden;conc_stal_ug_m3;dep_stal_molN_ha_jr;dep_stal_kgN_ha_jr;dep_incl_achtergrond_kgN_ha_jr',
                ...recRows.map((r) => [r.name, r.rdX, r.rdY, r.d.toFixed(0), r.deg, r.c.toFixed(4), r.dep.toFixed(2), molN_to_kgN(r.dep).toFixed(3), molN_to_kgN(r.depTot).toFixed(3)].join(';'))].join('\n'), 'text/csv')}>Tabel als CSV ↓</button>
            </p>
          </>
        )}
      </section>
    </div>
  )
}
