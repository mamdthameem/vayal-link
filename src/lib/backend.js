// ---------------------------------------------------------------------------
// Online backend. Every record (user, listing, booking, ...) is one row in the
// Supabase table `vl_records (coll, id, data)`. Phones keep a local copy for
// offline use and receive other phones' changes live via Supabase Realtime.
//
// To switch servers, change SUPABASE_URL / SUPABASE_ANON_KEY below (or set
// VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY at build time). Leaving them
// empty runs the app fully offline on one phone, like the first demo.
// ---------------------------------------------------------------------------
import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://vfphpupwpfhzlolxpvan.supabase.co'
// Publishable (public) key: safe to ship in the app; access is limited by the table's RLS policy.
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_BlKZkeEyiXD_B57cOmkIvA_AzVpJNDr'
// Test-only: a small local server that mimics the same API (scripts/mock-backend.cjs).
const MOCK_URL = import.meta.env.VITE_MOCK_BACKEND || ''

const TABLE = 'vl_records'
const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n))

function supabaseBackend() {
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const check = ({ data, error }) => {
    if (error) throw new Error(error.message)
    return data
  }
  return {
    async fetchAll() {
      const out = []
      for (let from = 0; ; from += 1000) {
        const rows = check(await sb.from(TABLE).select('coll,id,data').order('coll').order('id').range(from, from + 999))
        out.push(...rows)
        if (rows.length < 1000) return out
      }
    },
    async fetchOne(coll, id) {
      const rows = check(await sb.from(TABLE).select('coll,id,data').eq('coll', coll).eq('id', id))
      return rows[0] || null
    },
    async upsert(rows) {
      const now = new Date().toISOString()
      for (const part of chunk(rows, 200)) check(await sb.from(TABLE).upsert(part.map((r) => ({ ...r, updated_at: now }))))
    },
    async remove(keys) {
      const byColl = {}
      keys.forEach(({ coll, id }) => (byColl[coll] ||= []).push(id))
      for (const [coll, ids] of Object.entries(byColl)) for (const part of chunk(ids, 200)) check(await sb.from(TABLE).delete().eq('coll', coll).in('id', part))
    },
    async removeAll() {
      check(await sb.from(TABLE).delete().neq('coll', '__none__'))
    },
    async ask(body) {
      const { data, error } = await sb.functions.invoke('vayal-assistant', { body })
      if (error) throw new Error(error.message || 'assistant error')
      return data
    },
    subscribe(onChange, onStatus) {
      const ch = sb
        .channel('vl_records_live')
        .on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, (p) => onChange(p.eventType, p.new, p.old))
        .subscribe((status) => onStatus(status === 'SUBSCRIBED' ? 'up' : status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' ? 'down' : 'connecting'))
      return () => sb.removeChannel(ch)
    },
  }
}

function mockBackend() {
  const req = async (path, body) => {
    const r = await fetch(MOCK_URL + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {})
    if (!r.ok) throw new Error('mock ' + r.status)
    return r.json()
  }
  return {
    fetchAll: () => req('/all'),
    fetchOne: (coll, id) => req('/one?coll=' + encodeURIComponent(coll) + '&id=' + encodeURIComponent(id)),
    upsert: (rows) => req('/upsert', rows),
    remove: (keys) => req('/remove', keys),
    removeAll: () => req('/removeAll', {}),
    ask: (body) => req('/assistant', body),
    subscribe(onChange, onStatus) {
      const es = new EventSource(MOCK_URL + '/events')
      es.onopen = () => onStatus('up')
      es.onerror = () => onStatus('down')
      es.onmessage = (e) => {
        const m = JSON.parse(e.data)
        onChange(m.type, m.new, m.old)
      }
      return () => es.close()
    },
  }
}

export const backend = MOCK_URL ? mockBackend() : SUPABASE_URL && SUPABASE_ANON_KEY ? supabaseBackend() : null
