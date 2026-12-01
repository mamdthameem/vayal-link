import { useEffect, useState } from 'react'
import { useT } from '../lib/i18n'
import { Page, Card, Field, CategorySelect, TypeSelect, VillageSelect, CropSelect, MatchCard, Badge, Empty, Disclaimer, useNav, useDraft, ReportButton } from '../components/ui'
import { matchServices, suggestPool, activeGroupFor } from '../lib/matching'
import { createRequest, cancelRequest, setBookingStatus } from '../lib/store'
import { CATEGORIES } from '../lib/config'
import { todayISO, fmtDate, rupees } from '../lib/util'

// "Find a service": search providers, then send a request
export function ServiceSearch({ params }) {
  const { t, s } = useT()
  const nav = useNav()
  const me = s.users.find((u) => u.id === s.session.userId)
  const [f, set, clear, setF] = useDraft('search', { category: 'machinery', type: 'harvester', crop: 'paddy', qty: '2', date: todayISO(3), village: me.village, maxDistance: 15, poolOk: true, notes: '' })
  useEffect(() => {
    if (params?.category) setF((x) => ({ ...x, category: params.category, type: params.type || '' }))
  }, [params?.category, params?.type, setF])
  const [sort, setSort] = useState('distance')
  const req = { ...f, qty: Number(f.qty) }
  const { matches, alternatives } = matchServices(s, req, sort)
  const unit = CATEGORIES[f.category].qtyUnit

  return (
    <Page title={t('qa_find')}>
      <Card>
        <div className="grid2">
          <Field label={t('service')}>
            <CategorySelect
              value={f.category}
              onChange={(e) => {
                set('category')(e)
                set('type')('')
              }}
            />
          </Field>
          <Field label={t('type')}>
            <TypeSelect category={f.category} value={f.type} onChange={set('type')} allowAny />
          </Field>
          <Field label={t('qty_in', { unit: t('u_' + unit) })}>
            <input type="number" min="0" inputMode="decimal" value={f.qty} onChange={set('qty')} />
          </Field>
          <Field label={t('date_needed')}>
            <input type="date" value={f.date} min={todayISO()} onChange={set('date')} />
          </Field>
          <Field label={t('village')}>
            <VillageSelect value={f.village} onChange={set('village')} />
          </Field>
          <Field label={t('max_distance')}>
            <input type="number" value={f.maxDistance} onChange={set('maxDistance')} />
          </Field>
          <Field label={t('crop')}>
            <CropSelect value={f.crop} onChange={set('crop')} />
          </Field>
        </div>
        {['machinery', 'transport'].includes(f.category) && (
          <label className="check">
            <input type="checkbox" checked={f.poolOk} onChange={set('poolOk')} /> {t('pool_ok')}
          </label>
        )}
      </Card>

      <div className="row between">
        <h3 className="section-title">{t('results', { n: matches.length })}</h3>
        <SortSelect value={sort} onChange={setSort} />
      </div>
      {matches.length === 0 && alternatives.length === 0 && <Empty icon="🔍" text={t('no_matches')} />}
      {[...matches, ...alternatives].map((m) => (
        <MatchCard key={m.listing.id} m={m} />
      ))}
      <button
        className="btn block sticky-cta"
        disabled={!f.qty || Number(f.qty) <= 0}
        onClick={() => {
          const id = createRequest({ ...req, module: f.poolOk ? 'pool' : 'direct', poolOk: ['machinery', 'transport'].includes(f.category) && f.poolOk })
          clear()
          nav.replace('request', { id })
        }}
      >
        {t('post_request')}
      </button>
      <Disclaimer />
    </Page>
  )
}

export function SortSelect({ value, onChange }) {
  const { t } = useT()
  return (
    <select className="sort" value={value} onChange={(e) => onChange(e.target.value)} aria-label={t('sort_by')}>
      <option value="distance">{t('sort_distance')}</option>
      <option value="price">{t('sort_price')}</option>
      <option value="availability">{t('sort_availability')}</option>
    </select>
  )
}

