import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { useT } from '../lib/i18n'
import { compressImage, fmtDate, rupees } from '../lib/util'
import { CATEGORIES } from '../lib/config'
import { sendBooking, report, ensureVillage, getState } from '../lib/store'

export const NavCtx = createContext(null)
export const useNav = () => useContext(NavCtx)

export function Header({ title, back = true, right }) {
  const nav = useNav()
  return (
    <header className="hdr">
      {back ? (
        <button className="icon-btn" aria-label="Back" onClick={nav.back}>
          ←
        </button>
      ) : (
        <span className="logo">🌾</span>
      )}
      <h1>{title}</h1>
      <div className="hdr-right">{right}</div>
    </header>
  )
}

export function Page({ title, back, right, children }) {
  return (
    <div className="page">
      <Header title={title} back={back} right={right} />
      <main className="content">{children}</main>
    </div>
  )
}

export function Card({ children, className = '', onClick }) {
  return (
    <div className={'card ' + className + (onClick ? ' clickable' : '')} onClick={onClick}>
      {children}
    </div>
  )
}

export function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  )
}

export function Badge({ status }) {
  const { t } = useT()
  return <span className={'badge st-' + status}>{t('st_' + status)}</span>
}

export function Empty({ icon = '🌱', text, action }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <p>{text}</p>
      {action}
    </div>
  )
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([k, label]) => (
        <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>
          {label}
        </button>
      ))}
    </div>
  )
}

export function Toast({ msg, kind = 'ok', onDone }) {
  useEffect(() => {
    if (!msg) return
    const tm = setTimeout(onDone, 2600)
    return () => clearTimeout(tm)
  }, [msg, onDone])
  if (!msg) return null
  return <div className={'toast ' + kind}>{msg}</div>
}

// Small hook for a success / error toast inside a screen
export function useToast() {
  const [toast, setToast] = useState(null)
  const el = <Toast msg={toast?.msg} kind={toast?.kind} onDone={() => setToast(null)} />
  return [el, (msg, kind = 'ok') => setToast({ msg, kind })]
}

// Form state that is saved as a draft automatically (brief: "save a form as draft")
export function useDraft(key, initial) {
  const storeKey = 'vayal_draft_' + key
  const [form, setForm] = useState(() => {
    try {
      const d = localStorage.getItem(storeKey)
      return d ? { ...initial, ...JSON.parse(d) } : initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(storeKey, JSON.stringify(form))
    } catch {
      /* ignore */
    }
  }, [form, storeKey])
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }))
  const clear = () => {
    try {
      localStorage.removeItem(storeKey)
    } catch {
      /* ignore */
    }
    setForm(initial)
  }
  return [form, set, clear, setForm]
}

// Location picker: State → District → Block → Village, one step at a time.
// No GPS or address fields; the village carries the (approximate) location.
// Location as four plain text boxes (State, District, Block, Village).
// The typed village is matched to a known village (any language, same
// block/district/state when typed); if none matches, a new village record is
// created when the person leaves the field, so distance matching keeps working.
const norm = (x) => (x || '').trim().toLowerCase()
export function findVillage(villages, f) {
  const name = norm(f.village)
  if (!name) return null
  const sameName = villages.filter((v) => [v.name, v.ta, v.ml, v.hi, v.kn].some((n) => norm(n) === name))
  const fits = sameName.filter((v) => ['state', 'district', 'block'].every((k) => !norm(f[k]) || norm(f[k]) === norm(v[k])))
  return fits[0]?.id || null
}

