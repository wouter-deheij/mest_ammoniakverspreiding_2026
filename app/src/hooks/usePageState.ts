import { useRef } from 'react'

type Entries = Record<string, readonly [unknown, (v: never) => void]>

/**
 * Bundelt losse useState-waarden van een pagina tot één scenario-object (voor opslaan/laden).
 * De standaardwaarden zijn de waarden bij de eerste render.
 */
export function usePageState<E extends Entries>(entries: E) {
  const state = Object.fromEntries(Object.entries(entries).map(([k, [v]]) => [k, v])) as { [K in keyof E]: E[K][0] }
  const defaults = useRef(state).current
  const load = (s: typeof state) => {
    for (const [k, [, set]] of Object.entries(entries)) (set as (v: unknown) => void)(s[k as keyof E])
  }
  return { state, defaults, load }
}