// Booking row with privacy-aware contact + status actions
export function BookingRow({ b, viewer = 'farmer' }) {
  const { t, s, lang, userName, village } = useT()
  const l = s.listings.find((x) => x.id === b.listingId)
  const contactOk = ['accepted', 'in_progress', 'completed'].includes(b.status)
  const other = viewer === 'farmer' ? [b.providerId] : b.farmerIds
  return (
    <Card className="booking">
      <div className="row between">
        <div>
          <div className="title">
            {CATEGORIES[l?.category]?.icon} {l?.title}
          </div>
          <div className="sub">
            {viewer === 'farmer' ? userName(b.providerId) : b.farmerIds.map(userName).join(', ')} · {fmtDate(b.date, lang)} · {b.qty} {t('u_' + CATEGORIES[l?.category]?.qtyUnit)}
          </div>
        </div>
        <Badge status={b.status} />
      </div>
      <div className="row wrap gap">
        {b.urgent && <span className="chip danger">{t('urgent')}</span>}
        {b.groupId && <span className="chip">🤝 {t('pooled')}</span>}
        <span className="chip">
          {t('est_cost')}: {rupees(b.estCost)}
        </span>
        {viewer === 'provider' && b.farmerIds.length === 1 && <span className="chip">📍 {village(s.users.find((u) => u.id === b.farmerIds[0])?.village)}</span>}
      </div>
      {contactOk ? (
        <div className="contact">
          {other.map((uid) => {
            const u = s.users.find((x) => x.id === uid)
            return (
              <a key={uid} className="btn ghost small" href={'tel:' + u?.phone}>
                📞 {userName(uid)} · {u?.phone}
              </a>
            )
          })}
        </div>
      ) : (
        <p className="hint">🔒 {t('contact_hidden')}</p>
      )}
      {viewer === 'farmer' && (
        <div className="row gap">
          {['requested', 'accepted'].includes(b.status) && !b.groupId && (
            <button className="btn ghost small" onClick={() => setBookingStatus(b.id, 'cancelled')}>
              {t('cancel')}
            </button>
          )}
          {['accepted', 'in_progress'].includes(b.status) && (
            <button className="btn small" onClick={() => setBookingStatus(b.id, 'completed')}>
              {t('mark_completed')}
            </button>
          )}
        </div>
      )}
    </Card>
  )
}

// One service request: its bookings, matching providers and pooling suggestion
export function RequestView({ params }) {
  const { t, s, lang, typeName, village, crop } = useT()
  const nav = useNav()
  const [sort, setSort] = useState('distance')
  const r = s.requests.find((x) => x.id === params.id)
  if (!r) return <Page title={t('request')}><Empty text={t('not_found')} /></Page>
  const mine = r.requesterId === s.session.userId
  const bookings = s.bookings.filter((b) => b.requestIds.includes(r.id))
  const active = bookings.find((b) => ['requested', 'accepted', 'in_progress', 'completed'].includes(b.status))
  const { matches, alternatives } = matchServices(s, r, sort)
  const pool = mine && r.status === 'open' && !active ? suggestPool(s, r) : null
  const group = activeGroupFor(s, r.id)
  const unit = CATEGORIES[r.category].qtyUnit

  return (
    <Page title={t('mod_' + (r.module === 'direct' || r.module === 'pool' ? 'search' : r.module))}>
      <Card>
        <div className="row between">
          <div className="title">
            {CATEGORIES[r.category].icon} {typeName(r.category, r.type)}
          </div>
          <Badge status={r.status} />
        </div>
        <div className="sub">
          {crop(r.crop)} · {r.qty} {t('u_' + unit)} · {fmtDate(r.date, lang)} · {village(r.village)}
        </div>
        {r.issue && <div className="chip danger">{t('issue_' + r.issue)}</div>}
        {r.notes && <p>{r.notes}</p>}
        {mine && ['open', 'booked'].includes(r.status) && (
          <button className="link-btn" onClick={() => cancelRequest(r.id)}>
            {t('cancel_request')}
          </button>
        )}
      </Card>

      {bookings.length > 0 && <h3 className="section-title">{t('your_bookings')}</h3>}
      {bookings.map((b) => (
        <BookingRow key={b.id} b={b} />
      ))}

      {group && (
        <Card className="highlight" onClick={() => nav.go('pool')}>
          🤝 {t('in_group', { status: t('st_' + group.status) })} →
        </Card>
      )}

      {pool && (
        <Card className="highlight pool-sugg">
          <b>🤝 {t('pool_found', { n: pool.members.length - 1, total: pool.total, unit: t('u_' + unit) })}</b>
          <p className="sub">{t('pool_found_d')}</p>
          <button className="btn small" onClick={() => nav.go('pool', { focus: r.id })}>
            {t('see_pool')}
          </button>
        </Card>
      )}

      {mine && r.status === 'open' && !active && !group && (
        <>
          <div className="row between">
            <h3 className="section-title">{t('matching_providers', { n: matches.length })}</h3>
            <SortSelect value={sort} onChange={setSort} />
          </div>
          {matches.length === 0 && alternatives.length === 0 && <Empty icon="🔍" text={t('no_matches')} />}
          {[...matches, ...alternatives].map((m) => (
            <div key={m.listing.id}>
              <MatchCard m={m} request={r} existing={bookings.find((b) => b.listingId === m.listing.id && b.status !== 'rejected')} />
              <ReportButton type="listing" id={m.listing.id} />
            </div>
          ))}
          <Disclaimer />
        </>
      )}
      {mine && r.status === 'open' && active?.status === 'requested' && <p className="hint">{t('waiting_provider')}</p>}
    </Page>
  )
}
