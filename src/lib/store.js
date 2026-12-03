import { useSyncExternalStore } from 'react'
import { buildSeed } from './seed'
import { uid, todayISO } from './util'
import { estimateCost } from './config'
import { backend } from './backend'

// ---------------------------------------------------------------------------
// Data store. All reads/writes go through this file. The data is kept on the
// phone (localStorage) and, when a backend is configured (see backend.js),
// shared live with every other phone: each record is one server row; local
// changes are pushed as row diffs and other phones' changes arrive in real time.
// The logged-in session (who is using this phone) always stays on the phone.
// ---------------------------------------------------------------------------

const KEY = backend ? 'vayal_link_online_v1' : 'vayal_link_data_v2'
const SYNC_KEY = 'vayal_link_synced_v1' // last server state this phone saw
const SESSION_KEY = 'vayal_link_session_v1'

function safeLoad(key) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
function safeSave(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val))
    return true
  } catch {
    return false
  }
}

let synced = backend ? safeLoad(SYNC_KEY) : null // { 'coll/id': json } or null if never synced
let data = (backend ? synced && safeLoad(KEY) : safeLoad(KEY)) || buildSeed()
let session = safeLoad(SESSION_KEY) || { userId: null, lang: 'en' }
// sync.status: 'local' (no server configured) | 'loading' | 'online' | 'offline'
let sync = { status: backend ? 'loading' : 'local', ready: !backend || !!synced }
let snapshot = { ...data, session, sync }
const listeners = new Set()

function emit() {
  snapshot = { ...data, session, sync }
  listeners.forEach((l) => l())
}
function saveLocal() {
  if (!safeSave(KEY, data)) console.warn('Storage full: data kept in memory only')
  if (synced) safeSave(SYNC_KEY, synced)
  safeSave(SESSION_KEY, session)
}
function commit() {
  saveLocal()
  emit()
  scheduleFlush()
}

// ---- record <-> row mapping ----
const COLLS = ['villages', 'users', 'listings', 'requests', 'bookings', 'plans', 'groups', 'residues', 'buyerReqs', 'offers', 'notifications', 'reports', 'audit']
const META = ['masters', 'version', 'seededAt']
const NEWEST_FIRST = ['notifications', 'audit']
function toMap(d) {
  const m = {}
  COLLS.forEach((c) => (d[c] || []).forEach((r) => (m[c + '/' + r.id] = JSON.stringify(r))))
  META.forEach((k) => d[k] !== undefined && (m['meta/' + k] = JSON.stringify({ id: k, value: d[k] })))
  return m
}
function fromMap(m) {
  const d = Object.fromEntries(COLLS.map((c) => [c, []]))
  Object.entries(m).forEach(([k, json]) => {
    const i = k.indexOf('/')
    const coll = k.slice(0, i)
    const rec = JSON.parse(json)
    if (coll === 'meta') d[rec.id] = rec.value
    else if (d[coll]) d[coll].push(rec)
  })
  NEWEST_FIRST.forEach((c) => d[c].sort((a, b) => b.ts - a.ts))
  if (!d.masters) d.masters = buildSeed().masters
  return d
}
const splitKey = (k) => {
  const i = k.indexOf('/')
  return { coll: k.slice(0, i), id: k.slice(i + 1) }
}

// ---- push local changes ----
let flushing = false
let again = false
let retryTimer = null
function scheduleFlush() {
  if (!backend || !synced) return
  if (flushing) {
    again = true
    return
  }
  flushing = true
  Promise.resolve()
    .then(flush)
    .catch((e) => {
      console.warn('Sync failed, will retry', e)
      setStatus('offline')
      clearTimeout(retryTimer)
      retryTimer = setTimeout(scheduleFlush, 8000)
    })
    .finally(() => {
      flushing = false
      if (again) {
        again = false
        scheduleFlush()
      }
    })
}
async function flush() {
  const local = toMap(data)
  const up = Object.keys(local).filter((k) => local[k] !== synced[k])
  const del = Object.keys(synced).filter((k) => !(k in local))
  if (!up.length && !del.length) return
  if (up.length) await backend.upsert(up.map((k) => ({ ...splitKey(k), data: JSON.parse(local[k]) })))
  if (del.length) await backend.remove(del.map(splitKey))
  up.forEach((k) => (synced[k] = local[k]))
  del.forEach((k) => delete synced[k])
  safeSave(SYNC_KEY, synced)
  if (sync.status !== 'online' && liveUp) setStatus('online')
}

