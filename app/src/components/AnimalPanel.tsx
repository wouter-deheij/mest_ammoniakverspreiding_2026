import { useState } from 'react'
import { ANIMALS, animalById, excretion_kgN_yr, RAV_SOURCE, ravFactor, ravSystems, type AnimalGroup, type AnimalProfile } from '../core/models/animals'
import { Metric } from '../features/KelderPage'
import { TechniqueChips } from '../features/RavSystemsPage'
import { classifyRav, describeTechniques, howDetected, PRACTICE_REALIZATION, PRACTICE_SOURCE, type DetectedTechnique, type RavMode } from '../core/models/ravTechniques'

const GROUPS: AnimalGroup[] = ['Rundvee', 'Varkens', 'Pluimvee', 'Kleinvee', 'Paarden']

interface Props {
  animalId: string
  ravCode: string
  /** Kies een diersoort: de pagina past het profiel toe op de invoer */
  onAnimal: (a: AnimalProfile) => void
  onRav: (code: string) => void
  /** Rav-ontwerp of praktijk (WLR 1286) voor emissiearme vloeren; weglaten = geen keuze tonen */
  ravMode?: RavMode
  onRavMode?: (m: RavMode) => void
}

/** Keuze Rav-ontwerp / praktijk voor het effect van emissiearme vloeren */
export function RavModeSelect({ value, onChange }: { value: RavMode; onChange: (m: RavMode) => void }) {
  return (
    <>
      <label className="field"><span>Effect emissiearme vloer</span>
        <select value={value} onChange={(e) => onChange(e.target.value as RavMode)}>
          <option value="rav">Rav-ontwerp (zoals de Rav-factor)</option>
          <option value="praktijk">Praktijk (WLR 1286-metingen)</option>
        </select>
      </label>
      {value === 'praktijk' && (
        <p className="small muted" style={{ margin: 0 }}>
          Bij rundvee wordt van de vloertechnieken (snelle urineafvoer, afdichting, dichte vloer, beperkt besmeurd oppervlak)
          {' '}{(100 * PRACTICE_REALIZATION).toFixed(0)} % van de parameterverandering gerealiseerd. {PRACTICE_SOURCE}.
        </p>
      )}
    </>
  )
}

