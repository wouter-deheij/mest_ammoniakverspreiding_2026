/**
 * U4: rendertests voor alle tabbladen. Elke pagina wordt in Node naar HTML gerenderd (react-dom/server, geen
 * browser nodig) met de standaardinvoer. Getoetst: renderen zonder fout, geen NaN/undefined/Infinity in de tekst
 * (tegels, tabellen, invoervelden) en geen grafiek waarvan een reeks alleen uit ongeldige getallen bestaat.
 *
 * Wat niet in een browser draait, wordt vervangen:
 *  - Plot (Plotly) en MapView (Leaflet): stubs die alleen de grafiekdata bewaren voor de controle;
 *  - useWorkerTask: rekent de taak direct (zelfde TASKS als de Web Worker), zodat ook de resultaten van de
 *    achtergrondberekeningen (jaarbalans Keten, Rav-systemen, kalibratie) in de HTML staan;
 *  - useKnmiRoses: de KNMI-windrozen direct uit het JSON-bestand (in de app pas na een dynamische import).
 * Effecten (useEffect) draaien bij server-rendering niet; wat pas na een effect verschijnt, valt hierbuiten.
 */
import { createElement, type ComponentType } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import roses from '../../data/knmi_windrozen.json'

const plots: { title: string; data: { name?: string; x?: unknown; y?: unknown; z?: unknown }[] }[] = []

vi.mock('../../components/Plot', () => ({
  THEME: {},
  themedLayout: (l: unknown) => l,
  downloadPng: () => {},
  Plot: (p: { data?: unknown[]; layout?: { title?: { text?: string } | string } }) => {
    const t = p.layout?.title
    plots.push({ title: typeof t === 'string' ? t : t?.text ?? '', data: (p.data ?? []) as never })
    return null
  },
}))
vi.mock('../../components/MapView', () => ({ MapView: () => null }))
vi.mock('../../hooks/useWorkerTask', async () => {
  const { TASKS } = await import('../../core/tasks')
  const cache = new Map<string, unknown>()
  const runTask = async (task: string, args: unknown) => ({ result: (TASKS as Record<string, (a: unknown) => unknown>)[task](args), ms: 0 })
  return {
    runTask,
    useWorkerTask: (task: string, args: unknown) => {
      if (!args) return { data: null, busy: false, error: null, ms: 0 }
      const key = task + JSON.stringify(args)
      if (!cache.has(key)) cache.set(key, (TASKS as Record<string, (a: unknown) => unknown>)[task](args))
      return { data: cache.get(key), busy: false, error: null, ms: 0 }
    },
  }
})
vi.mock('../../hooks/useWindRose', async (orig) => ({
  ...(await orig<typeof import('../../hooks/useWindRose')>()),
  useKnmiRoses: () => roses,
}))

/** Zichtbare tekst plus de waarden van invoervelden en titels */
function textOf(html: string): string {
  const attrs = [...html.matchAll(/\s(?:value|title)="([^"]*)"/g)].map((m) => m[1])
  const body = html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ')
  return `${body}\n${attrs.join('\n')}`
}

const bad = /\bNaN\b|\bundefined\b|\bInfinity\b/

function flat(v: unknown): number[] {
  if (Array.isArray(v)) return v.flatMap(flat)
  return typeof v === 'number' ? [v] : []
}

async function check(name: string, load: () => Promise<ComponentType>) {
  plots.length = 0
  const Page = await load()
  const html = renderToString(createElement(Page))
  expect(html.length, `${name}: lege pagina`).toBeGreaterThan(500)
  const text = textOf(html)
  const hit = text.match(new RegExp(`.{0,80}(${bad.source}).{0,40}`))
  expect(hit?.[0], `${name}: ongeldige waarde in de tekst`).toBeUndefined()
  for (const p of plots) {
    for (const tr of p.data) {
      for (const k of ['y', 'z'] as const) {
        const nums = flat(tr[k])
        if (nums.length) expect(nums.some(Number.isFinite), `${name}: grafiek "${p.title}", reeks "${tr.name ?? '?'}" (${k}) heeft geen enkel geldig getal`).toBe(true)
      }
    }
  }
  return { html, text, plots: [...plots] }
}

beforeEach(() => { plots.length = 0 })

it('de controle herkent ongeldige waarden', () => {
  expect(bad.test(textOf('<div class="metric-value">NaN</div>'))).toBe(true)
  expect(bad.test(textOf('<input value="undefined"/>'))).toBe(true)
  expect(bad.test(textOf('<div>12,3 kg</div>'))).toBe(false)
})

describe('tabbladen renderen zonder fouten en zonder NaN (U4)', () => {
  it('Keten', async () => {
    const r = await check('Keten', async () => (await import('../KetenPage')).KetenPage)
    expect(r.text).toMatch(/Kerngetallen bedrijf/i)
    expect(r.text).toMatch(/NEMA/)
  }, 120_000)
  it('Mestkelder (chemie)', async () => {
    const r = await check('Mestkelder', async () => (await import('../Kelder2026Page')).Kelder2026Page)
    expect(r.text).toMatch(/Herkomst TAN/)
  }, 60_000)
  it('Stal: vloer + kelder', async () => {
    const r = await check('Stal', async () => (await import('../Stal2026Page')).Stal2026Page)
    expect(r.text).toMatch(/Toetsing WLR 1286/)
  }, 60_000)
  it('Verspreiding', async () => {
    const r = await check('Verspreiding', async () => (await import('../Plume2026Page')).Plume2026Page)
    expect(r.text).toMatch(/Stalemissie gedeponeerd/)
  }, 60_000)
  it('Jaargemiddelde', async () => {
    const r = await check('Jaargemiddelde', async () => (await import('../Jaar2026Page')).Jaar2026Page)
    expect(r.text).toMatch(/Deelen/)
  }, 60_000)
  it('Kalibratie', async () => {
    const r = await check('Kalibratie', async () => (await import('../CalibrationPage')).CalibrationPage)
    expect(r.text).toMatch(/Melkvee \(WLR 1286/)
  }, 180_000)
  it('Validatie (losse toetsen)', async () => {
    const r = await check('Validatie', async () => (await import('../SeasonValidation')).SeasonValidation)
    expect(r.text).toMatch(/onafhankelijk/)
  }, 180_000)
  it('Rav-systemen', async () => {
    const r = await check('Rav-systemen', async () => (await import('../RavSystemsPage')).RavSystemsPage)
    expect(r.text).toMatch(/Rav-systemen/)
  }, 180_000)
  it('Over het model', async () => {
    const r = await check('Over het model', async () => (await import('../AboutPage')).AboutPage)
    expect(r.text).toMatch(/Wat dit model niet doet/)
  })
  it('Legacy 2025: kelder, stal, pluim', async () => {
    await check('Legacy kelder', async () => (await import('../KelderPage')).KelderPage)
    await check('Legacy stal', async () => (await import('../StalPage')).StalPage)
    await check('Legacy pluim', async () => (await import('../PlumePage')).PlumePage)
  }, 60_000)
})