// ---- pull: full load (start, reconnect, app resume) ----
let loading = null
function load() {
  if (!backend) return Promise.resolve()
  return (loading ||= (async () => {
    try {
      const rows = await backend.fetchAll()
      if (!rows.length) {
        // Empty server: this phone sets up the shared demo data.
        const seed = buildSeed()
        const m = toMap(seed)
        await backend.upsert(Object.keys(m).map((k) => ({ ...splitKey(k), data: JSON.parse(m[k]) })))
        synced = m
        data = seed
      } else {
        const server = {}
        rows.forEach((r) => (server[r.coll + '/' + r.id] = JSON.stringify(r.data)))
        const merged = { ...server }
        if (synced) {
          // Keep changes this phone made while offline; take everything else from the server.
          const local = toMap(data)
          Object.keys(local).forEach((k) => local[k] !== synced[k] && (merged[k] = local[k]))
          Object.keys(synced).forEach((k) => !(k in local) && delete merged[k])
        }
        synced = server
        data = fromMap(merged)
      }
      fixLegacy()
      sync = { ...sync, ready: true }
      if (session.userId && !data.users.some((u) => u.id === session.userId)) session = { ...session, userId: null }
      setStatus(liveUp ? 'online' : 'offline')
      saveLocal()
      emit()
      scheduleFlush()
    } catch (e) {
      console.warn('Could not reach server', e)
      setStatus('offline')
    } finally {
      loading = null
    }
  })())
}

// ---- live changes from other phones ----
let liveUp = false
function setStatus(status) {
  if (sync.status === status) return
  sync = { ...sync, status }
  emit()
}
const refetching = new Set()
let queue = []
let queueTimer = null
function applyRemote(type, row, old) {
  queue.push([type, row, old])
  if (!queueTimer) queueTimer = setTimeout(processQueue, 60)
}
function processQueue() {
  queueTimer = null
  const batch = queue
  queue = []
  if (!synced || !batch.length) return
  const local = toMap(data)
  let changed = false
  for (const [type, row, old] of batch) {
    const r = type === 'DELETE' ? old : row
    if (!r?.coll || !r?.id) continue
    const k = r.coll + '/' + r.id
    if (type !== 'DELETE' && row.data === undefined) {
      // Payload too large for realtime: fetch the row itself.
      if (!refetching.has(k)) {
        refetching.add(k)
        backend
          .fetchOne(r.coll, r.id)
          .then((full) => full && applyRemote('UPDATE', full))
          .catch(() => {})
          .finally(() => refetching.delete(k))
      }
      continue
    }
    const dirty = local[k] !== synced[k] // changed on this phone and not pushed yet: ours wins
    const json = type === 'DELETE' ? undefined : JSON.stringify(row.data)
    if (json === undefined) delete synced[k]
    else synced[k] = json
    if (dirty) continue
    if (json === undefined) delete local[k]
    else local[k] = json
    changed = true
  }
  if (!changed) return safeSave(SYNC_KEY, synced)
  data = fromMap(local)
  if (session.userId && !data.users.some((u) => u.id === session.userId)) session = { ...session, userId: null }
  saveLocal()
  emit()
}

if (backend) {
  backend.subscribe(applyRemote, (st) => {
    const wasUp = liveUp
    liveUp = st === 'up'
    if (liveUp && !wasUp) load() // (re)connected: catch up on anything missed
    else if (!liveUp && sync.ready) setStatus('offline')
  })
  load()
  if (typeof document !== 'undefined')
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && load())
  if (typeof window !== 'undefined') window.addEventListener('online', () => load())
}
// Early demo data used placeholder district/block names; the pilot villages are in Tiruvannamalai block.
function fixLegacy() {
  if (!data.villages.some((v) => v.district === 'Pilot District' || v.block === 'Pilot Block')) return
  data.villages = data.villages.map((v) =>
    v.district === 'Pilot District' || v.block === 'Pilot Block'
      ? { ...v, district: v.district === 'Pilot District' ? 'Tiruvannamalai' : v.district, block: v.block === 'Pilot Block' ? 'Tiruvannamalai' : v.block }
      : v,
  )
}
if (!backend || synced) fixLegacy()
export const retrySync = () => load()

