import { useState } from 'react'
import { useT } from '../lib/i18n'
import { Page, Card, Badge, Empty, Tabs, useNav } from '../components/ui'
import { CATEGORIES } from '../lib/config'
import { fmtDate, fmtTime } from '../lib/util'
import { BookingRow } from './Service'
import { planStatus } from './Harvest'
import { LangSwitch } from './Welcome'
import { markAllRead, logout, resetDemo, setLang } from '../lib/store'
import { availableKg } from '../lib/matching'

export function Activity() {
  const { t, s, lang, typeName, village, crop, material } = useT()
  const nav = useNav()
  const meId = s.session.userId
  const [tab, setTab] = useState('requests')
  const reqs = s.requests.filter((r) => r.requesterId === meId && r.module !== 'harvest' && r.module !== 'loop').sort((a, b) => b.createdAt - a.createdAt)
  const plans = s.plans.filter((p) => p.farmerId === meId)
  const bookings = s.bookings.filter((b) => b.farmerIds.includes(meId)).sort((a, b) => (a.date < b.date ? -1 : 1))
  const groups = s.groups.filter((g) => g.members.some((m) => m.userId === meId))
  const residues = s.residues.filter((r) => r.sellerId === meId && r.status !== 'removed')
  const breqs = s.buyerReqs.filter((b) => b.buyerId === meId)
  const offers = s.offers.filter((o) => o.buyerId === meId || o.items.some((i) => i.sellerId === meId))

  return (
    <Page title={t('my_activity')} back={false}>
      <Tabs
        tabs={[
          ['requests', `${t('requests')} (${reqs.length + plans.length})`],
          ['bookings', `${t('bookings')} (${bookings.length})`],
          ['loop', `${t('mod_loop')} (${residues.length + breqs.length + offers.length})`],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'requests' && (
        <>
          {reqs.length + plans.length === 0 && <Empty text={t('nothing_yet')} action={<button className="btn" onClick={() => nav.go('search')}>{t('qa_find')}</button>} />}
          {plans.map((p) => (
            <Card key={p.id} onClick={() => nav.go('harvest', { id: p.id })}>
              <div className="row between">
                <b>🌾 {t('mod_harvest')}: {crop(p.crop)} · {p.area} {t('u_acre')}</b>
                <Badge status={planStatus(s, p)} />
              </div>
              <div className="sub">{fmtDate(p.harvestDate, lang)} · {village(p.village)}</div>
            </Card>
          ))}
          {reqs.map((r) => (
            <Card key={r.id} onClick={() => nav.go('request', { id: r.id })}>
              <div className="row between">
                <b>
                  {r.module === 'rescue' ? '🆘' : CATEGORIES[r.category].icon} {typeName(r.category, r.type)}
                </b>
                <Badge status={r.status} />
              </div>
              <div className="sub">
                {r.qty} {t('u_' + CATEGORIES[r.category].qtyUnit)} · {fmtDate(r.date, lang)} · {village(r.village)}
              </div>
            </Card>
          ))}
          {groups.length > 0 && (
            <Card className="highlight" onClick={() => nav.go('pool')}>
              🤝 {t('my_groups')}: {groups.length} →
            </Card>
          )}
        </>
      )}
      {tab === 'bookings' && (bookings.length ? bookings.map((b) => <BookingRow key={b.id} b={b} />) : <Empty text={t('nothing_yet')} />)}
      {tab === 'loop' && (
        <>
          {residues.length + breqs.length + offers.length === 0 && <Empty text={t('nothing_yet')} />}
          {residues.map((r) => (
            <Card key={r.id} onClick={() => nav.go('loop', { tab: 'sell' })}>
              <div className="row between">
                <b>♻️ {material(r.material)}</b>
                <Badge status={r.status} />
              </div>
              <div className="sub">
                {availableKg(r)} kg {t('available')} · {village(r.village)}
              </div>
            </Card>
          ))}
          {breqs.map((b) => (
            <Card key={b.id} onClick={() => nav.go('loop', { reqId: b.id })}>
              <div className="row between">
                <b>🏷️ {material(b.material)}</b>
                <Badge status={b.status} />
              </div>
              <div className="sub">
                {b.qty} kg · {t('required_by')} {fmtDate(b.requiredBy, lang)}
              </div>
            </Card>
          ))}
          {offers.map((o) => (
            <Card key={o.id} onClick={() => nav.go('loop', { tab: 'collect' })}>
              <div className="row between">
                <b>🚚 {material(o.material)}</b>
                <Badge status={o.status} />
              </div>
              <div className="sub">{o.items.length} {t('sellers')}</div>
            </Card>
          ))}
        </>
      )}
    </Page>
  )
}

export function Alerts() {
  const { t, s, lang, material } = useT()
  const nav = useNav()
  const list = s.notifications.filter((n) => n.userId === s.session.userId)
  return (
    <Page title={t('notifications')} back={false} right={list.some((n) => !n.read) && <button className="link-btn" onClick={markAllRead}>{t('mark_read')}</button>}>
      {list.length === 0 && <Empty icon="🔔" text={t('no_notifications')} />}
      {list.map((n) => {
        const p = { ...n.params }
        if (p.date) p.date = fmtDate(p.date, lang)
        if (p.material) p.material = material(p.material)
        if (p.status) p.status = t('st_' + p.status)
        return (
          <Card key={n.id} className={n.read ? '' : 'unread'} onClick={() => n.link && nav.go(n.link.screen, n.link.params)}>
            <div>{t(n.key, p)}</div>
            <small className="sub">{fmtTime(n.ts, lang)}</small>
          </Card>
        )
      })}
    </Page>
  )
}

export function Profile() {
  const { t, s, lang, userName, village } = useT()
  const nav = useNav()
  const me = s.users.find((u) => u.id === s.session.userId)
  const [confirmReset, setConfirmReset] = useState(false)
  return (
    <Page title={t('profile')} back={false}>
      <Card>
        <h2>{userName(me.id)}</h2>
        <div className="sub">
          {me.phone} · {village(me.village)}
        </div>
        <div className="row wrap gap">
          {me.roles.map((r) => (
            <span key={r} className="chip">
              {t('role_' + r)}
            </span>
          ))}
          <span className={'chip ' + (me.verified ? 'ok' : 'warn')}>{me.verified ? t('verified') : t('unverified')}</span>
        </div>
        <button className="btn ghost small" onClick={() => nav.go('editProfile')}>
          {t('edit_profile')}
        </button>
      </Card>
      <Card>
        <div className="row between">
          <b>{t('server_status')}</b>
          <span className={'chip ' + (s.sync.status === 'online' ? 'ok' : s.sync.status === 'offline' ? 'warn' : '')}>{t('sync_' + s.sync.status)}</span>
        </div>
      </Card>
      <Card>
        <div className="stack">
          <b>{t('language')}</b>
          <LangSwitch />
        </div>
      </Card>
      <div className="stack">
        <button className="btn ghost block" onClick={() => nav.go('assistant')}>🤖 {t('assistant')}</button>
        {me.roles.some((r) => ['machinery', 'labour', 'transport', 'processing'].includes(r)) && (
          <button className="btn ghost block" onClick={() => nav.go('provider')}>{t('provider_dashboard')}</button>
        )}
        {me.roles.includes('admin') && (
          <button className="btn ghost block" onClick={() => nav.go('admin')}>{t('qa_admin')}</button>
        )}
        <button className="btn ghost block" onClick={() => { logout(); nav.reset('home') }}>
          {t('switch_account')}
        </button>
        {!confirmReset ? (
          <button className="btn ghost block" onClick={() => setConfirmReset(true)}>{t('reset_demo')}</button>
        ) : (
          <Card className="urgent">
            <p>{t('reset_confirm')}</p>
            <div className="row gap">
              <button className="btn danger" onClick={() => { resetDemo(); nav.reset('home') }}>{t('reset_demo')}</button>
              <button className="btn ghost" onClick={() => setConfirmReset(false)}>{t('cancel')}</button>
            </div>
          </Card>
        )}
      </div>
      <Card>
        <b>{t('about')}</b>
        <p className="sub">{t('about_text')}</p>
        <p className="sub">{t('privacy_text')}</p>
        <p className="sub">{t('disclaimer')}</p>
      </Card>
    </Page>
  )
}
