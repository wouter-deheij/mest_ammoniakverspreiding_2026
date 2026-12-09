/**
 * Gedeeld bedrijf (plan T2): de invoer die op alle tabbladen hetzelfde moet zijn — diersoort, Rav-systeem,
 * aantal dierplaatsen, bedrijfsoppervlak, gebied voor de depositie en de achtergrond (concentratie,
 * compensatiepunt, natte depositie). Wordt bewaard in localStorage, zodat het bedrijf ook na herladen blijft.
 *
 * De Keten publiceert hier de berekende stalemissie per dierplaats over een heel jaar; Verspreiding en
 * Jaargemiddelde gebruiken die standaard als bronsterkte (T3: met de herkomst in de tegel).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { animalById, type AnimalProfile } from '../core/models/animals'
import type { RavMode } from '../core/models/ravTechniques'
import type { AreaShape } from '../core/models/area'
import { COMPENSATION_DEFAULTS, COMPENSATION_SCHEMA, WET_DEFAULTS, type CompensationSpec, type WetDepositionSpec } from '../core/models/deposition'
import { PLUME_DEFAULTS_2026 } from '../core/models/plume'
import { RD_DEFAULT, WIND_DEFAULTS, type WindChoice } from '../hooks/useWindRose'

export interface Farm {
  animalId: string
  ravCode: string
  ravMode: RavMode
  nAnimals: number
  /** Bedrijfsoppervlak [ha] (emissie per ha; standaardgebied) */
  area_ha: number
  /** Gebied voor de depositie-integraal (stal in de oorsprong) */
  area: AreaShape
  background_ug_m3: number
  /** Achtergrond meenemen in kaarten en concentratie */
  bgOn: boolean
  compensation: CompensationSpec
  wet: WetDepositionSpec
  /** Windroos voor het jaargemiddelde (Jaargemiddelde en Keten) */
  wind: WindChoice
  /** Ligging van de stal in RD-coördinaten [m] (kaart, dichtstbijzijnd KNMI-station) */
  rd: { x: number; y: number }
  /** Vaste receptoren (RD) voor de depositie, bijv. in een Natura 2000-gebied (J5) */
  receptors: { name: string; rdX: number; rdY: number }[]
}

/** Stalemissie zoals de Keten die berekent (heel jaar) */
export interface KetenEmission {
  ef_kgNH3_per_dp_yr: number
  animalId: string
  ravCode: string
  nAnimals: number
  /** true = over een heel jaar; false = alleen de gekozen periode, naar een jaar geschaald */
  yearly: boolean
}

export const farmCircle = (ha: number): AreaShape =>
  ({ kind: 'circle', cx_m: 0, cy_m: 0, width_m: 0, height_m: 0, radius_m: Math.round(Math.sqrt((ha * 10_000) / Math.PI)) })

const melkkoe = animalById('melkkoe')!
export const FARM_DEFAULTS: Farm = {
  animalId: 'melkkoe',
  ravCode: melkkoe.ravTraditional,
  ravMode: 'rav',
  nAnimals: melkkoe.n,
  area_ha: 60,
  area: farmCircle(60),
  background_ug_m3: PLUME_DEFAULTS_2026.background_ug_m3,
  bgOn: false,
  compensation: COMPENSATION_DEFAULTS,
  wet: WET_DEFAULTS,
  wind: WIND_DEFAULTS,
  rd: RD_DEFAULT,
  receptors: [],
}

const KEY = 'stalemissies.bedrijf.v1'

function loadFarm(): Farm {
  try {
    const s = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null
    if (!s) return FARM_DEFAULTS
    const f = { ...FARM_DEFAULTS, ...(JSON.parse(s) as Partial<Farm>) }
    // compensatiepunt van vóór het canopymodel (review 2026, §3.1): nieuwe standaard
    if (f.compensation?.schema !== COMPENSATION_SCHEMA) f.compensation = COMPENSATION_DEFAULTS
    return animalById(f.animalId) ? f : FARM_DEFAULTS
  } catch {
    return FARM_DEFAULTS
  }
}

interface Ctx {
  farm: Farm
  setFarm: (p: Partial<Farm>) => void
  resetFarm: () => void
  keten: KetenEmission | null
  setKeten: (k: KetenEmission | null) => void
}

const FarmContext = createContext<Ctx | null>(null)

export function FarmProvider({ children }: { children: ReactNode }) {
  const [farm, setFarmState] = useState<Farm>(loadFarm)
  const [keten, setKeten] = useState<KetenEmission | null>(null)
  const setFarm = useCallback((p: Partial<Farm>) => setFarmState((f) => {
    const changed = (Object.keys(p) as (keyof Farm)[]).some((k) => !Object.is(f[k], p[k]))
    return changed ? { ...f, ...p } : f
  }), [])
  const resetFarm = useCallback(() => setFarmState(FARM_DEFAULTS), [])
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(farm)) } catch { /* vol of geblokkeerd */ }
  }, [farm])
  const v = useMemo(() => ({ farm, setFarm, resetFarm, keten, setKeten }), [farm, setFarm, resetFarm, keten])
  return <FarmContext.Provider value={v}>{children}</FarmContext.Provider>
}

/** Bedrijf buiten een provider (tests, losse componenten): standaardwaarden, wijzigingen lokaal */
function useLocalFallback(): Ctx {
  const [farm, setF] = useState(FARM_DEFAULTS)
  const [keten, setKeten] = useState<KetenEmission | null>(null)
  return {
    farm, keten, setKeten,
    setFarm: (p) => setF((f) => ({ ...f, ...p })),
    resetFarm: () => setF(FARM_DEFAULTS),
  }
}

export function useFarm(): Ctx {
  const ctx = useContext(FarmContext)
  const local = useLocalFallback()
  return ctx ?? local
}

/**
 * Houdt het diersoortprofiel van een pagina gelijk aan het gedeelde bedrijf. `applied` is de diersoort
 * waarvoor de pagina-invoer nu geldt (onderdeel van de paginastatus, zodat scenario's die meenemen);
 * wijkt het bedrijf af, dan past `apply` het profiel toe op de pagina.
 */
export function useAnimalSync(farmAnimalId: string, applied: string, setApplied: (id: string) => void, apply: (a: AnimalProfile) => void) {
  const applyRef = useRef(apply)
  applyRef.current = apply
  useEffect(() => {
    if (farmAnimalId === applied) return
    const a = animalById(farmAnimalId)
    if (a) applyRef.current(a)
    setApplied(farmAnimalId)
  }, [farmAnimalId, applied, setApplied])
}