export function useStore() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => snapshot,
  )
}
export const getState = () => snapshot

const me = () => session.userId
function log(action, entity, id) {
  data.audit = [{ ts: Date.now(), userId: me(), action, entity, id }, ...data.audit].slice(0, 500)
}
function notify(userId, key, params = {}, link = null) {
  if (!userId || userId === me()) return
  data.notifications = [
    { id: uid('n'), userId, key, params, link, read: false, ts: Date.now() },
    ...data.notifications,
  ].slice(0, 300)
}
const upd = (coll, id, fn) => {
  data[coll] = data[coll].map((x) => (x.id === id ? { ...x, ...fn(x) } : x))
}
const find = (coll, id) => data[coll].find((x) => x.id === id)
const nameOf = (userId) => find('users', userId)?.name || ''

// ---------------- session / profile ----------------
export function login(userId) {
  session = { ...session, userId }
  const u = find('users', userId)
  if (u?.lang) session.lang = u.lang
  commit()
}
export function logout() {
  session = { ...session, userId: null }
  commit()
}
export function setLang(lang) {
  session = { ...session, lang }
  if (me()) upd('users', me(), () => ({ lang }))
  commit()
}
export function register(profile) {
  const id = uid('u')
  data.users = [...data.users, { id, verified: profile.roles.some((r) => r !== 'farmer' && r !== 'buyer') ? false : true, status: 'active', demo: false, createdAt: Date.now(), ...profile }]
  session = { userId: id, lang: profile.lang || session.lang }
  log('register', 'user', id)
  commit()
  return id
}
export function updateProfile(changes) {
  upd('users', me(), () => changes)
  log('update_profile', 'user', me())
  commit()
}

// ---------------- resource listings ----------------
export function saveListing(listing) {
  if (listing.id) {
    upd('listings', listing.id, () => listing)
    log('edit', 'listing', listing.id)
  } else {
    const u = find('users', me())
    const id = uid('l')
    data.listings = [
      ...data.listings,
      { ...listing, id, providerId: me(), status: u?.verified ? 'active' : 'pending', verified: !!u?.verified, demo: false, createdAt: Date.now() },
    ]
    log('create', 'listing', id)
  }
  commit()
}
export function setListingStatus(id, status) {
  upd('listings', id, () => ({ status }))
  log('status:' + status, 'listing', id)
  commit()
}
export function toggleDate(listingId, date) {
  upd('listings', listingId, (l) => ({
    availableDates: l.availableDates.includes(date) ? l.availableDates.filter((x) => x !== date) : [...l.availableDates, date].sort(),
  }))
  log('availability', 'listing', listingId)
  const affected = data.bookings.filter((b) => b.listingId === listingId && b.date === date && ['accepted', 'requested'].includes(b.status))
  affected.forEach((b) => b.farmerIds.forEach((f) => notify(f, 'n_avail_change', { date }, { screen: 'activity' })))
  commit()
}

// ---------------- service requests & bookings ----------------
export function createRequest(req) {
  const id = uid('r')
  data.requests = [...data.requests, { status: 'open', maxDistance: 15, poolOk: false, ...req, id, requesterId: me(), createdAt: Date.now() }]
  log('create', 'request', id)
  commit()
  return id
}
export function cancelRequest(id) {
  upd('requests', id, () => ({ status: 'cancelled' }))
  data.bookings.forEach((b) => {
    if (b.requestIds.includes(id) && ['requested', 'accepted'].includes(b.status) && b.requestIds.length === 1) {
      upd('bookings', b.id, () => ({ status: 'cancelled' }))
      notify(b.providerId, 'n_booking_cancelled', { name: nameOf(me()) }, { screen: 'provider' })
    }
  })
  data.groups.forEach((g) => {
    const m = g.members.find((x) => x.requestId === id)
    if (m && !['cancelled', 'completed'].includes(g.status)) respondGroupInternal(g.id, m.userId, false)
  })
  log('cancel', 'request', id)
  commit()
}

export function bookedQty(listingId, date, excludeId) {
  return data.bookings
    .filter((b) => b.listingId === listingId && b.date === date && b.id !== excludeId && ['accepted', 'in_progress'].includes(b.status))
    .reduce((s, b) => s + Number(b.qty || 0), 0)
}

