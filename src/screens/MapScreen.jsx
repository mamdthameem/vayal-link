import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useT } from '../lib/i18n'
import { Page, Card, Tabs, Badge, useNav } from '../components/ui'
import { CATEGORIES } from '../lib/config'
import { fmtDate } from '../lib/util'
import { isExpired } from '../lib/store'

export const LAYERS = {
  machinery_supply: { color: '#1f6f3a', icon: '🚜' },
  machinery_demand: { color: '#8fd19e', icon: '🚜' },
  labour_supply: { color: '#7b3f00', icon: '👷' },
  labour_demand: { color: '#d9a066', icon: '👷' },
  transport: { color: '#1e5aa8', icon: '🚚' },
  drying_storage: { color: '#c9a400', icon: '☀️' },
  processing: { color: '#6a3d9a', icon: '🏭' },
  residue_supply: { color: '#2a9d8f', icon: '♻️' },
  residue_demand: { color: '#e76f51', icon: '🏷️' },
}

// Deterministic small offset so markers in the same village don't overlap and
// exact farm locations are never shown (approximate, village-level only).
function jitter(id) {
  let h = 0
  for (const c of id) h = (h * 33 + c.charCodeAt(0)) | 0
  return [((h % 100) / 100) * 0.006 - 0.003, (((h >> 8) % 100) / 100) * 0.006 - 0.003]
}

export function buildPoints(s) {
  const pts = []
  const add = (layer, item, village, data) => {
    const v = s.villages.find((x) => x.id === village)
    if (!v) return
    const [a, b] = jitter(item.id)
    pts.push({ id: item.id, layer, lat: v.lat + a, lng: v.lng + b, village, ...data })
  }
  s.listings
    .filter((l) => l.status === 'active')
    .forEach((l) => {
      const layer = l.category === 'machinery' ? 'machinery_supply' : l.category === 'labour' ? 'labour_supply' : l.category === 'transport' ? 'transport' : l.category === 'processing' ? 'processing' : 'drying_storage'
      add(layer, l, l.village, { kind: 'listing', category: l.category, title: l.title, owner: l.providerId, status: 'active', date: l.availableDates[0] })
    })
  s.requests
    .filter((r) => r.status === 'open' && ['machinery', 'labour'].includes(r.category))
    .forEach((r) => add(r.category + '_demand', r, r.village, { kind: 'request', category: r.category, type: r.type, qty: r.qty, owner: r.requesterId, status: r.status, date: r.date }))
  s.residues
    .filter((r) => r.status === 'active' && !isExpired(r))
    .forEach((r) => add('residue_supply', r, r.village, { kind: 'residue', material: r.material, qty: r.qty, owner: r.sellerId, status: 'active', date: r.availableFrom }))
  s.buyerReqs
    .filter((b) => b.status === 'open')
    .forEach((b) => add('residue_demand', b, b.village, { kind: 'buyer', material: b.material, qty: b.qty, owner: b.buyerId, status: b.status, date: b.requiredBy }))
  return pts
}

