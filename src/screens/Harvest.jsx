import { useT } from '../lib/i18n'
import { Page, Card, Field, CropSelect, VillageSelect, TypeSelect, Badge, Empty, PhotoInput, useNav, useDraft, Disclaimer } from '../components/ui'
import { savePlan, cancelPlan } from '../lib/store'
import { CATEGORIES } from '../lib/config'
import { todayISO, addDays, fmtDate } from '../lib/util'
import { activeGroupFor } from '../lib/matching'

// Stage status is derived from the linked request / booking (never assumed)
export function stageStatus(s, stage) {
  if (!stage.requestId) return 'pending'
  const r = s.requests.find((x) => x.id === stage.requestId)
  if (!r) return 'pending'
  if (r.status === 'cancelled') return 'cancelled'
  const bs = s.bookings.filter((b) => b.requestIds.includes(r.id))
  if (bs.some((b) => b.status === 'completed')) return 'completed'
  if (bs.some((b) => b.status === 'in_progress')) return 'in_progress'
  if (bs.some((b) => b.status === 'accepted')) return 'confirmed'
  if (bs.some((b) => b.status === 'requested') || activeGroupFor(s, r.id)) return 'requested'
  return 'posted'
}

export function planStatus(s, p) {
  if (p.status === 'cancelled' || p.status === 'draft') return p.status
  const st = p.stages.map((x) => stageStatus(s, x)).filter((x) => x !== 'cancelled')
  if (st.length && st.every((x) => x === 'completed')) return 'completed'
  if (st.some((x) => x === 'in_progress' || x === 'completed')) return 'in_progress'
  if (st.length && st.every((x) => x === 'confirmed')) return 'confirmed'
  const responded = p.stages.some((x) => s.bookings.some((b) => b.requestIds.includes(x.requestId) && b.status !== 'requested'))
  if (responded) return 'responses'
  return 'posted'
}

export default function Harvest({ params }) {
  const { t, s, lang, crop, village } = useT()
  const nav = useNav()
  if (params?.create) return <PlanForm />
  if (params?.id) return <PlanView id={params.id} />
  const plans = s.plans.filter((p) => p.farmerId === s.session.userId).sort((a, b) => b.updatedAt - a.updatedAt)
  return (
    <Page title={t('mod_harvest')}>
      <p className="intro">{t('mod_harvest_intro')}</p>
      <button className="btn block" onClick={() => nav.go('harvest', { create: true })}>
        + {t('new_plan')}
      </button>
      {plans.length === 0 && <Empty icon="🌾" text={t('no_plans')} />}
      {plans.map((p) => (
        <Card key={p.id} onClick={() => nav.go('harvest', { id: p.id })}>
          <div className="row between">
            <div className="title">
              🌾 {crop(p.crop)} · {p.area} {t('u_acre')}
            </div>
            <Badge status={planStatus(s, p)} />
          </div>
          <div className="sub">
            {fmtDate(p.harvestDate, lang)} · {village(p.village)} · {p.stages.length} {t('stages')}
          </div>
        </Card>
      ))}
    </Page>
  )
}