export function sendBooking({ requestIds, listingId, date, qty, groupId, offerId, urgent }) {
  const l = find('listings', listingId)
  const reqs = requestIds.map((r) => find('requests', r)).filter(Boolean)
  const id = uid('b')
  const farmerIds = [...new Set(reqs.map((r) => r.requesterId))]
  data.bookings = [
    ...data.bookings,
    { id, requestIds, listingId, providerId: l.providerId, farmerIds, date, qty, rate: l.rate, estCost: estimateCost(l, qty), status: 'requested', groupId: groupId || null, offerId: offerId || null, urgent: !!urgent, createdAt: Date.now(), createdBy: me() },
  ]
  notify(l.providerId, urgent ? 'n_rescue_request' : 'n_booking_request', { name: groupId ? 'Pooling group' : nameOf(me()), title: l.title, date }, { screen: 'provider' })
  log('create', 'booking', id)
  commit()
  return id
}

// returns an error key or null
export function respondBooking(id, accept) {
  const b = find('bookings', id)
  const l = find('listings', b.listingId)
  if (accept) {
    if (!l.availableDates.includes(b.date)) return 'err_not_available_date'
    if (bookedQty(b.listingId, b.date, b.id) + Number(b.qty) > Number(l.capacity)) return 'err_capacity'
  }
  upd('bookings', id, () => ({ status: accept ? 'accepted' : 'rejected', respondedAt: Date.now() }))
  if (accept) b.requestIds.forEach((r) => upd('requests', r, () => ({ status: 'booked', bookingId: id })))
  b.farmerIds.forEach((f) => notify(f, accept ? 'n_booking_accepted' : 'n_booking_rejected', { name: nameOf(l.providerId), title: l.title, date: b.date }, { screen: 'activity' }))
  if (b.groupId) upd('groups', b.groupId, () => ({ status: accept ? 'confirmed' : 'provider_declined' }))
  if (b.offerId && accept) upd('offers', b.offerId, () => ({ status: 'transport' }))
  if (b.offerId) {
    const o = find('offers', b.offerId)
    notify(o.buyerId, accept ? 'n_booking_accepted' : 'n_booking_rejected', { name: nameOf(l.providerId), title: l.title, date: b.date }, { screen: 'loop' })
    o.items.filter((i) => i.status === 'accepted').forEach((i) => notify(i.sellerId, 'n_collection_update', { status: accept ? 'transport' : 'accepted' }, { screen: 'loop' }))
  }
  log(accept ? 'accept' : 'reject', 'booking', id)
  commit()
  return null
}
export function setBookingStatus(id, status) {
  const b = find('bookings', id)
  upd('bookings', id, () => ({ status }))
  if (status === 'completed') b.requestIds.forEach((r) => upd('requests', r, () => ({ status: 'completed' })))
  if (status === 'cancelled') b.requestIds.forEach((r) => upd('requests', r, (x) => ({ status: x.status === 'booked' ? 'open' : x.status })))
  if (status === 'completed' && b.groupId) upd('groups', b.groupId, () => ({ status: 'completed' }))
  if (status === 'cancelled' && b.groupId) upd('groups', b.groupId, () => ({ status: 'cancelled' }))
  const others = [b.providerId, ...b.farmerIds].filter((x) => x !== me())
  others.forEach((u) => notify(u, 'n_booking_status', { status, date: b.date }, { screen: u === b.providerId ? 'provider' : 'activity' }))
  log('status:' + status, 'booking', id)
  commit()
}

// ---------------- harvest plans ----------------
export function savePlan(plan, post) {
  const id = plan.id || uid('hp')
  let stages = plan.stages
  if (post) {
    stages = plan.stages.map((s) =>
      s.requestId
        ? s
        : {
            ...s,
            requestId: (() => {
              const rid = uid('r')
              data.requests = [...data.requests, { id: rid, requesterId: me(), module: 'harvest', planId: id, category: s.category, type: s.type, crop: plan.crop, qty: s.qty, date: s.date, village: plan.village, status: 'open', poolOk: !!plan.poolOk && ['machinery', 'transport'].includes(s.category), maxDistance: 15, createdAt: Date.now() }]
              return rid
            })(),
          },
    )
  }
  const rec = { ...plan, id, stages, farmerId: me(), status: post ? 'posted' : 'draft', updatedAt: Date.now() }
  data.plans = plan.id ? data.plans.map((p) => (p.id === id ? rec : p)) : [...data.plans, { ...rec, createdAt: Date.now() }]
  log(post ? 'post' : 'draft', 'plan', id)
  commit()
  return id
}
export function cancelPlan(id) {
  const p = find('plans', id)
  upd('plans', id, () => ({ status: 'cancelled' }))
  commit()
  p.stages.forEach((s) => s.requestId && cancelRequest(s.requestId))
}

