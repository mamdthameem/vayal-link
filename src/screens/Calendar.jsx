import { useState } from 'react'
import { useT } from '../lib/i18n'
import { Page, Card, Field, Empty } from '../components/ui'
import { CATEGORIES } from '../lib/config'
import { remainingCapacity, bookedQty } from '../lib/matching'
import { toggleDate } from '../lib/store'
import { todayISO, addDays, fmtDate } from '../lib/util'

export default function Calendar({ params }) {
  const { t, s, lang, village, userName } = useT()
  const [cat, setCat] = useState(params?.category || 'all')
  const [vil, setVil] = useState('all')
  const [start, setStart] = useState(todayISO())
  const [sel, setSel] = useState(null)
  const meId = s.session.userId
  const ownOnly = params?.own
  const days = Array.from({ length: 14 }, (_, i) => addDays(start, i))
  const listings = s.listings.filter(
    (l) => (ownOnly ? l.providerId === meId : l.status === 'active') && (cat === 'all' || l.category === cat) && (vil === 'all' || l.village === vil),
  )
  const demand = (d) => s.requests.filter((r) => r.status === 'open' && r.date === d && (cat === 'all' || r.category === cat) && (vil === 'all' || r.village === vil)).length

  const cellState = (l, d) => {
    if (!l.availableDates.includes(d)) return 'off'
    const rem = remainingCapacity(s, l, d)
    if (rem <= 0) return 'full'
    if (rem < Number(l.capacity)) return 'part'
    return 'free'
  }

  return (
    <Page title={ownOnly ? t('my_availability') : t('mod_calendar')}>
      <p className="intro">{ownOnly ? t('availability_intro') : t('mod_calendar_intro')}</p>
      <Card>
        <div className="grid3">
          <Field label={t('service')}>
            <select value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="all">{t('all')}</option>
              {Object.keys(CATEGORIES).map((c) => (
                <option key={c} value={c}>
                  {CATEGORIES[c].icon} {t('cat_' + c)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('village')}>
            <select value={vil} onChange={(e) => setVil(e.target.value)}>
              <option value="all">{t('all')}</option>
              {s.villages.map((v) => (
                <option key={v.id} value={v.id}>
                  {lang === 'ta' ? v.ta : v.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('from_date')}>
            <input type="date" value={start} onChange={(e) => setStart(e.target.value || todayISO())} />
          </Field>
        </div>
      </Card>

      <div className="legend">
        <span className="cell free" /> {t('cal_free')} <span className="cell part" /> {t('cal_part')} <span className="cell full" /> {t('cal_full')} <span className="cell off" /> {t('cal_off')}
      </div>

      {listings.length === 0 ? (
        <Empty icon="📅" text={t('no_listings')} />
      ) : (
        <div className="cal-wrap">
          <table className="cal">
            <thead>
              <tr>
                <th className="cal-name">{t('resource')}</th>
                {days.map((d) => (
                  <th key={d}>
                    <small>{new Date(d + 'T12:00:00').toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { weekday: 'narrow' })}</small>
                    <br />
                    {d.slice(8)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="demand-row">
                <td className="cal-name">📈 {t('open_requests')}</td>
                {days.map((d) => {
                  const n = demand(d)
                  return <td key={d}>{n || ''}</td>
                })}
              </tr>
              {listings.map((l) => (
                <tr key={l.id}>
                  <td className="cal-name">
                    {CATEGORIES[l.category].icon} {l.title}
                    <small>
                      {userName(l.providerId)} · {village(l.village)}
                    </small>
                  </td>
                  {days.map((d) => (
                    <td key={d}>
                      <button
                        className={'cell ' + cellState(l, d) + (sel?.l === l.id && sel?.d === d ? ' sel' : '')}
                        aria-label={d}
                        onClick={() => {
                          if (ownOnly && l.providerId === meId) toggleDate(l.id, d)
                          setSel({ l: l.id, d })
                        }}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {sel && (() => {
        const l = s.listings.find((x) => x.id === sel.l)
        const used = bookedQty(s, l.id, sel.d)
        const unit = t('u_' + CATEGORIES[l.category].qtyUnit)
        const bks = s.bookings.filter((b) => b.listingId === l.id && b.date === sel.d && !['rejected', 'cancelled'].includes(b.status))
        return (
          <Card>
            <b>
              {l.title} · {fmtDate(sel.d, lang)}
            </b>
            <div className="sub">
              {l.availableDates.includes(sel.d) ? t('cap_line', { cap: l.capacity, used, rem: Math.max(0, l.capacity - used), unit }) : t('cal_off')}
            </div>
            {bks.map((b) => (
              <div key={b.id} className="sub">
                • {b.qty} {unit} — {t('st_' + b.status)}
              </div>
            ))}
            {ownOnly && <p className="hint">{t('tap_to_toggle')}</p>}
          </Card>
        )
      })()}
      <p className="disclaimer">ⓘ {t('demand_note')}</p>
    </Page>
  )
}