export function VillageSelect({ value, onChange }) {
  const { s, t, villageName } = useT()
  const fromV = (v) => ({ state: v?.state || '', district: v?.district || '', block: v?.block || '', village: v ? villageName(v) : '' })
  const [f, setF] = useState(() => fromV(s.villages.find((v) => v.id === value)))
  const lastId = useRef(value)
  useEffect(() => {
    if (value === lastId.current) return
    lastId.current = value
    setF(fromV(s.villages.find((v) => v.id === value)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  const pick = (id) => {
    if (!id || id === value) return
    lastId.current = id
    onChange({ target: { value: id, type: 'select' } })
  }
  const change = (k) => (e) => {
    const nf = { ...f, [k]: e.target.value }
    setF(nf)
    pick(findVillage(s.villages, nf))
  }
  const commitTyped = () => {
    if (!f.village.trim()) return
    pick(findVillage(getState().villages, f) || ensureVillage({ ...f, village: f.village.trim() }))
  }
  const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort()
  const scope = (k) => s.villages.filter((v) => ['state', 'district', 'block'].slice(0, ['state', 'district', 'block', 'village'].indexOf(k)).every((p) => !norm(f[p]) || norm(f[p]) === norm(v[p])))
  const opts = {
    state: uniq(s.villages.map((v) => v.state)),
    district: uniq(scope('district').map((v) => v.district)),
    block: uniq(scope('block').map((v) => v.block)),
    village: uniq(scope('village').map((v) => villageName(v))),
  }
  return (
    <>
      {['state', 'district', 'block', 'village'].map((k) => (
        <Field key={k} label={t('lvl_' + k)}>
          <input value={f[k]} onChange={change(k)} onBlur={commitTyped} list={'loc-' + k} autoComplete="off" />
          <datalist id={'loc-' + k}>
            {opts[k].map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        </Field>
      ))}
    </>
  )
}

export function TypeSelect({ category, value, onChange, allowAny }) {
  const { s, lbl, t } = useT()
  return (
    <select value={value} onChange={onChange}>
      {allowAny && <option value="">{t('any_type')}</option>}
      {(s.masters.types[category] || []).map((x) => (
        <option key={x.id} value={x.id}>
          {lbl(x)}
        </option>
      ))}
    </select>
  )
}

export function CategorySelect({ value, onChange, only }) {
  const { t } = useT()
  return (
    <select value={value} onChange={onChange}>
      {Object.keys(CATEGORIES)
        .filter((c) => !only || only.includes(c))
        .map((c) => (
          <option key={c} value={c}>
            {CATEGORIES[c].icon} {t('cat_' + c)}
          </option>
        ))}
    </select>
  )
}

export function CropSelect({ value, onChange }) {
  const { s, lbl } = useT()
  return (
    <select value={value} onChange={onChange}>
      {s.masters.crops.map((c) => (
        <option key={c.id} value={c.id}>
          {lbl(c)}
        </option>
      ))}
    </select>
  )
}

export function PhotoInput({ value, onChange }) {
  const { t } = useT()
  return (
    <div className="photo-in">
      {value && <img src={value} alt="" />}
      <label className="btn ghost small">
        📷 {value ? t('change_photo') : t('add_photo')}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (f) onChange(await compressImage(f))
          }}
        />
      </label>
      {value && (
        <button type="button" className="btn ghost small" onClick={() => onChange('')}>
          ✕
        </button>
      )}
    </div>
  )
}

export function Reasons({ reasons }) {
  const { t, lang } = useT()
  return (
    <div className="reasons">
      {reasons.map((r, i) => (
        <span key={i} className="chip ok">
          ✓ {t(r.key, { ...r.p, date: r.p?.date ? fmtDate(r.p.date, lang) : '', c: r.p?.c ? t('cond_' + r.p.c) : '' })}
        </span>
      ))}
    </div>
  )
}

export function DemoTag({ item }) {
  const { t } = useT()
  if (!item?.demo) return null
  return <span className="chip demo">{t('sample')}</span>
}

export function ReportButton({ type, id }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [done, setDone] = useState(false)
  if (done) return <span className="hint">{t('reported')}</span>
  if (!open)
    return (
      <button className="link-btn" onClick={() => setOpen(true)}>
        ⚑ {t('report')}
      </button>
    )
  return (
    <div className="report-box">
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('report_reason')} />
      <button
        className="btn small"
        disabled={!reason}
        onClick={() => {
          report(type, id, reason)
          setDone(true)
        }}
      >
        {t('send')}
      </button>
    </div>
  )
}

// One provider result with reasons and a "Send request" action
export function MatchCard({ m, request, onSent, existing }) {
  const { t, lang, typeName, village, userName } = useT()
  const l = m.listing
  const unitKey = 'rate_' + CATEGORIES[l.category].rateUnit
  return (
    <Card className="match">
      <div className="row between">
        <div>
          <div className="title">
            {CATEGORIES[l.category].icon} {l.title || typeName(l.category, l.type)}
          </div>
          <div className="sub">
            {userName(l.providerId)} · {village(l.village)} · {m.distance} km
          </div>
        </div>
        <div className="price">
          {rupees(l.rate)}
          <small>{t(unitKey)}</small>
        </div>
      </div>
      <div className="row wrap gap">
        {!l.verified && <span className="chip warn">{t('unverified')}</span>}
        <DemoTag item={l} />
        {l.visitFee ? <span className="chip">{t('visit_fee')}: {rupees(l.visitFee)}</span> : null}
      </div>
      {m.fits ? (
        <Reasons reasons={m.reasons} />
      ) : (
        <p className="hint warn-text">
          {t('busy_on_date')} {m.nextFree ? t('next_free', { date: fmtDate(m.nextFree, lang) }) : ''}
        </p>
      )}
      {request && (
        <div className="row between">
          <span className="est">
            {t('est_cost')}: <b>{rupees(m.cost)}</b>
          </span>
          {existing ? (
            <Badge status={existing.status} />
          ) : (
            <button
              className="btn"
              onClick={() => {
                const date = m.fits ? request.date : m.nextFree
                sendBooking({ requestIds: [request.id], listingId: l.id, date, qty: request.qty, urgent: request.module === 'rescue' })
                onSent?.()
              }}
            >
              {m.fits ? t('send_request') : t('request_on', { date: fmtDate(m.nextFree, lang) })}
            </button>
          )}
        </div>
      )}
    </Card>
  )
}

export function Disclaimer({ k = 'disclaimer' }) {
  const { t } = useT()
  return <p className="disclaimer">ⓘ {t(k)}</p>
}

export function Stat({ n, label }) {
  return (
    <div className="stat">
      <b>{n}</b>
      <span>{label}</span>
    </div>
  )
}