// ---------------- pooling groups ----------------
export function proposeGroup({ requestIds, listingId, date, category, type, crop }) {
  const l = find('listings', listingId)
  const members = requestIds.map((rid) => {
    const r = find('requests', rid)
    return { userId: r.requesterId, requestId: rid, qty: Number(r.qty), status: r.requesterId === me() ? 'accepted' : 'invited' }
  })
  const id = uid('g')
  data.groups = [...data.groups, { id, category, type, crop, date, listingId, providerId: l.providerId, members, status: 'forming', createdBy: me(), createdAt: Date.now() }]
  members.forEach((m) => notify(m.userId, 'n_pool_invite', { name: nameOf(me()), date }, { screen: 'pool' }))
  log('create', 'group', id)
  commit()
  return id
}
function respondGroupInternal(groupId, userId, accept) {
  const g = find('groups', groupId)
  const members = g.members.map((m) => (m.userId === userId ? { ...m, status: accept ? 'accepted' : 'declined' } : m))
  const pending = members.filter((m) => m.status === 'invited').length
  const accepted = members.filter((m) => m.status === 'accepted')
  let status = g.status
  upd('groups', groupId, () => ({ members }))
  members.filter((m) => m.userId !== userId).forEach((m) => notify(m.userId, accept ? 'n_pool_joined' : 'n_pool_declined', { name: nameOf(userId) }, { screen: 'pool' }))
  if (pending === 0) {
    if (accepted.length >= 2) {
      status = 'requested'
      const qty = accepted.reduce((s, m) => s + m.qty, 0)
      upd('groups', groupId, () => ({ status }))
      const bid = sendBooking({ requestIds: accepted.map((m) => m.requestId), listingId: g.listingId, date: g.date, qty, groupId })
      upd('groups', groupId, () => ({ bookingId: bid }))
      accepted.forEach((m) => notify(m.userId, 'n_pool_confirmed', {}, { screen: 'pool' }))
    } else {
      upd('groups', groupId, () => ({ status: 'cancelled' }))
      accepted.forEach((m) => notify(m.userId, 'n_pool_cancelled', {}, { screen: 'pool' }))
    }
  }
}
export function respondGroup(groupId, accept) {
  respondGroupInternal(groupId, me(), accept)
  log(accept ? 'accept' : 'decline', 'group', groupId)
  commit()
}

