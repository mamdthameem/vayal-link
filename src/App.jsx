import { useCallback, useEffect, useMemo, useState } from 'react'
import { useT } from './lib/i18n'
import { NavCtx } from './components/ui'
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

const SCREENS = {
  home: Home, harvest: Harvest, pool: Pool, rescue: Rescue, calendar: Calendar, map: MapScreen, loop: Loop,
  provider: Provider, admin: Admin, search: ServiceSearch, request: RequestView, activity: Activity, alerts: Alerts,
  profile: Profile, editProfile: () => <ProfileForm edit />,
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

  // Android hardware back button (Capacitor) and browser back
  const onBack = useCallback(() => {
    let handled = false
    setStack((st) => {
      if (st.length > 1) {
        handled = true
        return st.slice(0, -1)
      }
      return st
    })
    return handled
  }, [])
  useEffect(() => {
    let remove
    import('@capacitor/app')
      .then(({ App: CapApp }) =>
        CapApp.addListener('backButton', () => {
          if (!onBack()) CapApp.minimizeApp()
        }),
      )
      .then((h) => (remove = h))
      .catch(() => {})
    return () => remove?.remove?.()
  }, [onBack])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [top])

  const user = s.users.find((u) => u.id === s.session.userId)
  useEffect(() => {
    document.documentElement.lang = s.session.lang
  }, [s.session.lang])

  if (!user) return <Welcome />

  const Screen = SCREENS[top.screen] || Home
  const tabRoot = TABS.find(([k]) => k === stack[0].screen)?.[0]
  return (
    <NavCtx.Provider value={nav}>
      <div className="app">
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
