import { useState } from 'react'
import { useT } from '../lib/i18n'
import { Page, Card, Field, Tabs, Badge, Empty, CategorySelect, TypeSelect, VillageSelect, DemoTag, useNav, useToast, useDraft } from '../components/ui'
import { respondBooking, setBookingStatus, saveListing, setListingStatus } from '../lib/store'
import { CATEGORIES, ROLE_CATEGORIES } from '../lib/config'
import { remainingCapacity } from '../lib/matching'
import { fmtDate, rupees, todayISO } from '../lib/util'
import { BookingRow } from './Service'

export default function Provider({ params }) {
  const { t, s, lang, typeName, crop, village } = useT()
  const nav = useNav()
  const meId = s.session.userId
  const me = s.users.find((u) => u.id === meId)
  const [tab, setTab] = useState(params?.tab || 'incoming')
  const [toast, show] = useToast()
  if (params?.edit !== undefined) return <ListingForm id={params.edit} />
  const mine = s.bookings.filter((b) => b.providerId === meId).sort((a, b) => (a.date < b.date ? -1 : 1))
  const incoming = mine.filter((b) => b.status === 'requested')
  const jobs = mine.filter((b) => ['accepted', 'in_progress'].includes(b.status))
  const done = mine.filter((b) => ['completed', 'rejected', 'cancelled'].includes(b.status))
  const listings = s.listings.filter((l) => l.providerId === meId && l.status !== 'removed')

  return (
    <Page title={t('provider_dashboard')}>
      {toast}
      {!me.verified && <p className="warn-text">⏳ {t('pending_verification_note')}</p>}
      <div className="stats">
        <div className="stat">
          <b>{incoming.length}</b>
          <span>{t('incoming')}</span>
        </div>
        <div className="stat">
          <b>{jobs.length}</b>
          <span>{t('upcoming_jobs')}</span>
        </div>
        <div className="stat">
          <b>{mine.filter((b) => b.status === 'completed').length}</b>
          <span>{t('completed_jobs')}</span>
        </div>
      </div>
      <Tabs
        tabs={[
          ['incoming', t('incoming')],
          ['jobs', t('upcoming_jobs')],
          ['listings', t('my_listings')],
          ['history', t('history')],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'incoming' && (
        <>
          {incoming.length === 0 && <Empty icon="📥" text={t('no_incoming')} />}
          {incoming.map((b) => {
            const l = s.listings.find((x) => x.id === b.listingId)
            const req = s.requests.find((r) => r.id === b.requestIds[0])
            const rem = remainingCapacity(s, l, b.date)
            return (
              <Card key={b.id} className={b.urgent ? 'urgent' : ''}>
                <div className="row between">
                  <div className="title">
                    {CATEGORIES[l.category].icon} {l.title}
                  </div>
                  {b.urgent ? <span className="chip danger">🆘 {t('urgent')}</span> : <Badge status={b.status} />}
                </div>
                <div className="sub">
                  {b.groupId ? `🤝 ${t('pooled_n', { n: b.farmerIds.length })}` : ''} {fmtDate(b.date, lang)} · {b.qty} {t('u_' + CATEGORIES[l.category].qtyUnit)} · {crop(req?.crop)} · {village(req?.village)}
                  {req?.issue && ` · ${t('issue_' + req.issue)}`}
                </div>
                {req?.pickupPoints && <div className="sub">📍 {t('pickup_points')}: {req.pickupPoints.map(village).join(', ')}</div>}
                <div className="sub">
                  {t('est_cost')}: <b>{rupees(b.estCost)}</b> · {t('remaining_cap', { n: rem, unit: t('u_' + CATEGORIES[l.category].qtyUnit) })}
                </div>
                <p className="hint">🔒 {t('contact_after_accept')}</p>
                <div className="row gap">
                  <button
                    className="btn grow"
                    onClick={() => {
                      const err = respondBooking(b.id, true)
                      show(err ? t(err) : t('accepted_msg'), err ? 'err' : 'ok')
                    }}
                  >
                    {t('accept')}
                  </button>
                  <button className="btn ghost" onClick={() => respondBooking(b.id, false)}>
                    {t('reject')}
                  </button>
                </div>
              </Card>
            )
          })}
        </>
      )}
      {tab === 'jobs' && (
        <>
          {jobs.length === 0 && <Empty icon="🗓️" text={t('no_jobs')} />}
          {jobs.map((b) => (
            <div key={b.id}>
              <BookingRow b={b} viewer="provider" />
              <div className="row gap job-actions">
                {b.status === 'accepted' && (
                  <button className="btn small" onClick={() => setBookingStatus(b.id, 'in_progress')}>
                    {t('start_job')}
                  </button>
                )}
                <button className="btn small" onClick={() => setBookingStatus(b.id, 'completed')}>
                  {t('mark_completed')}
                </button>
                <button className="btn ghost small" onClick={() => setBookingStatus(b.id, 'cancelled')}>
                  {t('cancel')}
                </button>
              </div>
            </div>
          ))}
        </>
      )}
      {tab === 'listings' && (
        <>
          <div className="row gap">
            <button className="btn grow" onClick={() => nav.go('provider', { edit: null })}>
              + {t('add_listing')}
            </button>
            <button className="btn ghost" onClick={() => nav.go('calendar', { own: true })}>
              📅 {t('my_availability')}
            </button>
          </div>
          {listings.length === 0 && <Empty icon="🚜" text={t('no_listings')} />}
          {listings.map((l) => (
            <Card key={l.id}>
              <div className="row between">
                <div className="title">
                  {CATEGORIES[l.category].icon} {l.title}
                </div>
                <Badge status={l.status} />
              </div>
              <div className="sub">
                {typeName(l.category, l.type)} · {village(l.village)} · {t('radius_km', { km: l.radius })}
              </div>
              <div className="row wrap gap">
                <span className="chip">
                  {rupees(l.rate)} {t('rate_' + CATEGORIES[l.category].rateUnit)}
                </span>
                <span className="chip">
                  {t('capacity')}: {l.capacity} {t('u_' + CATEGORIES[l.category].qtyUnit)}/{t('day')}
                </span>
                <span className="chip">
                  {l.availableDates.filter((d) => d >= todayISO()).length} {t('days_open')}
                </span>
                <DemoTag item={l} />
              </div>
              <div className="row gap">
                <button className="link-btn" onClick={() => nav.go('provider', { edit: l.id })}>
                  {t('edit')}
                </button>
                {l.status === 'active' && (
                  <button className="link-btn" onClick={() => setListingStatus(l.id, 'paused')}>
                    {t('pause')}
                  </button>
                )}
                {l.status === 'paused' && (
                  <button className="link-btn" onClick={() => setListingStatus(l.id, 'active')}>
                    {t('activate')}
                  </button>
                )}
                {!s.bookings.some((b) => b.listingId === l.id && ['requested', 'accepted', 'in_progress'].includes(b.status)) && (
                  <button className="link-btn" onClick={() => setListingStatus(l.id, 'removed')}>
                    {t('remove')}
                  </button>
                )}
              </div>
            </Card>
          ))}
        </>
      )}
      {tab === 'history' && (
        <>
          {done.length === 0 && <Empty icon="📜" text={t('no_history')} />}
          {done.map((b) => (
            <BookingRow key={b.id} b={b} viewer="provider" />
          ))}
        </>
      )}
    </Page>
  )
}

function ListingForm({ id }) {
  const { t, s } = useT()
  const nav = useNav()
  const me = s.users.find((u) => u.id === s.session.userId)
  const allowed = [...new Set(me.roles.flatMap((r) => ROLE_CATEGORIES[r] || []))]
  const existing = id ? s.listings.find((l) => l.id === id) : null
  const firstCat = allowed[0] || 'machinery'
  const [f, set, clear, setF] = useDraft(
    'listing_' + (id || 'new'),
    existing || { category: firstCat, type: s.masters.types[firstCat][0]?.id, title: '', capacity: '', rate: '', visitFee: '', loadPerTrip: '', radius: '15', village: me.village, description: '', availableDates: Array.from({ length: 21 }, (_, i) => todayISO(i)) },
  )
  const unit = CATEGORIES[f.category].qtyUnit
  if (!allowed.length) return <Page title={t('add_listing')}><Empty text={t('not_provider')} /></Page>
  return (
    <Page title={existing ? t('edit_listing') : t('add_listing')}>
      <Card>
        <div className="grid2">
          <Field label={t('service')}>
            <CategorySelect only={allowed} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value, type: s.masters.types[e.target.value][0]?.id })} />
          </Field>
          <Field label={t('type')}>
            <TypeSelect category={f.category} value={f.type} onChange={set('type')} />
          </Field>
        </div>
        <Field label={t('listing_title')}>
          <input value={f.title} onChange={set('title')} placeholder={t('listing_title_ph')} />
        </Field>
        <div className="grid2">
          <Field label={t('capacity_per_day', { unit: t('u_' + unit) })}>
            <input type="number" value={f.capacity} onChange={set('capacity')} />
          </Field>
          <Field label={t('rate') + ' (' + t('rate_' + CATEGORIES[f.category].rateUnit) + ')'}>
            <input type="number" value={f.rate} onChange={set('rate')} />
          </Field>
          {f.category === 'machinery' && (
            <Field label={t('visit_fee')}>
              <input type="number" value={f.visitFee} onChange={set('visitFee')} />
            </Field>
          )}
          {f.category === 'transport' && (
            <Field label={t('load_per_trip')}>
              <input type="number" value={f.loadPerTrip} onChange={set('loadPerTrip')} />
            </Field>
          )}
          <Field label={t('service_radius')}>
            <input type="number" value={f.radius} onChange={set('radius')} />
          </Field>
          <Field label={t('village')}>
            <VillageSelect value={f.village} onChange={set('village')} />
          </Field>
        </div>
        <Field label={t('description')}>
          <textarea rows={2} value={f.description} onChange={set('description')} />
        </Field>
        <p className="hint">{t('listing_avail_note')}</p>
        <button
          className="btn block"
          disabled={!f.title || !(Number(f.capacity) > 0) || !(Number(f.rate) > 0)}
          onClick={() => {
            saveListing({ ...f, capacity: Number(f.capacity), rate: Number(f.rate), visitFee: Number(f.visitFee || 0), loadPerTrip: Number(f.loadPerTrip || f.capacity), radius: Number(f.radius) })
            clear()
            nav.replace('provider', { tab: 'listings' })
          }}
        >
          {t('save')}
        </button>
      </Card>
    </Page>
  )
}