// ---------------- VAYAL LOOP ----------------
export function saveResidue(r) {
  if (r.id) {
    upd('residues', r.id, () => r)
    log('edit', 'residue', r.id)
  } else {
    const id = uid('rs')
    data.residues = [...data.residues, { reserved: 0, status: 'active', ...r, id, sellerId: me(), demo: false, createdAt: Date.now() }]
    log('create', 'residue', id)
    // tell buyers with open requirements for the same material
    data.buyerReqs.filter((b) => b.status === 'open' && b.material === r.material).forEach((b) => notify(b.buyerId, 'n_new_residue', { material: r.material }, { screen: 'loop' }))
  }
  commit()
}
export function setResidueStatus(id, status) {
  upd('residues', id, () => ({ status }))
  log('status:' + status, 'residue', id)
  commit()
}
export function saveBuyerReq(b) {
  if (b.id) {
    upd('buyerReqs', b.id, () => b)
  } else {
    const id = uid('br')
    data.buyerReqs = [...data.buyerReqs, { status: 'open', ...b, id, buyerId: me(), demo: false, createdAt: Date.now() }]
    log('create', 'buyerReq', id)
    data.residues.filter((r) => r.status === 'active' && r.material === b.material).forEach((r) => notify(r.sellerId, 'n_new_buyer', { material: b.material }, { screen: 'loop' }))
    commit()
    return id
  }
  commit()
}
export function setBuyerReqStatus(id, status) {
  upd('buyerReqs', id, () => ({ status }))
  commit()
}
export function createOffer(buyerReqId, items) {
  const br = find('buyerReqs', buyerReqId)
  const id = uid('o')
  const its = items.map((i) => {
    const r = find('residues', i.residueId)
    return { residueId: i.residueId, sellerId: r.sellerId, qty: Number(i.qty), price: Number(i.price ?? r.price), status: 'pending' }
  })
  data.offers = [...data.offers, { id, buyerReqId, buyerId: br.buyerId, material: br.material, items: its, status: 'proposed', createdAt: Date.now() }]
  its.forEach((i) => notify(i.sellerId, 'n_offer', { name: nameOf(br.buyerId), qty: i.qty }, { screen: 'loop' }))
  log('create', 'offer', id)
  commit()
  return id
}
export function respondOfferItem(offerId, residueId, accept) {
  const o = find('offers', offerId)
  const items = o.items.map((i) => (i.residueId === residueId ? { ...i, status: accept ? 'accepted' : 'declined' } : i))
  if (accept) {
    const it = items.find((i) => i.residueId === residueId)
    upd('residues', residueId, (r) => ({ reserved: Number(r.reserved || 0) + it.qty }))
  }
  const pending = items.filter((i) => i.status === 'pending').length
  const acc = items.filter((i) => i.status === 'accepted').length
  let status = o.status
  if (pending === 0) status = acc > 0 ? 'accepted' : 'cancelled'
  upd('offers', offerId, () => ({ items, status }))
  notify(o.buyerId, accept ? 'n_offer_accepted' : 'n_offer_declined', { name: nameOf(me()) }, { screen: 'loop' })
  log(accept ? 'accept' : 'decline', 'offer', offerId)
  commit()
}
export function setOfferStatus(offerId, status) {
  const o = find('offers', offerId)
  upd('offers', offerId, () => ({ status }))
  const acc = o.items.filter((i) => i.status === 'accepted')
  if (status === 'cancelled') acc.forEach((i) => upd('residues', i.residueId, (r) => ({ reserved: Math.max(0, Number(r.reserved || 0) - i.qty) })))
  if (status === 'completed') {
    acc.forEach((i) =>
      upd('residues', i.residueId, (r) => {
        const qty = Math.max(0, Number(r.qty) - i.qty)
        return { qty, reserved: Math.max(0, Number(r.reserved || 0) - i.qty), status: qty <= 0 ? 'sold' : r.status }
      }),
    )
    const total = acc.reduce((s, i) => s + i.qty, 0)
    upd('buyerReqs', o.buyerReqId, (b) => {
      const fulfilled = Number(b.fulfilled || 0) + total
      return { fulfilled, status: fulfilled >= Number(b.qty) ? 'fulfilled' : b.status }
    })
  }
  ;[o.buyerId, ...acc.map((i) => i.sellerId)].forEach((u) => notify(u, 'n_collection_update', { status }, { screen: 'loop' }))
  log('status:' + status, 'offer', offerId)
  commit()
}
export function requestOfferTransport(offerId, listingId, date) {
  const o = find('offers', offerId)
  const acc = o.items.filter((i) => i.status === 'accepted')
  const qty = acc.reduce((s, i) => s + i.qty, 0)
  const firstVillage = find('residues', acc[0].residueId)?.village
  const rid = uid('r')
  data.requests = [...data.requests, { id: rid, requesterId: me(), module: 'loop', category: 'transport', type: '', qty, date, village: firstVillage, status: 'open', offerId, createdAt: Date.now(), pickupPoints: acc.map((i) => find('residues', i.residueId)?.village) }]
  const bid = sendBooking({ requestIds: [rid], listingId, date, qty, offerId })
  upd('offers', offerId, () => ({ transportBookingId: bid }))
  commit()
}
export function expressInterest(residueId) {
  const r = find('residues', residueId)
  notify(r.sellerId, 'n_buyer_interest', { name: nameOf(me()) }, { screen: 'loop' })
  log('interest', 'residue', residueId)
  commit()
}

export function sellerInterest(buyerReqId) {
  const b = find('buyerReqs', buyerReqId)
  notify(b.buyerId, 'n_seller_interest', { name: nameOf(me()) }, { screen: 'loop', params: { reqId: b.id } })
  log('interest', 'buyerReq', buyerReqId)
  commit()
}

