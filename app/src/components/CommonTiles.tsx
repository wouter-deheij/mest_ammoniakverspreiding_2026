/**
 * Gedeelde tegels (plan T5), zodat labels, eenheden en afronding op Verspreiding en Jaargemiddelde gelijk zijn.
 * Vaste volgorde op die pagina's: emissie → concentratie → depositie → gebied → depositiesnelheid en achtergrond → weer.
 */
import { Metric } from '../features/KelderPage'
import { sig } from './deposition'
import { MW, molN_to_kgN } from '../core/units'

/** Stalemissie: kg NH₃/jaar, g/s, kg N/jaar en de herkomst */
export function EmissionTile({ kgNH3_yr, g_s, origin }: { kgNH3_yr: number; g_s: number; origin: string }) {
  return <Metric label="Emissie stal" value={`${sig(kgNH3_yr)} kg NH₃/jaar`} unit={`${sig(g_s)} g/s · ${sig((kgNH3_yr * MW.N) / MW.NH3)} kg N/jaar · ${origin}`} />
}

/** Depositiesnelheid met de weerstanden */
export function VdTile({ label = 'v_d', vd_m_s, detail }: { label?: string; vd_m_s: number; detail: string }) {
  return <Metric label={label} value={`${(vd_m_s * 100).toFixed(2)} cm/s`} unit={detail} />
}

/** Achtergronddepositie droog + nat */
export function BackgroundDepositionTile({ total_molN, dry_molN, wet_molN, C_ug_m3 }: { total_molN: number; dry_molN: number; wet_molN: number; C_ug_m3: number }) {
  return (
    <Metric label="Achtergronddepositie" value={`${sig(molN_to_kgN(total_molN))} kg N/ha/jaar`}
      unit={`droog ${sig(molN_to_kgN(dry_molN))} + nat ${sig(molN_to_kgN(wet_molN))} (bij ${sig(C_ug_m3)} µg/m³)`} />
  )
}
