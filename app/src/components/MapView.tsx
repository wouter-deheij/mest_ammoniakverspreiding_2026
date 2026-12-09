import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { AreaShape } from '../core/models/area'
import { latLonToLocal, localToLatLon } from '../core/geo'

export type BaseLayer = 'dark' | 'grijs' | 'brt' | 'luchtfoto' | 'osm'

const BASES: Record<BaseLayer, { url: string; attribution: string; maxZoom: number; subdomains?: string; className?: string }> = {
  // donker: PDOK BRT grijs, in de browser geïnverteerd (geen API-sleutel nodig)
  dark: {
    url: 'https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/grijs/EPSG:3857/{z}/{x}/{y}.png',
    attribution: 'Kaartgegevens © <a href="https://www.kadaster.nl">Kadaster</a> (PDOK)', maxZoom: 19, className: 'tiles-dark',
  },
  grijs: {
    url: 'https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/grijs/EPSG:3857/{z}/{x}/{y}.png',
    attribution: 'Kaartgegevens © <a href="https://www.kadaster.nl">Kadaster</a> (PDOK)', maxZoom: 19,
  },
  brt: {
    url: 'https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/standaard/EPSG:3857/{z}/{x}/{y}.png',
    attribution: 'Kaartgegevens © <a href="https://www.kadaster.nl">Kadaster</a> (PDOK)', maxZoom: 19,
  },
  luchtfoto: {
    url: 'https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg',
    attribution: 'Luchtfoto © Beeldmateriaal Nederland (PDOK)', maxZoom: 19,
  },
  osm: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 19,
  },
}

const N2000_WMS = 'https://service.pdok.nl/rvo/natura2000/wms/v1_0'

/** YlOrRd-achtige kleurschaal, t in [0,1] */
function color(t: number): [number, number, number] {
  const stops: [number, [number, number, number]][] = [
    [0, [255, 255, 204]], [0.25, [254, 217, 118]], [0.5, [253, 141, 60]], [0.75, [227, 26, 28]], [1, [128, 0, 38]],
  ]
  const x = Math.min(Math.max(t, 0), 1)
  for (let i = 1; i < stops.length; i++) {
    if (x <= stops[i][0]) {
      const [t0, c0] = stops[i - 1]
      const [t1, c1] = stops[i]
      const f = (x - t0) / (t1 - t0)
      return [0, 1, 2].map((k) => Math.round(c0[k] + f * (c1[k] - c0[k]))) as [number, number, number]
    }
  }
  return stops[stops.length - 1][1]
}

/** Grid (rijen = y oplopend) als PNG-dataURL met log-kleurschaal; waarden onder vmin transparant */
function gridToDataUrl(z: number[][], logMin: number, logMax: number, alpha: number): string {
  const ny = z.length
  const nx = z[0]?.length ?? 0
  const cv = document.createElement('canvas')
  cv.width = nx
  cv.height = ny
  const ctx = cv.getContext('2d')!
  const img = ctx.createImageData(nx, ny)
  for (let j = 0; j < ny; j++) {
    const row = z[ny - 1 - j] // beeldrij 0 = noord
    for (let i = 0; i < nx; i++) {
      const v = row[i]
      const o = 4 * (j * nx + i)
      if (!(v > 0) || Math.log10(v) < logMin) { img.data[o + 3] = 0; continue }
      const [r, g, b] = color((Math.log10(v) - logMin) / (logMax - logMin || 1))
      img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = Math.round(255 * alpha)
    }
  }
  ctx.putImageData(img, 0, 0)
  return cv.toDataURL()
}

export interface MapOverlay {
  /** Gridcoördinaten [m] (gelijk voor x en y) en waarden z[iy][ix] */
  g: number[]
  z: number[][]
  logMin: number
  logMax: number
  label: string
}