// ---------------- reports, admin, notifications ----------------
export function report(targetType, targetId, reason) {
  data.reports = [...data.reports, { id: uid('rep'), reporterId: me(), targetType, targetId, reason, status: 'open', createdAt: Date.now() }]
  log('report', targetType, targetId)
  commit()
}
export function resolveReport(id, status) {
  upd('reports', id, () => ({ status }))
  commit()
}
export function setUser(id, changes) {
  upd('users', id, () => changes)
  if (changes.verified) data.listings.filter((l) => l.providerId === id && l.status === 'pending').forEach((l) => upd('listings', l.id, () => ({ status: 'active', verified: true })))
  if (changes.status === 'suspended') data.listings.filter((l) => l.providerId === id).forEach((l) => upd('listings', l.id, () => ({ status: 'suspended' })))
  log('admin:' + JSON.stringify(changes), 'user', id)
  commit()
}
export function adminListing(id, changes) {
  upd('listings', id, () => changes)
  const l = find('listings', id)
  notify(l.providerId, 'n_listing_review', { status: changes.status }, { screen: 'provider' })
  log('admin:' + JSON.stringify(changes), 'listing', id)
  commit()
}
export function adminResidue(id, changes) {
  upd('residues', id, () => changes)
  log('admin:' + JSON.stringify(changes), 'residue', id)
  commit()
}
export function addMaster(kind, item, category) {
  if (kind === 'village') data.villages = [...data.villages, { id: uid('v'), state: data.villages[0]?.state, district: data.villages[0]?.district, block: data.villages[0]?.block, ...item }]
  else if (kind === 'type') data.masters = { ...data.masters, types: { ...data.masters.types, [category]: [...data.masters.types[category], { id: uid('t'), ...item }] } }
  else data.masters = { ...data.masters, [kind]: [...data.masters[kind], { id: uid(kind.slice(0, 2)), ...item }] }
  log('admin:add', kind, item.en || item.name)
  commit()
}
export function removeMaster(kind, id, category) {
  if (kind === 'village') {
    // Only villages nobody uses can be removed, so no record loses its location.
    const used = ['users', 'listings', 'requests', 'plans', 'residues', 'buyerReqs'].some((c) => (data[c] || []).some((x) => x.village === id))
    if (used) return 'in_use'
    data.villages = data.villages.filter((v) => v.id !== id)
    log('admin:remove', 'village', id)
    commit()
    return null
  }
  if (kind === 'type') data.masters = { ...data.masters, types: { ...data.masters.types, [category]: data.masters.types[category].filter((x) => x.id !== id) } }
  else data.masters = { ...data.masters, [kind]: data.masters[kind].filter((x) => x.id !== id) }
  commit()
}
export function markAllRead() {
  data.notifications = data.notifications.map((n) => (n.userId === me() ? { ...n, read: true } : n))
  commit()
}
export function resetDemo() {
  data = buildSeed()
  session = { userId: null, lang: session.lang }
  commit() // online: pushes the fresh demo data and deletes everything else
}

// Village typed as free text: reuse a known one or create it, placed near the
// other villages of the same block/district so distance matching still works.
export function ensureVillage({ state, district, block, village, pos }) {
  const n = (x) => (x || '').trim().toLowerCase()
  const near = [['block', 'district', 'state'], ['district', 'state'], ['state'], []]
    .map((ks) => data.villages.filter((v) => ks.every((k) => n(v[k]) === n({ state, district, block }[k]))))
    .find((vs) => vs.length) || []
  const avg = (k, d) => (pos ? pos[k === 'lat' ? 0 : 1] : near.length ? near.reduce((a, v) => a + v[k], 0) / near.length : d)
  const id = uid('v')
  data.villages = [
    ...data.villages,
    { id, name: village, state: state.trim(), district: district.trim(), block: block.trim(), lat: +(avg('lat', 12.23) + (Math.random() - 0.5) * 0.02).toFixed(4), lng: +(avg('lng', 79.07) + (Math.random() - 0.5) * 0.02).toFixed(4) },
  ]
  log('create', 'village', id)
  commit()
  return id
}
export const isExpired = (r) => r.expiry && r.expiry < todayISO()
