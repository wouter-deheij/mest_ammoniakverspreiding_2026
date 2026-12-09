import { AnimalPanel } from './AnimalPanel'
import { Field } from './Field'
import { animalById, ravFactor } from '../core/models/animals'
import { useFarm } from '../state/farm'
import { TabLink } from '../state/nav'

/** Herkomst van de stalemissie op Verspreiding en Jaargemiddelde (plan T2/T3) */
export type EmissionSrc = 'keten' | 'rav' | 'zelf'

export interface StalEmission {
  /** kg NH₃ per dierplaats per jaar */
  ef: number
  /** Korte herkomst voor de tegel, bijv. "uit de Keten (jaar)" */
  origin: string
  /** Keten gekozen maar (nog) niet beschikbaar: Rav-factor als vervanging */
  fallback: boolean
}

/** Stalemissie per dierplaats volgens de gekozen herkomst */
export function useStalEmission(src: EmissionSrc, efOwn: number): StalEmission {
  const { farm, keten } = useFarm()
  const rav = ravFactor(farm.ravCode)
  const ravEm = (fallback: boolean): StalEmission => ({
    ef: rav ?? efOwn,
    origin: rav !== undefined ? `Rav-factor ${farm.ravCode}${fallback ? ' (Keten rekent nog)' : ''}` : 'zelf ingevuld (geen Rav-factor)',
    fallback,
  })
  if (src === 'zelf') return { ef: efOwn, origin: 'zelf ingevuld', fallback: false }
  if (src === 'rav') return ravEm(false)
  const ok = keten && keten.animalId === farm.animalId && keten.ravCode === farm.ravCode && Number.isFinite(keten.ef_kgNH3_per_dp_yr)
  if (!ok) return ravEm(true)
  const a = animalById(keten.animalId)
  return { ef: keten.ef_kgNH3_per_dp_yr, origin: `uit de Keten (heel jaar, ${a?.label ?? keten.animalId}, ${keten.ravCode})`, fallback: false }
}

/**
 * Bron-invoer: diersoort en Rav-systeem van het gedeelde bedrijf, aantal dierplaatsen en de herkomst van de
 * emissie per dierplaats (Keten / Rav-factor / zelf).
 */
export function EmissionSourcePanel({ src, setSrc, efOwn, setEfOwn, em }: {
  src: EmissionSrc; setSrc: (s: EmissionSrc) => void; efOwn: number; setEfOwn: (v: number) => void; em: StalEmission
}) {
  const { farm, setFarm } = useFarm()
  return (
    <>
      <AnimalPanel animalId={farm.animalId} ravCode={farm.ravCode}
        onAnimal={(a) => setFarm({ animalId: a.id, ravCode: a.ravTraditional, nAnimals: a.n })}
        onRav={(code) => setFarm({ ravCode: code })} ravMode={farm.ravMode} onRavMode={(m) => setFarm({ ravMode: m })} />
      <Field label="Aantal dierplaatsen" value={farm.nAnimals} onChange={(v) => setFarm({ nAnimals: Math.max(Math.round(v || 0), 0) })} step={1} />
      <label className="field"><span>Emissie per dierplaats</span>
        <select value={src} onChange={(e) => setSrc(e.target.value as EmissionSrc)}>
          <option value="keten">Uit de Keten (berekend, heel jaar)</option>
          <option value="rav">Rav-factor van het gekozen systeem</option>
          <option value="zelf">Zelf invullen</option>
        </select>
      </label>
      {src === 'zelf'
        ? <Field label="Emissie per dierplaats" unit="kg NH₃/jaar" value={efOwn} onChange={setEfOwn} step={0.5} />
        : <p className="small muted" style={{ margin: 0 }}>{em.ef.toFixed(1)} kg NH₃/dierplaats/jaar, {em.origin}. <TabLink to="keten">Keten openen →</TabLink></p>}
      <p className="small muted" style={{ margin: 0 }}>Diersoort, Rav-systeem, aantal dieren, gebied en achtergrond gelden voor het hele bedrijf, op alle tabbladen.</p>
    </>
  )
}
