import { useEffect, useMemo, useRef, useState } from 'react'
import { useT } from './lib/i18n'
import { NavCtx } from './components/ui'
import { retrySync } from './lib/store'
import { Welcome, ProfileForm } from './screens/Welcome'
import Home from './screens/Home'
import Harvest from './screens/Harvest'
import Pool from './screens/Pool'
import Rescue from './screens/Rescue'
import Calendar from './screens/Calendar'
import MapScreen from './screens/MapScreen'
import Loop from './screens/Loop'
import Provider from './screens/Provider'
import Admin from './screens/Admin'
import { ServiceSearch, RequestView } from './screens/Service'
import { Activity, Alerts, Profile } from './screens/Activity'
import Assistant from './screens/Assistant'

const SCREENS = {
  home: Home, harvest: Harvest, pool: Pool, rescue: Rescue, calendar: Calendar, map: MapScreen, loop: Loop,
  provider: Provider, admin: Admin, search: ServiceSearch, request: RequestView, activity: Activity, alerts: Alerts,
  profile: Profile, assistant: Assistant, editProfile: () => <ProfileForm edit />,
}
const TABS = [
  ['home', '🏠', 'nav_home'],
  ['activity', '📋', 'nav_activity'],
  ['map', '🗺️', 'nav_map'],
  ['alerts', '🔔', 'nav_alerts'],
  ['profile', '👤', 'nav_profile'],
]

export default function App() {
  const { t, s } = useT()
  const [stack, setStack] = useState([{ screen: 'home', params: {} }])
  const top = stack[stack.length - 1]

  const nav = useMemo(
    () => ({
      go: (screen, params = {}) => setStack((st) => [...st, { screen, params }]),
      replace: (screen, params = {}) => setStack((st) => [...st.slice(0, -1), { screen, params }]),
      back: () => setStack((st) => (st.length > 1 ? st.slice(0, -1) : st)),
      reset: (screen = 'home', params = {}) => setStack([{ screen, params }]),
    }),
    [],
  )

  // Android hardware back button: go to the previous screen like other apps.
  // Only exit when already on the Home screen with nothing to go back to.
  const stackRef = useRef(stack)
  stackRef.current = stack
  useEffect(() => {
    let handle
    let cancelled = false
    import('@capacitor/app')
      .then(({ App: CapApp }) =>
        CapApp.addListener('backButton', () => {
          // close an open picker / sheet first
          if (document.querySelector('[data-sheet-open]')) {
            window.dispatchEvent(new Event('vayal:close-sheet'))
            return
          }
          const st = stackRef.current
          if (st.length > 1) setStack(st.slice(0, -1))
          else if (st[0].screen !== 'home') setStack([{ screen: 'home', params: {} }])
          else CapApp.exitApp()
        }),
      )
      .then((h) => {
        if (cancelled) h?.remove?.()
        else handle = h
      })
      .catch(() => {})
    return () => {
      cancelled = true
      handle?.remove?.()
    }
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [top])

  const user = s.users.find((u) => u.id === s.session.userId)
  useEffect(() => {
    document.documentElement.lang = s.session.lang
  }, [s.session.lang])

  if (!s.sync.ready)
    return (
      <div className="welcome">
        <div className="hero">
          <div className="hero-logo">🌾</div>
          <h1>VAYAL LINK</h1>
          <p>{s.sync.status === 'offline' ? t('need_internet_first') : t('connecting')}</p>
          {s.sync.status === 'offline' && (
            <button className="btn" onClick={retrySync}>
              {t('retry')}
            </button>
          )}
        </div>
      </div>
    )
  if (!user) return <Welcome />

  const Screen = SCREENS[top.screen] || Home
  const tabRoot = TABS.find(([k]) => k === stack[0].screen)?.[0]
  return (
    <NavCtx.Provider value={nav}>
      <div className="app">
        {s.sync.status === 'offline' && <div className="offline-bar">📴 {t('offline_banner')}</div>}
        <Screen key={stack.length + top.screen + JSON.stringify(top.params)} params={top.params} />
        <nav className="bottom-nav">
          {TABS.map(([k, icon, label]) => {
            const n = k === 'alerts' ? s.notifications.filter((x) => x.userId === user.id && !x.read).length : 0
            return (
              <button key={k} className={tabRoot === k && stack.length === 1 ? 'on' : tabRoot === k ? 'on-dim' : ''} onClick={() => nav.reset(k)}>
                <span className="bn-icon">
                  {icon}
                  {n > 0 && <i className="dot">{n}</i>}
                </span>
                <span>{t(label)}</span>
              </button>
            )
          })}
        </nav>
      </div>
    </NavCtx.Provider>
  )
}
