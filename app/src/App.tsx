import { useEffect, useState, type ReactElement } from 'react'
import { FarmProvider, useFarm } from './state/farm'
import { NavContext } from './state/nav'
import { AboutPage } from './features/AboutPage'
import { CalibrationPage } from './features/CalibrationPage'
import { Toasts } from './components/Toast'
import { Jaar2026Page } from './features/Jaar2026Page'
import { Kelder2026Page } from './features/Kelder2026Page'
import { KetenPage } from './features/KetenPage'
import { KelderPage } from './features/KelderPage'
import { Plume2026Page } from './features/Plume2026Page'
import { PlumePage } from './features/PlumePage'
import { RavSystemsPage } from './features/RavSystemsPage'
import { Stal2026Page } from './features/Stal2026Page'
import { StalPage } from './features/StalPage'

type Version = '2026' | 'legacy'
type Tab = 'keten' | 'kelder' | 'stal' | 'pluim' | 'jaar' | 'kalibratie' | 'rav' | 'over'

const TABS: Record<Tab, { label: string; v2026: () => ReactElement; legacy?: () => ReactElement }> = {
  keten: { label: 'Keten (kelder → stal → omgeving)', v2026: () => <KetenPage /> },
  kelder: { label: 'Mestkelder (chemie)', v2026: () => <Kelder2026Page />, legacy: () => <KelderPage /> },
  stal: { label: 'Stal: vloer + kelder', v2026: () => <Stal2026Page />, legacy: () => <StalPage /> },
  pluim: { label: 'Verspreiding (Gaussische pluim)', v2026: () => <Plume2026Page />, legacy: () => <PlumePage /> },
  jaar: { label: 'Jaargemiddelde (windroos)', v2026: () => <Jaar2026Page /> },
  kalibratie: { label: 'Kalibratie', v2026: () => <CalibrationPage /> },
  rav: { label: 'Rav-systemen', v2026: () => <RavSystemsPage /> },
  over: { label: 'Over het model', v2026: () => <AboutPage />, legacy: () => <AboutPage /> },
}

/** Bedrijf terugzetten naar de standaardwaarden (gedeeld over alle tabbladen) */
function FarmReset() {
  const { farm, resetFarm } = useFarm()
  return (
    <button className="btn btn-sm btn-ghost" title={`Gedeeld bedrijf: ${farm.nAnimals} dierplaatsen ${farm.animalId}, ${farm.ravCode}, ${farm.area_ha} ha. Geldt op alle tabbladen en blijft bewaard in deze browser.`}
      onClick={() => { if (confirm('Gedeeld bedrijf (diersoort, Rav-systeem, aantal dieren, oppervlak, gebied en achtergrond) terugzetten naar de standaardwaarden?')) resetFarm() }}>
      Bedrijf: standaard
    </button>
  )
}

export default function App() {
  return <FarmProvider><AppInner /></FarmProvider>
}

function AppInner() {
  const [tab, setTab] = useState<Tab>('keten')
  const [version, setVersion] = useState<Version>('2026')
  // T1: bezochte tabbladen blijven geladen (verborgen), zodat de invoer bewaard blijft bij het wisselen.
  // De Keten rekent altijd mee: die levert de stalemissie voor Verspreiding en Jaargemiddelde.
  const [visited, setVisited] = useState<Set<string>>(() => new Set(['2026-keten']))
  const id = `${version}-${tab}`
  useEffect(() => {
    setVisited((v) => (v.has(id) ? v : new Set(v).add(id)))
    // grafieken in een verborgen tabblad hebben breedte 0: na tonen opnieuw schalen
    const t = setTimeout(() => window.dispatchEvent(new Event('resize')), 30)
    return () => clearTimeout(t)
  }, [id])
  const pageFor = (key: string) => {
    const [v, t] = key.split('-') as [Version, Tab]
    return v === '2026' || !TABS[t].legacy ? TABS[t].v2026() : TABS[t].legacy!()
  }
  const keys = [...new Set([...visited, id])]
  return (
    <NavContext.Provider value={(t) => { setVersion('2026'); setTab(t) }}>
    <div className="app">
      <header className="hdr">
        <div className="logo">STAL<span>·EMISSIES</span> 2026</div>
        <div className="hdr-sep" />
        {version === 'legacy' ? (
          <div className="hdr-status warn" title="Exacte vertaling van de Python-code uit 2025, inclusief de fouten uit de evaluatie. Alleen om eerdere resultaten te reproduceren.">
            ⚠ Legacy-modus: Python-code 2025 met bekende fouten, alleen ter vergelijking
          </div>
        ) : (
          <div className="hdr-status" title="Gecorrigeerde fysica (Henry, twee-filmoverdracht, vloercompartiment, sluitende N-balans, depositie onttrokken aan de pluim). Gekalibreerd op WLR 1286/744/1304 en Rav (zie tabblad Kalibratie).">
            NH₃ stal · kelder → stal → omgeving · model 2026, gekalibreerd op WLR-metingen en Rav (indicatief)
          </div>
        )}
        <div className="hdr-right">
          {version === '2026' && <FarmReset />}
          <div className="seg" role="group" aria-label="Modelversie">
            <button className={version === '2026' ? 'active' : ''} onClick={() => setVersion('2026')}>Model 2026</button>
            <button className={version === 'legacy' ? 'active' : ''} onClick={() => { setVersion('legacy'); if (!TABS[tab].legacy) setTab('kelder') }}>Legacy 2025</button>
          </div>
        </div>
      </header>
      <nav className="tabs">
        {(Object.keys(TABS) as Tab[]).filter((k) => version === '2026' || TABS[k].legacy).map((k) => (
          <button key={k} className={k === tab ? 'active' : ''} onClick={() => setTab(k)}>{TABS[k].label}</button>
        ))}
      </nav>
      <main>
        {keys.map((k) => (
          <div key={k} className="tabpane" hidden={k !== id}>{pageFor(k)}</div>
        ))}
      </main>
      <Toasts />
    </div>
    </NavContext.Provider>
  )
}
