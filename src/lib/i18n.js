import { useStore } from './store'
import { DICT } from './dict'

export function translate(lang, key, p = {}) {
  let s = DICT[key]?.[lang === 'ta' ? 1 : 0] ?? DICT[key]?.[0] ?? key
  for (const k of Object.keys(p)) s = s.replaceAll(`{${k}}`, p[k])
  return s
}

// Hook giving the translator plus helpers for data labels in the current language
export function useT() {
  const s = useStore()
  const lang = s.session.lang
  const t = (key, p) => translate(lang, key, p)
  const lbl = (item) => (item ? (lang === 'ta' ? item.ta || item.en || item.name : item.en || item.name) : '')
  const village = (id) => {
    const v = s.villages.find((x) => x.id === id)
    return v ? (lang === 'ta' ? v.ta || v.name : v.name) : '-'
  }
  const userName = (id) => {
    const u = s.users.find((x) => x.id === id)
    return u ? (lang === 'ta' ? u.nameTa || u.name : u.name) : '-'
  }
  const typeName = (cat, id) => (id ? lbl(s.masters.types[cat]?.find((x) => x.id === id)) || id : t('any_type'))
  const crop = (id) => lbl(s.masters.crops.find((x) => x.id === id)) || id || '-'
  const material = (id) => lbl(s.masters.materials.find((x) => x.id === id)) || id
  return { t, lang, lbl, village, userName, typeName, crop, material, s }
}
