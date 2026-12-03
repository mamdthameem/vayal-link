import { useState } from 'react'
import { useT } from '../lib/i18n'
import { Page, Card, Tabs, Badge, Empty, Stat, CategorySelect, DemoTag, useNav } from '../components/ui'
import { setUser, adminListing, adminResidue, resolveReport, addMaster, removeMaster } from '../lib/store'
import { CATEGORIES } from '../lib/config'
import { fmtTime, fmtDate, rupees } from '../lib/util'
import { isExpired } from '../lib/store'

export default function Admin() {
  const { t, s } = useT()
  const [tab, setTab] = useState('summary')
  return (
    <Page title={t('qa_admin')}>
      <Tabs
        tabs={[
          ['summary', t('summary')],
          ['verify', t('verification')],
          ['requests', t('requests')],
          ['listings', t('listings')],
          ['reports', `${t('reports')} (${s.reports.filter((r) => r.status === 'open').length})`],
          ['masters', t('categories')],
          ['audit', t('audit_log')],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'summary' && <Summary />}
      {tab === 'verify' && <Verify />}
      {tab === 'requests' && <Requests />}
      {tab === 'listings' && <Listings />}
      {tab === 'reports' && <Reports />}
      {tab === 'masters' && <Masters />}
      {tab === 'audit' && <Audit />}
    </Page>
  )
}

function Summary() {
  const { t, s, village } = useT()
  const nav = useNav()
  const activeReq = s.requests.filter((r) => r.status === 'open').length
  const confirmed = s.bookings.filter((b) => ['accepted', 'in_progress', 'completed'].includes(b.status)).length
  const avail = s.listings.filter((l) => l.status === 'active').length
  const residues = s.residues.filter((r) => r.status === 'active' && !isExpired(r)).length
  const residueKg = s.residues.filter((r) => r.status === 'active').reduce((a, r) => a + Number(r.qty), 0)
  return (
    <>
      <div className="stats wrap">
        <Stat n={s.users.length} label={t('users')} />
        <Stat n={activeReq} label={t('active_requests')} />
        <Stat n={confirmed} label={t('confirmed_bookings')} />
        <Stat n={avail} label={t('available_resources')} />
        <Stat n={residues} label={t('residue_listings')} />
        <Stat n={s.groups.filter((g) => g.status === 'confirmed').length} label={t('pool_groups')} />
      </div>
      <Card>
        <b>{t('residue_total')}</b>: {residueKg.toLocaleString('en-IN')} kg
      </Card>
      <h3 className="section-title">{t('village_demand')}</h3>
      <div className="cal-wrap">
        <table className="share">
          <thead>
            <tr>
              <th>{t('village')}</th>
              <th>{t('users')}</th>
              <th>{t('requests')}</th>
              <th>{t('listings')}</th>
              <th>♻️ kg</th>
            </tr>
          </thead>
          <tbody>
            {s.villages.map((v) => (
              <tr key={v.id}>
                <td>{village(v.id)}</td>
                <td>{s.users.filter((u) => u.village === v.id).length}</td>
                <td>{s.requests.filter((r) => r.village === v.id && r.status === 'open').length}</td>
                <td>{s.listings.filter((l) => l.village === v.id && l.status === 'active').length}</td>
                <td>{s.residues.filter((r) => r.village === v.id && r.status === 'active').reduce((a, r) => a + Number(r.qty), 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="btn ghost block" onClick={() => nav.go('map')}>
        🗺️ {t('mod_map')}
      </button>
    </>
  )
}

function Requests() {
  const { t, s, lang, userName, village, typeName, crop } = useT()
  const nav = useNav()
  const reqs = [...s.requests].sort((a, b) => b.createdAt - a.createdAt)
  const plans = [...s.plans].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  return (
    <>
      {reqs.length + plans.length === 0 && <Empty text={t('nothing_yet')} />}
      {plans.map((p) => (
        <Card key={p.id} onClick={() => nav.go('harvest', { id: p.id })}>
          <div className="row between">
            <b>🌾 {t('mod_harvest')}: {crop(p.crop)} · {p.area} {t('u_acre')}</b>
          </div>
          <div className="sub">
            {userName(p.farmerId)} · {village(p.village)} · {fmtDate(p.harvestDate, lang)}
          </div>
        </Card>
      ))}
      {reqs.map((r) => (
        <Card key={r.id} onClick={() => nav.go('request', { id: r.id })}>
          <div className="row between">
            <b>
              {r.module === 'rescue' ? '🆘' : CATEGORIES[r.category]?.icon} {typeName(r.category, r.type)}
            </b>
            <Badge status={r.status} />
          </div>
          <div className="sub">
            {userName(r.requesterId)} · {village(r.village)} · {r.qty} {t('u_' + CATEGORIES[r.category]?.qtyUnit)} · {fmtDate(r.date, lang)}
          </div>
        </Card>
      ))}
    </>
  )
}

function Verify() {
  const { t, s, userName, village } = useT()
  const users = s.users.filter((u) => !u.roles.includes('admin'))
  const pending = users.filter((u) => !u.verified || u.status !== 'active')
  const pendingListings = s.listings.filter((l) => l.status === 'pending')
  return (
    <>
      <h3 className="section-title">{t('pending_accounts')}</h3>
      {pending.length === 0 && <Empty icon="✅" text={t('all_verified')} />}
      {pending.map((u) => (
        <Card key={u.id}>
          <div className="row between">
            <b>{userName(u.id)}</b>
            <span className={'chip ' + (u.status === 'active' ? 'warn' : 'danger')}>{u.status === 'active' ? t('unverified') : t('st_' + u.status)}</span>
          </div>
          <div className="sub">
            {u.roles.map((r) => t('role_' + r)).join(', ')} · {village(u.village)} · {u.phone}
          </div>
          <div className="row gap">
            <button className="btn small" onClick={() => setUser(u.id, { verified: true, status: 'active' })}>
              {t('approve')}
            </button>
            {u.status === 'active' && (
              <button className="btn ghost small" onClick={() => setUser(u.id, { status: 'suspended' })}>
                {t('suspend')}
              </button>
            )}
          </div>
        </Card>
      ))}
      <h3 className="section-title">{t('pending_listings')}</h3>
      {pendingListings.length === 0 && <Empty icon="✅" text={t('nothing_pending')} />}
      {pendingListings.map((l) => (
        <ListingRow key={l.id} l={l} />
      ))}
      <h3 className="section-title">{t('all_users')}</h3>
      {users.map((u) => (
        <div key={u.id} className="row between alt">
          <span>
            {userName(u.id)} <small className="sub">· {u.roles.map((r) => t('role_' + r)).join(', ')}</small>
          </span>
          <span className="row gap">
            {u.verified ? <span className="chip ok">{t('verified')}</span> : <span className="chip warn">{t('unverified')}</span>}
            {u.status === 'active' ? (
              <button className="link-btn" onClick={() => setUser(u.id, { status: 'suspended' })}>
                {t('suspend')}
              </button>
            ) : (
              <button className="link-btn" onClick={() => setUser(u.id, { status: 'active' })}>
                {t('reactivate')}
              </button>
            )}
          </span>
        </div>
      ))}
    </>
  )
}

function ListingRow({ l }) {
  const { t, userName, village } = useT()
  return (
    <Card>
      <div className="row between">
        <b>
          {CATEGORIES[l.category].icon} {l.title}
        </b>
        <Badge status={l.status} />
      </div>
      <div className="sub">
        {userName(l.providerId)} · {village(l.village)} · {rupees(l.rate)} {t('rate_' + CATEGORIES[l.category].rateUnit)}
      </div>
      <div className="row gap wrap">
        <DemoTag item={l} />
        {l.status !== 'active' && (
          <button className="btn small" onClick={() => adminListing(l.id, { status: 'active', verified: true })}>
            {t('approve')}
          </button>
        )}
        {l.status !== 'flagged' && (
          <button className="btn ghost small" onClick={() => adminListing(l.id, { status: 'flagged' })}>
            ⚑ {t('flag')}
          </button>
        )}
        {l.status !== 'removed' && (
          <button className="btn ghost small" onClick={() => adminListing(l.id, { status: 'removed' })}>
            {t('remove')}
          </button>
        )}
      </div>
    </Card>
  )
}

function Listings() {
  const { t, s, material, userName } = useT()
  const [kind, setKind] = useState('resources')
  return (
    <>
      <Tabs tabs={[['resources', t('resources')], ['residues', t('mod_loop')]]} value={kind} onChange={setKind} />
      {kind === 'resources' && s.listings.map((l) => <ListingRow key={l.id} l={l} />)}
      {kind === 'residues' &&
        s.residues.map((r) => (
          <Card key={r.id}>
            <div className="row between">
              <b>♻️ {material(r.material)}</b>
              <Badge status={isExpired(r) ? 'expired' : r.status} />
            </div>
            <div className="sub">
              {userName(r.sellerId)} · {r.qty} kg · {rupees(r.price)}/kg
            </div>
            <div className="row gap">
              {r.status !== 'removed' && (
                <button className="btn ghost small" onClick={() => adminResidue(r.id, { status: 'removed' })}>
                  {t('remove')}
                </button>
              )}
              {r.status === 'removed' && (
                <button className="btn small" onClick={() => adminResidue(r.id, { status: 'active' })}>
                  {t('restore')}
                </button>
              )}
            </div>
          </Card>
        ))}
    </>
  )
}

function Reports() {
  const { t, s, userName, lang } = useT()
  if (!s.reports.length) return <Empty icon="⚑" text={t('no_reports')} />
  return s.reports
    .slice()
    .reverse()
    .map((r) => {
      const target = r.targetType === 'listing' ? s.listings.find((l) => l.id === r.targetId) : s.residues.find((x) => x.id === r.targetId)
      return (
        <Card key={r.id}>
          <div className="row between">
            <b>⚑ {target?.title || target?.material || r.targetId}</b>
            <Badge status={r.status} />
          </div>
          <div className="sub">
            {t('reported_by')} {userName(r.reporterId)} · {fmtTime(r.createdAt, lang)}
          </div>
          <p>“{r.reason}”</p>
          {r.status === 'open' && (
            <div className="row gap wrap">
              <button
                className="btn small"
                onClick={() => {
                  if (r.targetType === 'listing') adminListing(r.targetId, { status: 'removed' })
                  else adminResidue(r.targetId, { status: 'removed' })
                  resolveReport(r.id, 'resolved')
                }}
              >
                {t('remove_listing')}
              </button>
              <button className="btn ghost small" onClick={() => resolveReport(r.id, 'dismissed')}>
                {t('dismiss')}
              </button>
            </div>
          )}
        </Card>
      )
    })
}

function Masters() {
  const { t, s, lbl } = useT()
  const [kind, setKind] = useState('crops')
  const [cat, setCat] = useState('machinery')
  const [en, setEn] = useState('')
  const [ta, setTa] = useState('')
  const [lat, setLat] = useState('')
  const [lng, setLng] = useState('')
  const [loc, setLoc] = useState({ state: s.villages[0]?.state || '', district: s.villages[0]?.district || '', block: s.villages[0]?.block || '' })
  const [msg, setMsg] = useState('')
  const alertMsg = (m) => {
    setMsg(m)
    setTimeout(() => setMsg(''), 4000)
  }
  const items = kind === 'village' ? s.villages.map((v) => ({ ...v, en: v.name })) : kind === 'type' ? s.masters.types[cat] : s.masters[kind]
  return (
    <>
      <select className="sort" value={kind} onChange={(e) => setKind(e.target.value)}>
        <option value="crops">{t('crops')}</option>
        <option value="type">{t('resource_types')}</option>
        <option value="materials">{t('residue_categories')}</option>
        <option value="village">{t('villages')}</option>
      </select>
      {kind === 'type' && <CategorySelect value={cat} onChange={(e) => setCat(e.target.value)} />}
      {msg && <p className="error">{msg}</p>}
      <Card>
        {items.map((x) => (
          <div key={x.id} className="row between alt">
            <span>
              {lbl(x)} <small className="sub">{x.ta && x.en ? `· ${x.en}` : ''}{kind === 'village' ? ` · ${x.block}, ${x.district}, ${x.state}` : ''}</small>
            </span>
            <button
              className="link-btn"
              onClick={() => {
                if (removeMaster(kind, x.id, cat) === 'in_use') alertMsg(t('village_in_use'))
              }}
            >
              {t('remove')}
            </button>
          </div>
        ))}
      </Card>
      <Card>
        <b>{t('add_new')}</b>
        <input placeholder="English" value={en} onChange={(e) => setEn(e.target.value)} />
        <input placeholder="தமிழ்" value={ta} onChange={(e) => setTa(e.target.value)} />
        {kind === 'village' && (
          <div className="grid3">
            <input placeholder={t('lvl_state')} value={loc.state} onChange={(e) => setLoc({ ...loc, state: e.target.value })} />
            <input placeholder={t('lvl_district')} value={loc.district} onChange={(e) => setLoc({ ...loc, district: e.target.value })} />
            <input placeholder={t('lvl_block')} value={loc.block} onChange={(e) => setLoc({ ...loc, block: e.target.value })} />
          </div>
        )}
        {kind === 'village' && (
          <div className="grid2">
            <input placeholder="Latitude" value={lat} onChange={(e) => setLat(e.target.value)} />
            <input placeholder="Longitude" value={lng} onChange={(e) => setLng(e.target.value)} />
          </div>
        )}
        <button
          className="btn small"
          disabled={!en || (kind === 'village' && (!lat || !lng))}
          onClick={() => {
            if (kind === 'village') addMaster('village', { name: en, ta: ta || en, lat: Number(lat), lng: Number(lng), ...loc })
            else addMaster(kind, { en, ta: ta || en }, cat)
            setEn('')
            setTa('')
            setLat('')
            setLng('')
          }}
        >
          + {t('add')}
        </button>
      </Card>
    </>
  )
}

function Audit() {
  const { t, s, userName, lang } = useT()
  if (!s.audit.length) return <Empty icon="📜" text={t('no_audit')} />
  return (
    <Card>
      {s.audit.slice(0, 100).map((a, i) => (
        <div key={i} className="audit">
          <small>{fmtTime(a.ts, lang)}</small> <b>{userName(a.userId)}</b> {a.action} {a.entity} <code>{a.id}</code>
        </div>
      ))}
    </Card>
  )
}
