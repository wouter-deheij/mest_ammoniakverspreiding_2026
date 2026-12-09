import { createContext, useContext } from 'react'

/** Tabbladen waarnaar een pagina kan doorklikken (plan T4) */
export type NavTab = 'keten' | 'kelder' | 'stal' | 'pluim' | 'jaar' | 'kalibratie' | 'rav' | 'over'

export const NavContext = createContext<(t: NavTab) => void>(() => {})

/** Ga naar een ander tabblad (model 2026); het gedeelde bedrijf gaat mee */
export const useNav = () => useContext(NavContext)

/** Link naar een ander tabblad */
export function TabLink({ to, children }: { to: NavTab; children: React.ReactNode }) {
  const nav = useNav()
  return <button type="button" className="link" onClick={() => nav(to)}>{children}</button>
}
