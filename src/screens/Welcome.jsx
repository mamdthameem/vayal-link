import { useState } from 'react'
import { useT } from '../lib/i18n'
import { login, register, setLang, updateProfile } from '../lib/store'
import { Field, VillageSelect, Card, useNav, Page } from '../components/ui'
import { ROLES } from '../lib/config'

export function LangSwitch() {
  const { lang } = useT()
  return (
    <div className="lang-switch">
      <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>
        English
      </button>
      <button className={lang === 'ta' ? 'on' : ''} onClick={() => setLang('ta')}>
        தமிழ்
      </button>
    </div>
  )
}

export function Welcome() {
  const { t, s, userName, village } = useT()
  const [step, setStep] = useState('start') // start | otp | profile
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [err, setErr] = useState('')

  if (step === 'profile') return <ProfileForm phone={phone} onDone={() => {}} />

  const byRole = ROLES.map((r) => [r, s.users.filter((u) => u.demo && u.roles.includes(r))]).filter(([, us]) => us.length)

  return (
    <div className="welcome">
      <div className="hero">
        <div className="hero-logo">🌾</div>
        <h1>VAYAL LINK</h1>
        <p>{t('tagline')}</p>
        <LangSwitch />
      </div>
      <div className="content">
        {step === 'start' && (
          <Card>
            <h3>{t('login_mobile')}</h3>
            <Field label={t('phone')}>
              <input inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} placeholder="98xxxxxxxx" />
            </Field>
            {err && <p className="error">{err}</p>}
            <button
              className="btn block"
              onClick={() => {
                if (phone.length !== 10) return setErr(t('err_phone'))
                setErr('')
                setStep('otp')
              }}
            >
              {t('get_otp')}
            </button>
          </Card>
        )}
        {step === 'otp' && (
          <Card>
            <h3>{t('enter_otp')}</h3>
            <p className="hint">{t('demo_otp_note')}</p>
            <Field label="OTP">
              <input inputMode="numeric" maxLength={4} value={otp} onChange={(e) => setOtp(e.target.value)} />
            </Field>
            {err && <p className="error">{err}</p>}
            <button
              className="btn block"
              onClick={() => {
                if (otp !== '1234') return setErr(t('err_otp'))
                const existing = s.users.find((u) => u.phone === phone)
                if (existing) login(existing.id)
                else setStep('profile')
              }}
            >
              {t('verify')}
            </button>
            <button className="link-btn" onClick={() => setStep('start')}>
              ← {t('back')}
            </button>
          </Card>
        )}

        <h3 className="section-title">{t('demo_accounts')}</h3>
        <p className="hint">{t('demo_accounts_note')}</p>
        {byRole.map(([role, users]) => (
          <div key={role} className="demo-group">
            <div className="demo-role">{t('role_' + role)}</div>
            <div className="demo-list">
              {users.map((u) => (
                <button key={u.id} className="demo-user" onClick={() => login(u.id)}>
                  <b>{userName(u.id)}</b>
                  <span>{village(u.village)}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function ProfileForm({ phone = '', edit }) {
  const { t, s } = useT()
  const nav = useNav()
  const cur = edit ? s.users.find((u) => u.id === s.session.userId) : null
  const [f, setF] = useState(
    cur || { name: '', phone, roles: ['farmer'], village: s.villages[0].id, lang: s.session.lang },
  )
  const [err, setErr] = useState('')
  const v = s.villages.find((x) => x.id === f.village)
  const toggleRole = (r) => setF((x) => ({ ...x, roles: x.roles.includes(r) ? x.roles.filter((y) => y !== r) : [...x.roles, r] }))
  const body = (
    <div className="content">
      <Card>
        <Field label={t('name')}>
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label={t('phone')}>
          <input inputMode="numeric" value={f.phone} maxLength={10} onChange={(e) => setF({ ...f, phone: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <div className="field">
          <span className="field-label">{t('your_roles')}</span>
          <div className="role-grid">
            {ROLES.filter((r) => r !== 'admin').map((r) => (
              <button type="button" key={r} className={'role-chip' + (f.roles.includes(r) ? ' on' : '')} onClick={() => toggleRole(r)}>
                {t('role_' + r)}
              </button>
            ))}
          </div>
        </div>
        <Field label={t('village')}>
          <VillageSelect value={f.village} onChange={(e) => setF({ ...f, village: e.target.value })} />
        </Field>
        <p className="hint">
          {t('block')}: {v?.block} · {t('district')}: {v?.district}
        </p>
        <Field label={t('pref_lang')}>
          <select value={f.lang} onChange={(e) => setF({ ...f, lang: e.target.value })}>
            <option value="en">English</option>
            <option value="ta">தமிழ்</option>
          </select>
        </Field>
        {err && <p className="error">{err}</p>}
        <button
          className="btn block"
          onClick={() => {
            if (!f.name.trim() || f.phone.length !== 10 || !f.roles.length) return setErr(t('err_profile'))
            if (edit) {
              updateProfile({ name: f.name, phone: f.phone, roles: f.roles, village: f.village, lang: f.lang })
              setLang(f.lang)
              nav.back()
            } else {
              register(f)
            }
          }}
        >
          {edit ? t('save') : t('create_account')}
        </button>
        {!edit && <p className="hint">{t('provider_verify_note')}</p>}
      </Card>
    </div>
  )
  if (edit) return <Page title={t('edit_profile')}>{body}</Page>
  return (
    <div className="welcome">
      <div className="hero small">
        <h1>{t('profile_setup')}</h1>
      </div>
      {body}
    </div>
  )
}
