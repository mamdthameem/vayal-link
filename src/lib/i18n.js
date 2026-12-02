import { useStore } from './store'
import { DICT } from './dict'
import { HI } from './dict_hi'
import { ML } from './dict_ml'
import { KN } from './dict_kn'

export const LANGS = [
  ['en', 'English'],
  ['ta', 'தமிழ்'],
  ['ml', 'മലയാളം'],
  ['hi', 'हिन्दी'],
  ['kn', 'ಕನ್ನಡ'],
]
const EXTRA = { hi: HI, ml: ML, kn: KN }

export function translate(lang, key, p = {}) {
  let s = (lang === 'ta' ? DICT[key]?.[1] : EXTRA[lang]?.[key]) ?? DICT[key]?.[0] ?? key
  for (const k of Object.keys(p)) s = s.replaceAll(`{${k}}`, p[k])
  return s
}

// Hook giving the translator plus helpers for data labels in the current language
export function useT() {
  const s = useStore()
  const lang = s.session.lang
  const t = (key, p) => translate(lang, key, p)
  const lbl = (item) => (item ? item[lang] || item.en || item.name : '')
  const villageName = (v) => (v ? v[lang] || v.name : '-')
  const village = (id) => villageName(s.villages.find((x) => x.id === id))
  const userName = (id) => {
    const u = s.users.find((x) => x.id === id)
    return u ? (lang === 'ta' ? u.nameTa || u.name : u.name) : '-'
  }
  const typeName = (cat, id) => (id ? lbl(s.masters.types[cat]?.find((x) => x.id === id)) || id : t('any_type'))
  const crop = (id) => lbl(s.masters.crops.find((x) => x.id === id)) || id || '-'
  const material = (id) => lbl(s.masters.materials.find((x) => x.id === id)) || id
  return { t, lang, lbl, village, villageName, userName, typeName, crop, material, s }
}