/** Keuze van diersoort/staltype en het Rav-stalsysteem (emissiefactor als referentie). */
export function AnimalPanel({ animalId, ravCode, onAnimal, onRav, ravMode, onRavMode }: Props) {
  const a = animalById(animalId) ?? ANIMALS[0]
  const systems = ravSystems(a)
  return (
    <>
      <label className="field"><span>Diersoort en staltype</span>
        <select value={a.id} onChange={(e) => { const n = animalById(e.target.value); if (n) onAnimal(n) }}>
          {GROUPS.map((g) => (
            <optgroup key={g} label={g}>
              {ANIMALS.filter((x) => x.group === g).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <p className="small muted" style={{ margin: 0 }}>
        {a.housing}. Excretie {excretion_kgN_yr(a)} kg N/dierplaats/jaar (WUM 2023); {a.floorModel === 'urineplas' ? 'urineplasmodel op de vloer' : 'vloer/strooisel met vaste TAN'}
        {a.pitArea_m2 > 0 ? ', mestkelder' : ', geen mestkelder (vaste mest)'}. Kiezen zet alle invoer op dit profiel.
      </p>
      <label className="field"><span>Rav-stalsysteem (referentie)</span>
        <select value={ravCode} onChange={(e) => onRav(e.target.value)} title={systems.find((s) => s.c === ravCode)?.o}>
          {systems.map((s) => (
            <option key={s.k} value={s.c}>{s.c} · {s.nh3} kg · {s.o.length > 70 ? s.o.slice(0, 70) + '…' : s.o}</option>
          ))}
        </select>
      </label>
      {ravMode && onRavMode && <RavModeSelect value={ravMode} onChange={onRavMode} />}
    </>
  )
}

/** Technieken van het gekozen Rav-systeem (leeg bij het traditionele systeem of zonder herkende techniek) */
export function ravTechniquesFor(animalId: string, ravCode: string, mode: RavMode = 'rav'): DetectedTechnique[] {
  const a = animalById(animalId) ?? ANIMALS[0]
  if (ravCode === a.ravTraditional) return []
  const r = ravSystems(a).find((x) => x.c === ravCode)
  return r ? classifyRav(r, a, mode) : []
}

/**
 * Vergelijking van het model met de Rav-factoren. Het gekozen Rav-systeem is mechanistisch in het
 * model toegepast (technieken hieronder); `trad_kg` is hetzelfde model zonder die technieken.
 */
export function RavCompare({ animalId, ravCode, model_kg, trad_kg, mode = 'rav' }: { animalId: string; ravCode: string; model_kg: number; trad_kg?: number; mode?: RavMode }) {
  const a = animalById(animalId) ?? ANIMALS[0]
  const trad = ravFactor(a.ravTraditional)
  const sys = ravFactor(ravCode)
  const ts = ravTechniquesFor(animalId, ravCode, mode)
  const isTrad = ravCode === a.ravTraditional
  const f = (v: number) => v.toFixed(v < 1 ? 3 : 1)
  const red = (x: number, ref: number) => `${x <= ref ? '−' : '+'}${Math.abs(100 * (x / ref - 1)).toFixed(0)} % t.o.v. traditioneel`
  return (
    <>
      <div className="metrics">
        <Metric label={isTrad ? 'Model (traditioneel)' : `Model (${ravCode}, ${mode === 'praktijk' ? 'praktijk' : 'mechanistisch'})`} value={f(model_kg)} unit={trad_kg !== undefined && ts.length ? `kg NH₃/dp/jaar; ${red(model_kg, trad_kg)}` : 'kg NH₃/dierplaats/jaar'} />
        {trad_kg !== undefined && ts.length > 0 && <Metric label="Model traditioneel" value={f(trad_kg)} unit="kg NH₃/dp/jaar (zonder de technieken)" />}
        {trad !== undefined && <Metric label={`Rav traditioneel (${a.ravTraditional})`} value={String(trad)} unit={`model / Rav = ${((trad_kg ?? model_kg) / trad).toFixed(2)}`} />}
        {sys !== undefined && !isTrad && trad && <Metric label={`Rav ${ravCode}`} value={String(sys)} unit={red(sys, trad)} />}
      </div>
      {!isTrad && (
        <p className="small" style={{ margin: '4px 0' }}>
          <b>In het model toegepast:</b>{' '}
          {ts.length ? <TechniqueChips techniques={ts.map((d) => ({ id: d.technique.id, label: d.technique.label, how: howDetected(d), basis: d.technique.basis }))} /> : <span className="muted">geen techniek herkend; het model rekent dit systeem als traditioneel</span>}
        </p>
      )}
      {!isTrad && ts.length > 0 && <p className="small muted" style={{ margin: 0 }}>{describeTechniques(ts).join('; ')}.</p>}
      <p className="small muted" style={{ margin: 0 }}>
        Rav: {RAV_SOURCE.bron}. {RAV_SOURCE.opmerking} Kleur: groen = getal uit de Rav-omschrijving, blauw = gekalibreerd, oranje = aanname.
        Alle systemen naast elkaar: tabblad Rav-systemen.
      </p>
    </>
  )
}

/**
 * Bronkeuze voor de verspreidingspagina's: diersoort en Rav-stalsysteem bepalen het aantal
 * dierplaatsen, de emissie per dierplaats (Rav-factor) en de gebouwmaten.
 */
export function SourcePicker({ onPick }: { onPick: (p: { n: number; ef: number; width_m: number; height_m: number; label: string }) => void }) {
  const [animalId, setAnimalId] = useState('melkkoe')
  const [ravCode, setRavCode] = useState('A 1.100')
  const a = animalById(animalId) ?? ANIMALS[0]
  return (
    <AnimalPanel
      animalId={animalId}
      ravCode={ravCode}
      onAnimal={(n) => {
        setAnimalId(n.id)
        setRavCode(n.ravTraditional)
        onPick({ n: n.n, ef: ravFactor(n.ravTraditional) ?? 0, width_m: n.building.width_m, height_m: n.building.height_m, label: n.label })
      }}
      onRav={(code) => {
        setRavCode(code)
        onPick({ n: a.n, ef: ravFactor(code) ?? 0, width_m: a.building.width_m, height_m: a.building.height_m, label: `${a.label}, ${code}` })
      }}
    />
  )
}
