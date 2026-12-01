import { useT } from '../lib/i18n'
import { Page, Card, Field, CropSelect, VillageSelect, PhotoInput, Badge, useNav, useDraft } from '../components/ui'
import { createRequest } from '../lib/store'
import { RESCUE_ISSUES, CATEGORIES } from '../lib/config'
import { todayISO, fmtDate } from '../lib/util'
import { matchServices } from '../lib/matching'

export default function Rescue() {
  const { t, s, lang, village, crop } = useT()
  const nav = useNav()
  const me = s.users.find((u) => u.id === s.session.userId)
  const [f, set, clear] = useDraft('rescue', { crop: 'paddy', qty: '3000', village: me.village, issue: 'rain_drying', urgency: 'high', date: todayISO(0), notes: '', photo: '' })
  const category = RESCUE_ISSUES[f.issue]
  const unit = CATEGORIES[category].qtyUnit
  const preview = matchServices(s, { category, type: '', village: f.village, date: f.date, qty: Number(f.qty), maxDistance: 30 })
  const mine = s.requests.filter((r) => r.requesterId === me.id && r.module === 'rescue').sort((a, b) => b.createdAt - a.createdAt)

  return (
    <Page title={t('mod_rescue')}>
      <p className="intro">{t('mod_rescue_intro')}</p>
      <Card className="rescue-form">
        <Field label={t('issue')}>
          <div className="issue-grid">
            {Object.keys(RESCUE_ISSUES).map((k) => (
              <button type="button" key={k} className={'issue' + (f.issue === k ? ' on' : '')} onClick={() => set('issue')(k)}>
                {CATEGORIES[RESCUE_ISSUES[k]].icon} {t('issue_' + k)}
              </button>
            ))}
          </div>
        </Field>
        <div className="grid2">
          <Field label={t('crop')}>
            <CropSelect value={f.crop} onChange={set('crop')} />
          </Field>
          <Field label={t(unit === 'acre' ? 'area_acres' : 'affected_qty')}>
            <input type="number" inputMode="decimal" value={f.qty} onChange={set('qty')} />
          </Field>
          <Field label={t('village')}>
            <VillageSelect value={f.village} onChange={set('village')} />
          </Field>
          <Field label={t('needed_by')}>
            <input type="date" min={todayISO()} value={f.date} onChange={set('date')} />
          </Field>
          <Field label={t('urgency')}>
            <select value={f.urgency} onChange={set('urgency')}>
              <option value="high">{t('urg_high')}</option>
              <option value="medium">{t('urg_medium')}</option>
            </select>
          </Field>
        </div>
        <Field label={t('notes')}>
          <textarea rows={2} value={f.notes} onChange={set('notes')} />
        </Field>
        <PhotoInput value={f.photo} onChange={set('photo')} />
        <p className="hint">
          {t('rescue_preview', { n: preview.matches.length, cat: t('cat_' + category) })}
        </p>
        <button
          className="btn danger block"
          disabled={!(Number(f.qty) > 0)}
          onClick={() => {
            const id = createRequest({ module: 'rescue', category, type: '', crop: f.crop, qty: Number(f.qty), village: f.village, date: f.date, issue: f.issue, urgency: f.urgency, notes: f.notes, photo: f.photo, maxDistance: 30 })
            clear()
            nav.go('request', { id })
          }}
        >
          🆘 {t('find_help_now')}
        </button>
      </Card>
      <p className="disclaimer">ⓘ {t('rescue_note')}</p>

      {mine.length > 0 && <h3 className="section-title">{t('my_rescue')}</h3>}
      {mine.map((r) => (
        <Card key={r.id} onClick={() => nav.go('request', { id: r.id })}>
          <div className="row between">
            <b>
              {CATEGORIES[r.category].icon} {t('issue_' + r.issue)}
            </b>
            <Badge status={r.status} />
          </div>
          <div className="sub">
            {crop(r.crop)} · {r.qty} {t('u_' + CATEGORIES[r.category].qtyUnit)} · {village(r.village)} · {fmtDate(r.date, lang)}
          </div>
        </Card>
      ))}
    </Page>
  )
}
