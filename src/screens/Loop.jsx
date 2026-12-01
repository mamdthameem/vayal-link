import { useState } from 'react'
import { useT } from '../lib/i18n'
import { Page, Card, Field, Tabs, VillageSelect, PhotoInput, Badge, Empty, Reasons, DemoTag, ReportButton, Disclaimer, useNav, useDraft, useToast } from '../components/ui'
import { saveResidue, setResidueStatus, saveBuyerReq, setBuyerReqStatus, createOffer, respondOfferItem, setOfferStatus, requestOfferTransport, expressInterest, sellerInterest, isExpired, login } from '../lib/store'
import { matchResidues, suggestAggregation, buyersForResidue, availableKg, matchServices } from '../lib/matching'
import { todayISO, addDays, fmtDate, rupees, toKg } from '../lib/util'
import { OFFER_STATUSES } from '../lib/config'

const kgFmt = (n) => Number(n).toLocaleString('en-IN') + ' kg'

export default function Loop({ params }) {
  const { t, s } = useT()
  const nav = useNav()
  const me = s.users.find((u) => u.id === s.session.userId)
  const isBuyer = me.roles.includes('buyer')
  const [tab, setTab] = useState(params?.tab || (isBuyer ? 'buy' : 'sell'))
  if (params?.reqId) return <BuyerReqView id={params.reqId} />
  if (params?.create && tab === 'sell') return <ResidueForm onDone={() => nav.replace('loop', { tab: 'sell' })} />
  if (params?.create && tab === 'buy') return <BuyerReqForm onDone={(id) => nav.replace('loop', { reqId: id })} />
  return (
    <Page title={t('mod_loop')}>
      <p className="intro">{t('mod_loop_intro')}</p>
      <Tabs
        tabs={[
          ['sell', t('tab_sell')],
          ['find', t('tab_find')],
          ['buy', t('tab_buy')],
          ['buyers', t('tab_buyers')],
          ['collect', t('tab_collect')],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'sell' && <SellTab />}
      {tab === 'find' && <FindTab />}
      {tab === 'buy' && <BuyTab />}
      {tab === 'buyers' && <BuyersTab />}
      {tab === 'collect' && <CollectTab />}
      <Disclaimer k="disclaimer_loop" />
    </Page>
  )
}

function ResidueCard({ r, children }) {
  const { t, lang, village, material, crop, userName } = useT()
  const avail = availableKg(r)
  return (
    <Card>
      <div className="row between">
        <div className="title">♻️ {material(r.material)}</div>
        <Badge status={isExpired(r) ? 'expired' : r.status} />
      </div>
      {r.photo && <img className="thumb" src={r.photo} alt="" />}
      <div className="sub">
        {userName(r.sellerId)} · {village(r.village)} · {t('from_crop', { crop: crop(r.sourceCrop) })}
      </div>
      <div className="row wrap gap">
        <span className="chip">{kgFmt(avail)} {t('available')}</span>
        {Number(r.reserved) > 0 && <span className="chip">{kgFmt(r.reserved)} {t('reserved')}</span>}
        <span className="chip">{t('cond_' + r.condition)}</span>
        <span className="chip">
          {rupees(r.price)}/kg {r.negotiable ? '· ' + t('negotiable') : ''}
        </span>
        <span className="chip">
          {t('from')} {fmtDate(r.availableFrom, lang)}
        </span>
        <span className="chip">{t('pick_' + r.pickup)}</span>
        <DemoTag item={r} />
      </div>
      {r.quality && <p className="sub">{r.quality}</p>}
      {children}
    </Card>
  )
}

function SellTab() {
  const { t, s, village, material, userName, lang } = useT()
  const nav = useNav()
  const meId = s.session.userId
  const mine = s.residues.filter((r) => r.sellerId === meId && r.status !== 'removed')
  const offers = s.offers.filter((o) => o.items.some((i) => i.sellerId === meId))
  const [toast, show] = useToast()
  return (
    <>
      {toast}
      <button className="btn block" onClick={() => nav.go('loop', { tab: 'sell', create: true })}>
        + {t('list_residue')}
      </button>
      {offers.filter((o) => o.status === 'proposed').length > 0 && <h3 className="section-title">{t('offers_for_you')}</h3>}
      {offers
        .filter((o) => o.status === 'proposed')
        .map((o) => {
          const it = o.items.find((i) => i.sellerId === meId)
          const br = s.buyerReqs.find((b) => b.id === o.buyerReqId)
          return (
            <Card key={o.id} className="highlight">
              <b>
                {userName(o.buyerId)} — {material(o.material)}
              </b>
              <div className="sub">
                {t('offer_line', { qty: kgFmt(it.qty), price: rupees(it.price) })} · {village(br?.village)} · {t('required_by')} {fmtDate(br?.requiredBy, lang)}
              </div>
              <div className="sub">{t('aggregated_with', { n: o.items.length - 1 })}</div>
              {it.status === 'pending' ? (
                <div className="row gap">
                  <button className="btn grow" onClick={() => respondOfferItem(o.id, it.residueId, true)}>
                    {t('accept')}
                  </button>
                  <button className="btn ghost" onClick={() => respondOfferItem(o.id, it.residueId, false)}>
                    {t('decline')}
                  </button>
                </div>
              ) : (
                <Badge status={it.status} />
              )}
            </Card>
          )
        })}
      <h3 className="section-title">{t('my_residues')}</h3>
      {mine.length === 0 && <Empty icon="♻️" text={t('no_residues')} />}
      {mine.map((r) => {
        const buyers = r.status === 'active' ? buyersForResidue(s, r) : []
        return (
          <ResidueCard key={r.id} r={r}>
            {buyers.length > 0 && (
              <div className="buyers">
                <b>{t('matching_buyers', { n: buyers.length })}</b>
                {buyers.map(({ br, distance }) => (
                  <div key={br.id} className="row between alt">
                    <span>
                      {userName(br.buyerId)} · {kgFmt(br.qty)} · {distance} km · {rupees(br.budgetMin)}–{rupees(br.budgetMax)}/kg
                    </span>
                    <button
                      className="btn small ghost"
                      onClick={() => {
                        sellerInterest(br.id)
                        show(t('interest_sent'))
                      }}
                    >
                      {t('interested')}
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="row gap">
              {r.status === 'active' && (
                <button className="link-btn" onClick={() => setResidueStatus(r.id, 'paused')}>
                  {t('pause')}
                </button>
              )}
              {r.status === 'paused' && (
                <button className="link-btn" onClick={() => setResidueStatus(r.id, 'active')}>
                  {t('activate')}
                </button>
              )}
              {!Number(r.reserved) && (
                <button className="link-btn" onClick={() => setResidueStatus(r.id, 'removed')}>
                  {t('remove')}
                </button>
              )}
            </div>
          </ResidueCard>
        )
      })}
    </>
  )
}

function FindTab() {
  const { t, s, lbl } = useT()
  const [mat, setMat] = useState('all')
  const [toast, show] = useToast()
  const meId = s.session.userId
  const list = s.residues.filter((r) => r.status === 'active' && !isExpired(r) && availableKg(r) > 0 && r.sellerId !== meId && (mat === 'all' || r.material === mat))
  return (
    <>
      {toast}
      <select className="sort" value={mat} onChange={(e) => setMat(e.target.value)}>
        <option value="all">{t('all_materials')}</option>
        {s.masters.materials.map((m) => (
          <option key={m.id} value={m.id}>
            {lbl(m)}
          </option>
        ))}
      </select>
      {list.length === 0 && <Empty icon="♻️" text={t('no_residues_found')} />}
      {list.map((r) => {
        const m = s.masters.materials.find((x) => x.id === r.material)
        return (
          <ResidueCard key={r.id} r={r}>
            {m?.users && <p className="hint">{t('possible_users')}: {m.users}</p>}
            <div className="row between">
              <button
                className="btn small"
                onClick={() => {
                  expressInterest(r.id)
                  show(t('interest_sent'))
                }}
              >
                {t('interested')}
              </button>
              <ReportButton type="residue" id={r.id} />
            </div>
          </ResidueCard>
        )
      })}
    </>
  )
}

function BuyTab() {
  const { t, s, lang, material, village } = useT()
  const nav = useNav()
  const mine = s.buyerReqs.filter((b) => b.buyerId === s.session.userId)
  return (
    <>
      <button className="btn block" onClick={() => nav.go('loop', { tab: 'buy', create: true })}>
        + {t('post_requirement')}
      </button>
      {mine.length === 0 && <Empty icon="🏷️" text={t('no_buyer_reqs')} />}
      {mine.map((b) => {
        const m = b.status === 'open' ? matchResidues(s, b) : []
        return (
          <Card key={b.id} onClick={() => nav.go('loop', { reqId: b.id })}>
            <div className="row between">
              <div className="title">🏷️ {material(b.material)}</div>
              <Badge status={b.status} />
            </div>
            <div className="sub">
              {kgFmt(b.qty)} · {village(b.village)} · {t('required_by')} {fmtDate(b.requiredBy, lang)}
              {b.fulfilled ? ` · ${t('fulfilled_qty', { q: kgFmt(b.fulfilled) })}` : ''}
            </div>
            {b.status === 'open' && <span className="link-btn">{t('n_matches', { n: m.length })} →</span>}
          </Card>
        )
      })}
    </>
  )
}

function BuyersTab() {
  const { t, s, lang, material, village, userName } = useT()
  const list = s.buyerReqs.filter((b) => b.status === 'open')
  return (
    <>
      {list.length === 0 && <Empty icon="🏷️" text={t('no_buyer_reqs')} />}
      {list.map((b) => (
        <Card key={b.id}>
          <div className="row between">
            <div className="title">🏷️ {material(b.material)}</div>
            <DemoTag item={b} />
          </div>
          <div className="sub">
            {userName(b.buyerId)} · {village(b.village)} · {t('within_km', { km: b.maxDistance })}
          </div>
          <div className="row wrap gap">
            <span className="chip">{kgFmt(b.qty)}</span>
            <span className="chip">{t('cond_' + b.condition)}</span>
            <span className="chip">
              {rupees(b.budgetMin)}–{rupees(b.budgetMax)}/kg
            </span>
            <span className="chip">
              {t('required_by')} {fmtDate(b.requiredBy, lang)}
            </span>
          </div>
          {b.notes && <p className="sub">{b.notes}</p>}
        </Card>
      ))}
    </>
  )
}

function OfferCard({ o }) {
  const { t, s, lang, material, userName, village } = useT()
  const meId = s.session.userId
  const isBuyer = o.buyerId === meId
  const acc = o.items.filter((i) => i.status === 'accepted')
  const total = acc.reduce((a, i) => a + i.qty, 0)
  const br = s.buyerReqs.find((b) => b.id === o.buyerReqId)
  const tb = o.transportBookingId && s.bookings.find((b) => b.id === o.transportBookingId)
  const [date, setDate] = useState(br?.requiredBy && br.requiredBy > todayISO() ? addDays(todayISO(), 1) : todayISO())
  const transportOpts = isBuyer && o.status === 'accepted' && (!tb || ['rejected', 'cancelled'].includes(tb.status)) ? matchServices(s, { category: 'transport', type: '', village: s.residues.find((r) => r.id === acc[0]?.residueId)?.village, date, qty: total, maxDistance: 30 }).matches.slice(0, 3) : []
  const steps = OFFER_STATUSES.filter((x) => x !== 'cancelled')
  const idx = steps.indexOf(o.status)
  return (
    <Card className="offer">
      <div className="row between">
        <div className="title">
          ♻️ {material(o.material)} → {userName(o.buyerId)}
        </div>
        <Badge status={o.status} />
      </div>
      {o.status !== 'cancelled' && (
        <ol className="steps">
          {steps.map((st, i) => (
            <li key={st} className={i <= idx ? 'done' : ''}>
              {t('st_' + st)}
            </li>
          ))}
        </ol>
      )}
      <table className="share">
        <thead>
          <tr>
            <th>{t('seller')}</th>
            <th>{t('qty')}</th>
            <th>{t('price')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {o.items.map((i) => {
            const r = s.residues.find((x) => x.id === i.residueId)
            const showPhone = i.status === 'accepted' && (isBuyer || i.sellerId === meId)
            const u = s.users.find((x) => x.id === i.sellerId)
            return (
              <tr key={i.residueId}>
                <td>
                  {userName(i.sellerId)}
                  <small>
                    {village(r?.village)}
                    {showPhone && isBuyer && (
                      <>
                        {' · '}
                        <a href={'tel:' + u?.phone}>📞 {u?.phone}</a>
                      </>
                    )}
                  </small>
                </td>
                <td>{kgFmt(i.qty)}</td>
                <td>{rupees(i.price)}/kg</td>
                <td>
                  <Badge status={i.status} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="sub">
        {t('total_accepted')}: <b>{kgFmt(total)}</b> · {t('of_needed', { q: kgFmt(br?.qty || 0) })} · {t('agreed_value')}: <b>{rupees(acc.reduce((a, i) => a + i.qty * i.price, 0))}</b>
      </div>
      {!isBuyer && o.items.find((i) => i.sellerId === meId)?.status === 'accepted' && (
        <div className="contact">
          <a className="btn ghost small" href={'tel:' + s.users.find((u) => u.id === o.buyerId)?.phone}>
            📞 {userName(o.buyerId)}
          </a>
        </div>
      )}
      {tb && (
        <p className="sub">
          🚚 {s.listings.find((l) => l.id === tb.listingId)?.title} · {fmtDate(tb.date, lang)} · <Badge status={tb.status} />
        </p>
      )}
      {isBuyer && o.status === 'accepted' && transportOpts.length > 0 && (
        <div className="buyers">
          <b>{t('shared_transport')}</b>
          <Field label={t('collection_date')}>
            <input type="date" min={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          {transportOpts.map((m) => (
            <div key={m.listing.id} className="row between alt">
              <span>
                {m.listing.title} · {m.distance} km · ≈{rupees(m.cost)}
              </span>
              <button className="btn small" onClick={() => requestOfferTransport(o.id, m.listing.id, date)}>
                {t('request')}
              </button>
            </div>
          ))}
        </div>
      )}
      {isBuyer && (
        <div className="row gap wrap">
          {['accepted', 'transport'].includes(o.status) && (
            <button className="btn small" onClick={() => setOfferStatus(o.id, 'collected')}>
              {t('mark_collected')}
            </button>
          )}
          {o.status === 'collected' && (
            <button className="btn small" onClick={() => setOfferStatus(o.id, 'completed')}>
              {t('mark_completed')}
            </button>
          )}
          {['proposed', 'accepted', 'transport'].includes(o.status) && (
            <button className="btn ghost small" onClick={() => setOfferStatus(o.id, 'cancelled')}>
              {t('cancel')}
            </button>
          )}
        </div>
      )}
      {tb?.status === 'requested' && isBuyer && (
        <div className="demo-act">
          <span className="hint">{t('demo_act_as')}</span>
          <button className="link-btn" onClick={() => login(tb.providerId)}>
            {userName(tb.providerId)}
          </button>
        </div>
      )}
      {o.status === 'proposed' && isBuyer && (
        <div className="demo-act">
          <span className="hint">{t('demo_act_as')}</span>
          {o.items
            .filter((i) => i.status === 'pending')
            .map((i) => (
              <button key={i.sellerId} className="link-btn" onClick={() => login(i.sellerId)}>
                {userName(i.sellerId)}
              </button>
            ))}
        </div>
      )}
    </Card>
  )
}

function CollectTab() {
  const { t, s } = useT()
  const meId = s.session.userId
  const offers = s.offers.filter((o) => o.buyerId === meId || o.items.some((i) => i.sellerId === meId)).sort((a, b) => b.createdAt - a.createdAt)
  if (!offers.length) return <Empty icon="🚚" text={t('no_offers')} />
  return offers.map((o) => <OfferCard key={o.id} o={o} />)
}

function BuyerReqView({ id }) {
  const { t, s, lang, material, village, userName } = useT()
  const nav = useNav()
  const b = s.buyerReqs.find((x) => x.id === id)
  const need = Math.max(0, Number(b?.qty || 0) - Number(b?.fulfilled || 0))
  const matches = b ? matchResidues(s, b) : []
  const agg = b ? suggestAggregation(s, b) : { items: [] }
  const [picked, setPicked] = useState(() => Object.fromEntries(agg.items.map((i) => [i.residue.id, i.take])))
  const [toast, show] = useToast()
  if (!b) return <Page title={t('mod_loop')}><Empty text={t('not_found')} /></Page>
  const offers = s.offers.filter((o) => o.buyerReqId === b.id)
  const openOffer = offers.find((o) => ['proposed', 'accepted', 'transport', 'collected'].includes(o.status))
  const pickedTotal = Object.values(picked).reduce((a, q) => a + Number(q || 0), 0)
  const mine = b.buyerId === s.session.userId

  return (
    <Page title={t('requirement')}>
      {toast}
      <Card>
        <div className="row between">
          <div className="title">🏷️ {material(b.material)}</div>
          <Badge status={b.status} />
        </div>
        <div className="sub">
          {kgFmt(b.qty)} · {t('cond_' + b.condition)} · {village(b.village)} · {t('within_km', { km: b.maxDistance })} · {t('required_by')} {fmtDate(b.requiredBy, lang)}
        </div>
        <div className="sub">
          {t('budget')}: {rupees(b.budgetMin)}–{rupees(b.budgetMax)}/kg · {t('pick_' + b.pickup)}
        </div>
        {mine && b.status === 'open' && (
          <button className="link-btn" onClick={() => setBuyerReqStatus(b.id, 'closed')}>
            {t('close_requirement')}
          </button>
        )}
      </Card>

      {offers.map((o) => (
        <OfferCard key={o.id} o={o} />
      ))}

      {b.status === 'open' && !openOffer && (
        <>
          {agg.items.length > 1 && (
            <Card className="highlight">
              <b>🧩 {t('agg_suggest', { n: agg.items.length, total: kgFmt(agg.total), need: kgFmt(need) })}</b>
              {agg.shortfall > 0 && <p className="warn-text">{t('shortfall', { q: kgFmt(agg.shortfall) })}</p>}
            </Card>
          )}
          <h3 className="section-title">{t('compatible_listings', { n: matches.length })}</h3>
          {matches.length === 0 && <Empty icon="🔍" text={t('no_residue_matches')} />}
          {matches.map((m) => (
            <Card key={m.residue.id} className={picked[m.residue.id] ? 'picked' : ''}>
              <div className="row between">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={!!picked[m.residue.id]}
                    onChange={(e) => setPicked((p) => ({ ...p, [m.residue.id]: e.target.checked ? Math.min(m.avail, Math.max(1, need - pickedTotal)) : 0 }))}
                  />
                  <b>
                    {userName(m.residue.sellerId)} · {village(m.residue.village)}
                  </b>
                </label>
                <span className={'chip ' + (m.full ? 'ok' : 'warn')}>{m.full ? t('full_match') : t('partial_match')}</span>
              </div>
              <div className="sub">
                {kgFmt(m.avail)} {t('available')} · {rupees(m.residue.price)}/kg {m.residue.negotiable ? '· ' + t('negotiable') : ''} {!m.inBudget && '· ' + t('above_budget')}
              </div>
              <Reasons reasons={m.reasons} />
              {picked[m.residue.id] ? (
                <Field label={t('qty_to_take')}>
                  <input type="number" value={picked[m.residue.id]} max={m.avail} onChange={(e) => setPicked((p) => ({ ...p, [m.residue.id]: Math.min(m.avail, Number(e.target.value)) }))} />
                </Field>
              ) : null}
            </Card>
          ))}
          {mine && matches.length > 0 && (
            <div className="sticky-cta">
              <div className="sub">
                {t('selected_total', { q: kgFmt(pickedTotal), need: kgFmt(need) })}
              </div>
              <button
                className="btn block"
                disabled={pickedTotal <= 0}
                onClick={() => {
                  createOffer(b.id, Object.entries(picked).filter(([, q]) => Number(q) > 0).map(([residueId, qty]) => ({ residueId, qty })))
                  show(t('proposal_sent'))
                }}
              >
                {t('send_proposal')}
              </button>
            </div>
          )}
        </>
      )}
      <button className="link-btn" onClick={() => nav.go('loop', { tab: 'collect' })}>
        {t('tab_collect')} →
      </button>
    </Page>
  )
}

function ResidueForm({ onDone }) {
  const { t, s, lbl } = useT()
  const me = s.users.find((u) => u.id === s.session.userId)
  const [f, set, clear] = useDraft('residue', {
    material: 'paddy_straw', qty: '400', unit: 'kg', village: me.village, condition: 'dry', quality: '', photo: '',
    availableFrom: todayISO(), price: '3', negotiable: true, pickup: 'buyer_pickup', contact: 'call', expiry: todayISO(30),
  })
  const m = s.masters.materials.find((x) => x.id === f.material)
  return (
    <Page title={t('list_residue')}>
      <Card>
        <Field label={t('material')}>
          <select value={f.material} onChange={set('material')}>
            {s.masters.materials.map((x) => (
              <option key={x.id} value={x.id}>
                {lbl(x)}
              </option>
            ))}
          </select>
        </Field>
        {m?.users && <p className="hint">{t('possible_users')}: {m.users}</p>}
        <div className="grid2">
          <Field label={t('qty')}>
            <input type="number" inputMode="decimal" value={f.qty} onChange={set('qty')} />
          </Field>
          <Field label={t('unit')}>
            <select value={f.unit} onChange={set('unit')}>
              <option value="kg">kg</option>
              <option value="quintal">{t('quintal')}</option>
              <option value="tonne">{t('tonne')}</option>
            </select>
          </Field>
          <Field label={t('village')}>
            <VillageSelect value={f.village} onChange={set('village')} />
          </Field>
          <Field label={t('condition')}>
            <select value={f.condition} onChange={set('condition')}>
              <option value="dry">{t('cond_dry')}</option>
              <option value="wet">{t('cond_wet')}</option>
            </select>
          </Field>
          <Field label={t('price_per_kg')}>
            <input type="number" inputMode="decimal" value={f.price} onChange={set('price')} />
          </Field>
          <Field label={t('available_from')}>
            <input type="date" value={f.availableFrom} onChange={set('availableFrom')} />
          </Field>
          <Field label={t('pickup_pref')}>
            <select value={f.pickup} onChange={set('pickup')}>
              <option value="buyer_pickup">{t('pick_buyer_pickup')}</option>
              <option value="seller_delivery">{t('pick_seller_delivery')}</option>
              <option value="either">{t('pick_either')}</option>
            </select>
          </Field>
          <Field label={t('listing_expiry')}>
            <input type="date" value={f.expiry} onChange={set('expiry')} />
          </Field>
          <Field label={t('contact_method')}>
            <select value={f.contact} onChange={set('contact')}>
              <option value="call">{t('contact_call')}</option>
              <option value="app">{t('contact_app')}</option>
            </select>
          </Field>
        </div>
        <label className="check">
          <input type="checkbox" checked={f.negotiable} onChange={set('negotiable')} /> {t('negotiable')}
        </label>
        <Field label={t('quality_desc')}>
          <textarea rows={2} value={f.quality} onChange={set('quality')} />
        </Field>
        <PhotoInput value={f.photo} onChange={set('photo')} />
        <button
          className="btn block"
          disabled={!(Number(f.qty) > 0)}
          onClick={() => {
            saveResidue({ ...f, sourceCrop: m?.crop, qty: toKg(f.qty, f.unit), enteredQty: Number(f.qty), price: Number(f.price) })
            clear()
            onDone()
          }}
        >
          {t('publish_listing')}
        </button>
      </Card>
    </Page>
  )
}

function BuyerReqForm({ onDone }) {
  const { t, s, lbl } = useT()
  const me = s.users.find((u) => u.id === s.session.userId)
  const [f, set, clear] = useDraft('buyerreq', {
    material: 'paddy_straw', qty: '700', unit: 'kg', condition: 'dry', village: me.village, maxDistance: '15',
    budgetMin: '2', budgetMax: '3.5', requiredBy: todayISO(7), pickup: 'buyer_pickup', notes: '',
  })
  return (
    <Page title={t('post_requirement')}>
      <Card>
        <Field label={t('material')}>
          <select value={f.material} onChange={set('material')}>
            {s.masters.materials.map((x) => (
              <option key={x.id} value={x.id}>
                {lbl(x)}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid2">
          <Field label={t('qty')}>
            <input type="number" value={f.qty} onChange={set('qty')} />
          </Field>
          <Field label={t('unit')}>
            <select value={f.unit} onChange={set('unit')}>
              <option value="kg">kg</option>
              <option value="quintal">{t('quintal')}</option>
              <option value="tonne">{t('tonne')}</option>
            </select>
          </Field>
          <Field label={t('condition')}>
            <select value={f.condition} onChange={set('condition')}>
              <option value="dry">{t('cond_dry')}</option>
              <option value="wet">{t('cond_wet')}</option>
              <option value="any">{t('cond_any')}</option>
            </select>
          </Field>
          <Field label={t('village')}>
            <VillageSelect value={f.village} onChange={set('village')} />
          </Field>
          <Field label={t('max_distance')}>
            <input type="number" value={f.maxDistance} onChange={set('maxDistance')} />
          </Field>
          <Field label={t('required_by')}>
            <input type="date" value={f.requiredBy} onChange={set('requiredBy')} />
          </Field>
          <Field label={t('budget_min')}>
            <input type="number" value={f.budgetMin} onChange={set('budgetMin')} />
          </Field>
          <Field label={t('budget_max')}>
            <input type="number" value={f.budgetMax} onChange={set('budgetMax')} />
          </Field>
          <Field label={t('pickup_pref')}>
            <select value={f.pickup} onChange={set('pickup')}>
              <option value="buyer_pickup">{t('pick_buyer_pickup')}</option>
              <option value="seller_delivery">{t('pick_seller_delivery')}</option>
              <option value="either">{t('pick_either')}</option>
            </select>
          </Field>
        </div>
        <Field label={t('notes')}>
          <textarea rows={2} value={f.notes} onChange={set('notes')} />
        </Field>
        <button
          className="btn block"
          disabled={!(Number(f.qty) > 0)}
          onClick={() => {
            const id = saveBuyerReq({ ...f, qty: toKg(f.qty, f.unit), maxDistance: Number(f.maxDistance), budgetMin: Number(f.budgetMin), budgetMax: Number(f.budgetMax) })
            clear()
            onDone(id)
          }}
        >
          {t('post_requirement')}
        </button>
      </Card>
    </Page>
  )
}
