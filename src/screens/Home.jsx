import { useT } from '../lib/i18n'
import { Page, Card, useNav } from '../components/ui'
import { suggestPool, buyersForResidue, matchResidues } from '../lib/matching'
import { PROVIDER_ROLES } from '../lib/config'

export const MODULES = [
  ['harvest', '🌾'],
  ['pool', '🤝'],
  ['rescue', '🆘'],
  ['calendar', '📅'],
  ['map', '🗺️'],
  ['loop', '♻️'],
]

export function Bell() {
  const { s } = useT()
  const nav = useNav()
  const n = s.notifications.filter((x) => x.userId === s.session.userId && !x.read).length
  return (
    <button className="icon-btn bell" aria-label="Notifications" onClick={() => nav.go('alerts')}>
      🔔{n > 0 && <span className="dot">{n}</span>}
    </button>
  )
}

export default function Home() {
  const { t, s, userName, village } = useT()
  const nav = useNav()
  const me = s.users.find((u) => u.id === s.session.userId)
  const roles = me.roles
  const isFarmer = roles.includes('farmer')
  const isProvider = roles.some((r) => PROVIDER_ROLES.includes(r))
  const isBuyer = roles.includes('buyer')
  const isAdmin = roles.includes('admin')

  // "Nearby matches" for this user
  const highlights = []
  if (isFarmer) {
    s.requests
      .filter((r) => r.requesterId === me.id && r.status === 'open')
      .forEach((r) => {
        const p = suggestPool(s, r)
        if (p) highlights.push({ k: 'h_pool', p: { n: p.members.length - 1, total: p.total }, go: ['pool'] })
      })
    s.residues
      .filter((r) => r.sellerId === me.id && r.status === 'active')
      .forEach((r) => {
        const b = buyersForResidue(s, r)
        if (b.length) highlights.push({ k: 'h_buyers', p: { n: b.length }, go: ['loop', { tab: 'sell' }] })
      })
    const invites = s.groups.filter((g) => g.status === 'forming' && g.members.some((m) => m.userId === me.id && m.status === 'invited'))
    if (invites.length) highlights.unshift({ k: 'h_invites', p: { n: invites.length }, go: ['pool'] })
  }
  if (isProvider) {
    const pending = s.bookings.filter((b) => b.providerId === me.id && b.status === 'requested').length
    if (pending) highlights.unshift({ k: 'h_incoming', p: { n: pending }, go: ['provider'] })
  }
  if (isBuyer) {
    s.buyerReqs
      .filter((b) => b.buyerId === me.id && b.status === 'open')
      .forEach((b) => {
        const m = matchResidues(s, b)
        if (m.length) highlights.push({ k: 'h_residue_matches', p: { n: m.length }, go: ['loop', { tab: 'buy' }] })
      })
  }
  if (isFarmer || isBuyer) {
    const offers = s.offers.filter((o) => o.status === 'proposed' && o.items.some((i) => i.sellerId === me.id && i.status === 'pending'))
    if (offers.length) highlights.unshift({ k: 'h_offers', p: { n: offers.length }, go: ['loop', { tab: 'sell' }] })
  }

  const quick = []
  if (isFarmer) quick.push(['qa_find', 'search'], ['qa_plan', 'harvest', { create: true }], ['qa_sell', 'loop', { tab: 'sell', create: true }])
  if (isProvider) quick.push(['qa_provider', 'provider'])
  if (isBuyer) quick.push(['qa_buyer_req', 'loop', { tab: 'buy', create: true }])
  if (isAdmin) quick.push(['qa_admin', 'admin'])

  return (
    <Page title="VAYAL LINK" back={false} right={<Bell />}>
      <div className="greet">
        <div>
          <h2>{t('hello', { name: userName(me.id) })}</h2>
          <p className="sub">
            {roles.map((r) => t('role_' + r)).join(' · ')} · {village(me.village)}
          </p>
        </div>
        {!me.verified && <span className="chip warn">{t('pending_verification')}</span>}
      </div>

      <div className="quick">
        {quick.map(([k, screen, params]) => (
          <button key={k} className="btn" onClick={() => nav.go(screen, params)}>
            {t(k)}
          </button>
        ))}
      </div>

      <button className="assistant-card" onClick={() => nav.go('assistant')}>
        <span className="m-icon">🤖</span>
        <span>
          <b>{t('assistant')}</b>
          <small>{t('assistant_card')}</small>
        </span>
      </button>

      {highlights.length > 0 && (
        <>
          <h3 className="section-title">{t('for_you')}</h3>
          {highlights.slice(0, 4).map((h, i) => (
            <Card key={i} className="highlight" onClick={() => nav.go(...h.go)}>
              {t(h.k, h.p)} →
            </Card>
          ))}
        </>
      )}

      <h3 className="section-title">{t('modules')}</h3>
      <div className="module-grid">
        {MODULES.map(([k, icon]) => (
          <button key={k} className="module" onClick={() => nav.go(k)}>
            <span className="m-icon">{icon}</span>
            <b>{t('mod_' + k)}</b>
            <small>{t('mod_' + k + '_d')}</small>
          </button>
        ))}
      </div>
      <p className="disclaimer">ⓘ {t('demo_banner')}</p>
    </Page>
  )
}
