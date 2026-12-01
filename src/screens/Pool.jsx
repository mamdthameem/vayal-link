import { useT } from '../lib/i18n'
import { Page, Card, Badge, Empty, Disclaimer, useNav } from '../components/ui'
import { suggestPool, matchServices, villageOf } from '../lib/matching'
import { proposeGroup, respondGroup, login, sendBooking } from '../lib/store'
import { CATEGORIES, estimateCost } from '../lib/config'
import { fmtDate, rupees, km } from '../lib/util'

function shareOf(l, qty, total, n) {
  if (l.category === 'transport') return { alone: estimateCost(l, qty), pooled: (estimateCost(l, total) * qty) / total }
  return { alone: qty * l.rate + Number(l.visitFee || 0), pooled: qty * l.rate + Number(l.visitFee || 0) / n }
}

function ShareTable({ rows, unit }) {
  const { t, village, userName } = useT()
  return (
    <table className="share">
      <thead>
        <tr>
          <th>{t('farmer')}</th>
          <th>{t('qty')}</th>
          <th>{t('alone')}</th>
          <th>{t('pooled')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key}>
            <td>
              {userName(r.userId)}
              <small>
                {village(r.village)}
                {r.distance != null && ` · ${r.distance} km`}
              </small>
            </td>
            <td>
              {r.qty} {t('u_' + unit)}
            </td>
            <td className="strike">{rupees(r.alone)}</td>
            <td>
              <b>{rupees(r.pooled)}</b>
              {r.status && <Badge status={r.status} />}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function Pool({ params }) {
  const { t, s, lang, typeName, userName, village } = useT()
  const nav = useNav()
  const meId = s.session.userId
  const myOpen = s.requests.filter((r) => r.requesterId === meId && r.status === 'open' && ['machinery', 'transport'].includes(r.category))
  const suggestions = myOpen.map((r) => ({ r, p: suggestPool(s, r) })).filter((x) => x.p)
  if (params?.focus) suggestions.sort((a) => (a.r.id === params.focus ? -1 : 1))
  const groups = s.groups.filter((g) => g.members.some((m) => m.userId === meId)).sort((a, b) => b.createdAt - a.createdAt)

  return (
    <Page title={t('mod_pool')}>
      <p className="intro">{t('mod_pool_intro')}</p>

      {groups.length > 0 && <h3 className="section-title">{t('my_groups')}</h3>}
      {groups.map((g) => {
        const l = s.listings.find((x) => x.id === g.listingId)
        const active = g.members.filter((m) => m.status !== 'declined')
        const total = active.reduce((a, m) => a + m.qty, 0)
        const myM = g.members.find((m) => m.userId === meId)
        const unit = CATEGORIES[g.category].qtyUnit
        const rows = g.members.map((m) => {
          const r = s.requests.find((x) => x.id === m.requestId)
          return { key: m.userId, userId: m.userId, village: r?.village, qty: m.qty, status: m.status, ...shareOf(l, m.qty, total, active.length) }
        })
        const alternatives = g.status === 'provider_declined' ? matchServices(s, { category: g.category, type: g.type, village: s.requests.find((x) => x.id === myM.requestId)?.village, date: g.date, qty: total, maxDistance: 15 }).matches.filter((m) => m.listing.id !== g.listingId).slice(0, 3) : []
        return (
          <Card key={g.id} className="group">
            <div className="row between">
              <div className="title">
                🤝 {typeName(g.category, g.type)} · {total} {t('u_' + unit)}
              </div>
              <Badge status={g.status} />
            </div>
            <div className="sub">
              {fmtDate(g.date, lang)} · {l?.title} · {userName(l?.providerId)}
            </div>
            <ShareTable rows={rows} unit={unit} />
            {g.status === 'forming' && myM.status === 'invited' && (
              <div className="row gap">
                <button className="btn grow" onClick={() => respondGroup(g.id, true)}>
                  {t('join_group')}
                </button>
                <button className="btn ghost" onClick={() => respondGroup(g.id, false)}>
                  {t('decline')}
                </button>
              </div>
            )}
            {g.status === 'forming' && myM.status !== 'invited' && <p className="hint">{t('waiting_members')}</p>}
            {g.status === 'requested' && <p className="hint">{t('waiting_provider')}</p>}
            {g.status === 'confirmed' && <p className="ok-text">✓ {t('group_confirmed')}</p>}
            {g.status === 'provider_declined' && (
              <>
                <p className="warn-text">{t('provider_declined')}</p>
                {alternatives.map((m) => (
                  <div key={m.listing.id} className="row between alt">
                    <span>
                      {m.listing.title} · {m.distance} km · {rupees(m.listing.rate)}
                    </span>
                    <button
                      className="btn small"
                      onClick={() => {
                        const acc = g.members.filter((x) => x.status === 'accepted')
                        sendBooking({ requestIds: acc.map((x) => x.requestId), listingId: m.listing.id, date: g.date, qty: total, groupId: g.id })
                      }}
                    >
                      {t('send_request')}
                    </button>
                  </div>
                ))}
              </>
            )}
            {g.status === 'forming' && (
              <div className="demo-act">
                <span className="hint">{t('demo_act_as')}</span>
                {g.members
                  .filter((m) => m.status === 'invited' && m.userId !== meId)
                  .map((m) => (
                    <button key={m.userId} className="link-btn" onClick={() => { login(m.userId); nav.reset('pool') }}>
                      {userName(m.userId)}
                    </button>
                  ))}
              </div>
            )}
            {g.status === 'requested' && (
              <div className="demo-act">
                <span className="hint">{t('demo_act_as')}</span>
                <button className="link-btn" onClick={() => { login(g.providerId); nav.reset('provider') }}>
                  {userName(g.providerId)}
                </button>
              </div>
            )}
          </Card>
        )
      })}

      <h3 className="section-title">{t('pool_suggestions')}</h3>
      {suggestions.length === 0 && (
        <Empty
          icon="🤝"
          text={t('no_pool_suggestions')}
          action={
            <button className="btn" onClick={() => nav.go('search')}>
              {t('post_pool_request')}
            </button>
          }
        />
      )}
      {suggestions.map(({ r, p }) => {
        const unit = CATEGORIES[r.category].qtyUnit
        const l = p.best.listing
        const origin = villageOf(s, r.village)
        const rows = p.members.map((m) => ({
          key: m.id, userId: m.requesterId, village: m.village, qty: Number(m.qty),
          distance: m.id === r.id ? null : km(origin, villageOf(s, m.village)),
          ...shareOf(l, Number(m.qty), p.total, p.members.length),
        }))
        const mySave = rows[0].alone - rows[0].pooled
        return (
          <Card key={r.id} className="pool-sugg">
            <div className="title">
              {CATEGORIES[r.category].icon} {typeName(r.category, r.type)} · {fmtDate(p.date, lang)}
            </div>
            <p>{t('pool_explain', { n: p.members.length, total: p.total, unit: t('u_' + unit) })}</p>
            <div className="reasons">
              <span className="chip ok">✓ {t('why_same_resource')}</span>
              <span className="chip ok">✓ {t('why_dates_close')}</span>
              <span className="chip ok">✓ {t('why_within_km', { km: Math.max(...rows.map((x) => x.distance || 0)) })}</span>
              <span className="chip ok">✓ {t('why_capacity', { n: p.best.remaining })}</span>
            </div>
            <div className="sub">
              {t('provider')}: {l.title} · {userName(l.providerId)} · {village(l.village)} · {rupees(l.rate)} {t('rate_' + CATEGORIES[l.category].rateUnit)}
              {l.visitFee ? ` + ${t('visit_fee')} ${rupees(l.visitFee)}` : ''}
            </div>
            <ShareTable rows={rows} unit={unit} />
            {mySave > 0 && <p className="ok-text">{t('you_save', { amt: rupees(mySave) })}</p>}
            <button
              className="btn block"
              onClick={() => proposeGroup({ requestIds: p.members.map((m) => m.id), listingId: l.id, date: p.date, category: r.category, type: r.type, crop: r.crop })}
            >
              {t('propose_group')}
            </button>
          </Card>
        )
      })}
      <Disclaimer k="disclaimer_pool" />
    </Page>
  )
}