interface Props {
  lat: number
  lon: number
  base: BaseLayer
  natura2000: boolean
  overlay: MapOverlay | null
  opacity: number
  area?: AreaShape
  receptor?: [number, number]
  /** Vaste receptoren (lokaal [m] t.o.v. de stal) met naam */
  receptors?: { name: string; x: number; y: number }[]
  /** Stal verslepen: nieuwe lat/lon */
  onMoveStal: (lat: number, lon: number) => void
  /** Klik op de kaart: lokale coördinaten [m] t.o.v. de stal */
  onClick?: (x_m: number, y_m: number) => void
}

/** Leaflet-kaart met PDOK/OSM-ondergrond, Natura 2000 (PDOK WMS) en een concentratie- of depositie-overlay. */
export function MapView({ lat, lon, base, natura2000, overlay, opacity, area, receptor, receptors, onMoveStal, onClick }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layers = useRef<{ base?: L.TileLayer; n2k?: L.TileLayer.WMS; img?: L.ImageOverlay; stal?: L.Marker; area?: L.Layer; rec?: L.CircleMarker; recs?: L.LayerGroup }>({})
  const fitted = useRef('')
  const bounds = useRef<L.LatLngBoundsExpression | null>(null)
  const cb = useRef({ onMoveStal, onClick, lat, lon })
  cb.current = { onMoveStal, onClick, lat, lon }

  // kaart aanmaken
  useEffect(() => {
    if (!el.current || map.current) return
    const m = L.map(el.current, { center: [lat, lon], zoom: 13 })
    L.control.scale({ imperial: false }).addTo(m)
    m.on('click', (e: L.LeafletMouseEvent) => {
      const [x, y] = latLonToLocal(cb.current.lat, cb.current.lon, e.latlng.lat, e.latlng.lng)
      cb.current.onClick?.(Math.round(x), Math.round(y))
    })
    map.current = m
    // in een verborgen tabblad heeft de kaart maat 0: zodra hij zichtbaar wordt opnieuw schalen en de overlay inpassen
    let wasHidden = el.current.clientWidth === 0
    const ro = new ResizeObserver(() => {
      const hidden = !el.current || el.current.clientWidth === 0
      if (!hidden) {
        m.invalidateSize()
        if (wasHidden && bounds.current) m.fitBounds(bounds.current, { padding: [20, 20] })
      }
      wasHidden = hidden
    })
    ro.observe(el.current)
    return () => {
      ro.disconnect()
      m.remove()
      map.current = null
      layers.current = {}
      fitted.current = '' // StrictMode maakt de kaart opnieuw aan

    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ondergrond
  useEffect(() => {
    const m = map.current
    if (!m) return
    layers.current.base?.remove()
    const b = BASES[base]
    layers.current.base = L.tileLayer(b.url, { attribution: b.attribution, maxZoom: b.maxZoom, ...(b.subdomains ? { subdomains: b.subdomains } : {}), ...(b.className ? { className: b.className } : {}) }).addTo(m)
    layers.current.base.bringToBack()
  }, [base])

  // Natura 2000
  useEffect(() => {
    const m = map.current
    if (!m) return
    layers.current.n2k?.remove()
    layers.current.n2k = undefined
    if (natura2000) {
      layers.current.n2k = L.tileLayer.wms(N2000_WMS, {
        layers: 'natura2000', format: 'image/png', transparent: true, opacity: 0.55,
        attribution: 'Natura 2000 © RVO (PDOK)',
      }).addTo(m)
    }
  }, [natura2000])

  // stal (sleepbaar) en centreren bij een nieuwe locatie
  useEffect(() => {
    const m = map.current
    if (!m) return
    if (!layers.current.stal) {
      const icon = L.divIcon({ className: 'stal-icon', iconSize: [16, 16], html: '' })
      const mk = L.marker([lat, lon], { icon, draggable: true, title: 'Stal (sleep om te verplaatsen)' }).addTo(m)
      mk.on('dragend', () => { const p = mk.getLatLng(); cb.current.onMoveStal(p.lat, p.lng) })
      layers.current.stal = mk
    } else {
      layers.current.stal.setLatLng([lat, lon])
    }
    if (!m.getBounds().contains([lat, lon])) m.setView([lat, lon])
  }, [lat, lon])

  // overlay
  useEffect(() => {
    const m = map.current
    if (!m) return
    layers.current.img?.remove()
    layers.current.img = undefined
    if (!overlay || overlay.g.length < 2) return
    const g = overlay.g
    const h = (g[1] - g[0]) / 2
    const sw = localToLatLon(lat, lon, g[0] - h, g[0] - h)
    const ne = localToLatLon(lat, lon, g[g.length - 1] + h, g[g.length - 1] + h)
    const url = gridToDataUrl(overlay.z, overlay.logMin, overlay.logMax, 1)
    layers.current.img = L.imageOverlay(url, [sw, ne], { opacity, interactive: false, className: 'grid-overlay' }).addTo(m)
    // inzoomen op de overlay als de kaartstraal of de locatie verandert
    const key = `${g[0]}|${g[g.length - 1]}|${lat.toFixed(4)}|${lon.toFixed(4)}`
    if (fitted.current !== key) {
      fitted.current = key
      bounds.current = [sw, ne]
      // na de eerste layout heeft de container pas zijn echte maat
      setTimeout(() => {
        if (map.current !== m) return // kaart intussen opgeruimd
        m.invalidateSize()
        m.fitBounds([sw, ne], { padding: [20, 20] })
      }, 50)
    }
  }, [overlay, lat, lon, opacity])

  // gebied en receptor
  useEffect(() => {
    const m = map.current
    if (!m) return
    layers.current.area?.remove()
    layers.current.rec?.remove()
    layers.current.recs?.remove()
    const style = { color: '#4facfe', weight: 2, dashArray: '6 4', fill: false }
    if (area) {
      if (area.kind === 'circle') {
        layers.current.area = L.circle(localToLatLon(lat, lon, area.cx_m, area.cy_m), { radius: area.radius_m ?? 0, ...style }).addTo(m)
      } else {
        layers.current.area = L.rectangle([
          localToLatLon(lat, lon, area.cx_m - area.width_m / 2, area.cy_m - area.height_m / 2),
          localToLatLon(lat, lon, area.cx_m + area.width_m / 2, area.cy_m + area.height_m / 2),
        ], style).addTo(m)
      }
    }
    if (receptor) {
      layers.current.rec = L.circleMarker(localToLatLon(lat, lon, receptor[0], receptor[1]), { radius: 6, color: '#e2e8f0', weight: 2, fillOpacity: 0 })
        .bindTooltip('receptor').addTo(m)
    }
    if (receptors?.length) {
      const g = L.layerGroup()
      receptors.forEach((r) => L.circleMarker(localToLatLon(lat, lon, r.x, r.y), { radius: 5, color: '#f59e0b', weight: 2, fillColor: '#f59e0b', fillOpacity: 0.6 })
        .bindTooltip(r.name, { permanent: true, direction: 'right', className: 'rec-label' }).addTo(g))
      layers.current.recs = g.addTo(m)
    }
  }, [area, receptor, receptors, lat, lon])

  return (
    <div>
      <div ref={el} className="map" />
      {overlay && <ColorBar overlay={overlay} />}
    </div>
  )
}

function ColorBar({ overlay }: { overlay: MapOverlay }) {
  const n = 5
  const ticks = Array.from({ length: n }, (_, i) => overlay.logMin + ((overlay.logMax - overlay.logMin) * i) / (n - 1))
  const grad = Array.from({ length: 11 }, (_, i) => { const [r, g, b] = color(i / 10); return `rgb(${r},${g},${b}) ${i * 10}%` }).join(', ')
  return (
    <div className="colorbar">
      <div className="colorbar-grad" style={{ background: `linear-gradient(to right, ${grad})` }} />
      <div className="colorbar-ticks">
        {ticks.map((t) => <span key={t}>{(10 ** t).toPrecision(2)}</span>)}
      </div>
      <div className="small muted">{overlay.label} (logaritmisch; lager dan {(10 ** overlay.logMin).toPrecision(2)} niet getoond)</div>
    </div>
  )
}