function PlanForm() {
  const { t, s, lang } = useT()
  const nav = useNav()
  const me = s.users.find((u) => u.id === s.session.userId)
  const initial = {
    crop: 'paddy', variety: '', village: me.village, area: '2', harvestDate: todayISO(3), window: 'morning', yield: '4000',
    needMachine: true, machineType: 'harvester', needLabour: false, workers: '4', needTransport: true, needDrying: false, needStorage: false, needProcessing: true,
    poolOk: true, notes: '', photo: '',
  }
  const [f, set, clear] = useDraft('plan', initial)

  const build = () => {
    const st = []
    const y = Number(f.yield)
    if (f.needMachine) st.push({ key: 'machinery', category: 'machinery', type: f.machineType, qty: Number(f.area), date: f.harvestDate })
    if (f.needLabour) st.push({ key: 'labour', category: 'labour', type: 'harvest_labour', qty: Number(f.workers), date: f.harvestDate })
    if (f.needTransport) st.push({ key: 'transport', category: 'transport', type: '', qty: y, date: f.harvestDate })
    if (f.needDrying) st.push({ key: 'drying', category: 'drying', type: '', qty: y, date: f.harvestDate })
    if (f.needStorage) st.push({ key: 'storage', category: 'storage', type: '', qty: y, date: addDays(f.harvestDate, 1) })
    if (f.needProcessing) st.push({ key: 'processing', category: 'processing', type: f.crop === 'paddy' ? 'rice_mill' : '', qty: y, date: addDays(f.harvestDate, 2) })
    return {
      crop: f.crop, variety: f.variety, village: f.village, area: Number(f.area), harvestDate: f.harvestDate, window: f.window,
      yield: y, notes: f.notes, photo: f.photo, poolOk: f.poolOk, stages: st,
    }
  }
  const valid = Number(f.area) > 0 && Number(f.yield) > 0 && f.harvestDate

  return (
    <Page title={t('new_plan')}>
      <Card>
        <div className="grid2">
          <Field label={t('crop')}>
            <CropSelect value={f.crop} onChange={set('crop')} />
          </Field>
          <Field label={t('variety_opt')}>
            <input value={f.variety} onChange={set('variety')} placeholder="ADT 45" />
          </Field>
          <Field label={t('village')}>
            <VillageSelect value={f.village} onChange={set('village')} />
          </Field>
          <Field label={t('area_acres')}>
            <input type="number" inputMode="decimal" value={f.area} onChange={set('area')} />
          </Field>
          <Field label={t('harvest_date')}>
            <input type="date" min={todayISO()} value={f.harvestDate} onChange={set('harvestDate')} />
          </Field>
          <Field label={t('time_window')}>
            <select value={f.window} onChange={set('window')}>
              <option value="morning">{t('morning')}</option>
              <option value="afternoon">{t('afternoon')}</option>
              <option value="any">{t('any_time')}</option>
            </select>
          </Field>
          <Field label={t('est_yield')}>
            <input type="number" inputMode="numeric" value={f.yield} onChange={set('yield')} />
          </Field>
        </div>
      </Card>

      <h3 className="section-title">{t('what_needed')}</h3>
      <Card>
        <label className="check">
          <input type="checkbox" checked={f.needMachine} onChange={set('needMachine')} /> {CATEGORIES.machinery.icon} {t('cat_machinery')}
        </label>
        {f.needMachine && (
          <div className="indent">
            <TypeSelect category="machinery" value={f.machineType} onChange={set('machineType')} />
          </div>
        )}
        <label className="check">
          <input type="checkbox" checked={f.needLabour} onChange={set('needLabour')} /> {CATEGORIES.labour.icon} {t('cat_labour')}
        </label>
        {f.needLabour && (
          <div className="indent">
            <Field label={t('workers_needed')}>
              <input type="number" value={f.workers} onChange={set('workers')} />
            </Field>
          </div>
        )}
        <label className="check">
          <input type="checkbox" checked={f.needTransport} onChange={set('needTransport')} /> {CATEGORIES.transport.icon} {t('cat_transport')}
        </label>
        <label className="check">
          <input type="checkbox" checked={f.needDrying} onChange={set('needDrying')} /> {CATEGORIES.drying.icon} {t('cat_drying')}
        </label>
        <label className="check">
          <input type="checkbox" checked={f.needStorage} onChange={set('needStorage')} /> {CATEGORIES.storage.icon} {t('cat_storage')}
        </label>
        <label className="check">
          <input type="checkbox" checked={f.needProcessing} onChange={set('needProcessing')} /> {CATEGORIES.processing.icon} {t('cat_processing')}
        </label>
        <hr />
        <label className="check">
          <input type="checkbox" checked={f.poolOk} onChange={set('poolOk')} /> {t('pool_ok')}
        </label>
        <Field label={t('notes')}>
          <textarea rows={2} value={f.notes} onChange={set('notes')} />
        </Field>
        <PhotoInput value={f.photo} onChange={set('photo')} />
      </Card>
      <p className="hint">💾 {t('autosaved')}</p>
      <div className="row gap">
        <button
          className="btn ghost"
          onClick={() => {
            savePlan(build(), false)
            clear()
            nav.replace('harvest')
          }}
        >
          {t('save_draft')}
        </button>
        <button
          className="btn grow"
          disabled={!valid}
          onClick={() => {
            const id = savePlan(build(), true)
            clear()
            nav.replace('harvest', { id })
          }}
        >
          {t('post_plan')}
        </button>
      </div>
      <p className="hint">{fmtDate(f.harvestDate, lang)}</p>
    </Page>
  )
}

function PlanView({ id }) {
  const { t, s, lang, crop, village, typeName } = useT()
  const nav = useNav()
  const p = s.plans.find((x) => x.id === id)
  if (!p) return <Page title={t('mod_harvest')}><Empty text={t('not_found')} /></Page>
  const status = planStatus(s, p)
  return (
    <Page title={t('harvest_timeline')}>
      <Card>
        <div className="row between">
          <div className="title">
            🌾 {crop(p.crop)} {p.variety && `(${p.variety})`} · {p.area} {t('u_acre')}
          </div>
          <Badge status={status} />
        </div>
        <div className="sub">
          {fmtDate(p.harvestDate, lang)} ({t(p.window === 'any' ? 'any_time' : p.window)}) · {village(p.village)} · {p.yield} kg
        </div>
        {p.photo && <img className="thumb" src={p.photo} alt="" />}
        {p.status === 'draft' && (
          <button className="btn small" onClick={() => savePlan(p, true)}>
            {t('post_plan')}
          </button>
        )}
      </Card>
      <ol className="timeline">
        {p.stages.map((st) => {
          const ss = stageStatus(s, st)
          return (
            <li key={st.key} className={'tl-' + ss}>
              <div className="tl-dot">{CATEGORIES[st.category].icon}</div>
              <Card onClick={st.requestId ? () => nav.go('request', { id: st.requestId }) : undefined}>
                <div className="row between">
                  <b>{t('cat_' + st.category)}</b>
                  <Badge status={ss} />
                </div>
                <div className="sub">
                  {typeName(st.category, st.type)} · {st.qty} {t('u_' + CATEGORIES[st.category].qtyUnit)} · {fmtDate(st.date, lang)}
                </div>
                {st.requestId && ['posted', 'pending'].includes(ss) && <span className="link-btn">{t('find_providers')} →</span>}
              </Card>
            </li>
          )
        })}
      </ol>
      {!['cancelled', 'completed'].includes(status) && (
        <button className="btn ghost block" onClick={() => cancelPlan(p.id)}>
          {t('cancel_plan')}
        </button>
      )}
      <Disclaimer k="disclaimer_confirm" />
    </Page>
  )
}