export default function MapScreen() {
  const { t, s, lang, village, userName, material, typeName } = useT()
  const nav = useNav()
  const [view, setView] = useState('map')
  const [on, setOn] = useState(() => Object.keys(LAYERS))
  const [vil, setVil] = useState('all')
  const [sel, setSel] = useState(null)
  const mapEl = useRef(null)
  const mapRef = useRef(null)
  const layerRef = useRef(null)
  const isAdmin = s.users.find((u) => u.id === s.session.userId)?.roles.includes('admin')

  const pts = buildPoints(s).filter((p) => on.includes(p.layer) && (vil === 'all' || p.village === vil))

  useEffect(() => {
    if (view !== 'map' || !mapEl.current) return
    const c = s.villages.reduce((a, v) => [a[0] + v.lat / s.villages.length, a[1] + v.lng / s.villages.length], [0, 0])
    const map = L.map(mapEl.current, { zoomControl: true, attributionControl: true }).setView(c, 12)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map)
    layerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [view, s.villages])

  useEffect(() => {
    const g = layerRef.current
    if (!g || view !== 'map') return
    g.clearLayers()
    s.villages.forEach((v) => {
      L.marker([v.lat, v.lng], {
        icon: L.divIcon({ className: 'vlabel', html: `<span>${lang === 'ta' ? v.ta : v.name}</span>`, iconSize: [100, 18], iconAnchor: [50, -8] }),
        interactive: false,
      }).addTo(g)
    })
    pts.forEach((p) => {
      L.circleMarker([p.lat, p.lng], { radius: 9, color: '#fff', weight: 2, fillColor: LAYERS[p.layer].color, fillOpacity: 0.95 })
        .on('click', () => setSel(p))
        .addTo(g)
    })
  })

  const toggle = (k) => setOn((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]))
  const label = (p) => (p.kind === 'listing' ? p.title : p.kind === 'request' ? typeName(p.category, p.type) : material(p.material))

  const action = (p) => {
    if (p.kind === 'listing') return () => nav.go('search', { category: p.category })
    if (p.kind === 'residue') return () => nav.go('loop', { tab: 'find' })
    if (p.kind === 'buyer') return () => nav.go('loop', { tab: 'buyers' })
    return null
  }

  return (
    <Page title={t('mod_map')}>
      <Tabs tabs={[['map', '🗺️ ' + t('map_view')], ['list', '☰ ' + t('list_view')]]} value={view} onChange={setView} />
      <div className="layer-chips">
        {Object.keys(LAYERS).map((k) => (
          <button key={k} className={'lchip' + (on.includes(k) ? ' on' : '')} onClick={() => toggle(k)} style={{ '--c': LAYERS[k].color }}>
            <i /> {t('layer_' + k)}
          </button>
        ))}
      </div>
      <select value={vil} onChange={(e) => setVil(e.target.value)} className="sort">
        <option value="all">{t('all_villages')}</option>
        {s.villages.map((v) => (
          <option key={v.id} value={v.id}>
            {lang === 'ta' ? v.ta : v.name}
          </option>
        ))}
      </select>

      {view === 'map' && <div ref={mapEl} className="map" />}
      {view === 'map' && <p className="hint">{t('map_offline_note')}</p>}

      {sel && view === 'map' && <PointCard p={sel} label={label(sel)} action={action(sel)} onClose={() => setSel(null)} />}

      {view === 'list' &&
        pts.map((p) => <PointCard key={p.id} p={p} label={label(p)} action={action(p)} />)}

      {isAdmin && (
        <>
          <h3 className="section-title">{t('village_summary')}</h3>
          <div className="cal-wrap">
            <table className="share">
              <thead>
                <tr>
                  <th>{t('village')}</th>
                  {Object.keys(LAYERS).map((k) => (
                    <th key={k} title={t('layer_' + k)}>
                      {LAYERS[k].icon}
                      <small>{k.includes('demand') ? t('demand') : ''}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.villages.map((v) => {
                  const all = buildPoints(s).filter((p) => p.village === v.id)
                  return (
                    <tr key={v.id}>
                      <td>{village(v.id)}</td>
                      {Object.keys(LAYERS).map((k) => (
                        <td key={k}>{all.filter((p) => p.layer === k).length || '·'}</td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="disclaimer">ⓘ {t('privacy_map')}</p>
    </Page>
  )

  function PointCard({ p, label, action, onClose }) {
    return (
      <Card className="point">
        <div className="row between">
          <b>
            <span className="ldot" style={{ background: LAYERS[p.layer].color }} /> {label}
          </b>
          {onClose ? (
            <button className="icon-btn" onClick={onClose}>
              ✕
            </button>
          ) : (
            <Badge status={p.status} />
          )}
        </div>
        <div className="sub">
          {t('layer_' + p.layer)} · {village(p.village)} · {fmtDate(p.date, lang)}
          {p.qty ? ` · ${p.qty} ${p.kind === 'request' ? t('u_' + CATEGORIES[p.category].qtyUnit) : 'kg'}` : ''}
        </div>
        <div className="sub">
          {p.kind === 'request' ? t('farmer_private') : userName(p.owner)}
        </div>
        {action && p.owner !== s.session.userId && (
          <button className="btn small" onClick={action}>
            {t('view_request')}
          </button>
        )}
      </Card>
    )
  }
}
