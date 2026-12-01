import { km, dayDiff, todayISO, addDays } from './util'
import { estimateCost } from './config'

// ---------------------------------------------------------------------------
// Shared rule-based matching engine used by every module.
// Inputs: resource/material type, location, date, quantity, price, status.
// Every result carries "reasons" so the app can explain why it matched.
// ---------------------------------------------------------------------------

export const villageOf = (s, id) => s.villages.find((v) => v.id === id)

export function bookedQty(s, listingId, date) {
  return s.bookings
    .filter((b) => b.listingId === listingId && b.date === date && ['accepted', 'in_progress'].includes(b.status))
    .reduce((t, b) => t + Number(b.qty || 0), 0)
}

export function remainingCapacity(s, listing, date) {
  if (!listing.availableDates.includes(date)) return 0
  return Math.max(0, Number(listing.capacity) - bookedQty(s, listing.id, date))
}

function nextFreeDate(s, listing, from, qty) {
  for (let i = 0; i < 21; i++) {
    const d = addDays(from, i)
    if (remainingCapacity(s, listing, d) >= qty) return d
  }
  return null
}

/**
 * Find providers for a service request.
 * Returns { matches, alternatives }: matches are free on the requested date with enough capacity,
 * alternatives are compatible but busy on that date (shown with their next free date).
 */
export function matchServices(s, req, sort = 'distance') {
  const origin = villageOf(s, req.village)
  const qty = Number(req.qty || 0)
  const results = []
  for (const l of s.listings) {
    if (l.status !== 'active' || l.category !== req.category) continue
    if (req.type && l.type !== req.type) continue
    if (l.providerId === s.session.userId) continue
    const provider = s.users.find((u) => u.id === l.providerId)
    if (!provider || provider.status !== 'active') continue
    const distance = km(origin, villageOf(s, l.village))
    if (distance > Math.min(Number(l.radius || 99), Number(req.maxDistance || 99))) continue
    const remaining = remainingCapacity(s, l, req.date)
    const fits = remaining >= qty && qty > 0
    const reasons = [
      { key: 'why_type' },
      { key: 'why_km', p: { km: distance } },
    ]
    if (fits) reasons.push({ key: 'why_date', p: { date: req.date } })
    if (fits) reasons.push({ key: 'why_capacity', p: { n: remaining } })
    results.push({
      listing: l, provider, distance, remaining, fits,
      cost: estimateCost(l, qty), reasons,
      nextFree: fits ? req.date : nextFreeDate(s, l, req.date, qty),
    })
  }
  const sorter = {
    distance: (a, b) => a.distance - b.distance,
    price: (a, b) => a.cost - b.cost,
    availability: (a, b) => b.remaining - a.remaining,
  }[sort]
  results.sort(sorter)
  return { matches: results.filter((r) => r.fits), alternatives: results.filter((r) => !r.fits && r.nextFree) }
}

export function activeGroupFor(s, requestId) {
  return s.groups.find((g) => !['cancelled', 'completed', 'provider_declined'].includes(g.status) && g.members.some((m) => m.requestId === requestId && m.status !== 'declined'))
}

/**
 * Pooling suggestion for one farmer's request: nearby open requests for the same resource,
 * compatible dates (±2 days), within everyone's maximum distance, and a provider with capacity
 * for the combined quantity. Returns null when no useful group exists.
 */
export function suggestPool(s, req) {
  if (!['machinery', 'transport'].includes(req.category) || req.status !== 'open') return null
  if (activeGroupFor(s, req.id)) return null
  const origin = villageOf(s, req.village)
  let candidates = s.requests
    .filter((r) => r.id !== req.id && r.status === 'open' && r.poolOk && r.category === req.category && (r.type || '') === (req.type || ''))
    .filter((r) => r.requesterId !== req.requesterId && !activeGroupFor(s, r.id))
    .filter((r) => Math.abs(dayDiff(r.date, req.date)) <= 2)
    .map((r) => ({ r, d: km(origin, villageOf(s, r.village)) }))
    .filter(({ r, d }) => d <= Math.min(Number(r.maxDistance || 15), Number(req.maxDistance || 15)))
    .sort((a, b) => a.d - b.d)

  while (candidates.length > 0) {
    const members = [req, ...candidates.map((c) => c.r)]
    const total = members.reduce((t, r) => t + Number(r.qty), 0)
    const { matches } = matchServices(s, { ...req, qty: total }, 'price')
    const best = matches.filter((m) => !members.some((r) => r.requesterId === m.listing.providerId))[0]
    if (best) {
      const n = members.length
      const l = best.listing
      const shares = members.map((r) => {
        const q = Number(r.qty)
        let alone, pooled
        if (l.category === 'transport') {
          alone = estimateCost(l, q)
          pooled = (estimateCost(l, total) * q) / total
        } else {
          alone = q * l.rate + Number(l.visitFee || 0)
          pooled = q * l.rate + Number(l.visitFee || 0) / n
        }
        return { request: r, distance: km(origin, villageOf(s, r.village)), alone, pooled }
      })
      return { members, total, best, shares, date: req.date }
    }
    candidates = candidates.slice(0, -1) // drop the farthest and try again
  }
  return null
}

// ---------------- VAYAL LOOP ----------------
export const availableKg = (r) => Math.max(0, Number(r.qty) - Number(r.reserved || 0))

function materialCompatible(s, a, b) {
  if (a === b) return true
  return (s.masters.equivalents || []).some((pair) => pair.includes(a) && pair.includes(b))
}

/**
 * Residue listings for a buyer requirement, in the brief's order:
 * material → quantity → location → availability → condition → price.
 */
export function matchResidues(s, br) {
  const origin = villageOf(s, br.village)
  const today = todayISO()
  const out = []
  for (const r of s.residues) {
    if (r.status !== 'active' || r.sellerId === br.buyerId) continue
    if (r.expiry && r.expiry < today) continue
    if (!materialCompatible(s, r.material, br.material)) continue
    const avail = availableKg(r)
    if (avail <= 0) continue
    const distance = km(origin, villageOf(s, r.village))
    if (distance > Number(br.maxDistance || 99)) continue
    if (br.requiredBy && r.availableFrom > br.requiredBy) continue
    if (br.condition && br.condition !== 'any' && r.condition !== br.condition) continue
    const need = Math.max(0, Number(br.qty) - Number(br.fulfilled || 0))
    const full = avail >= need
    const inBudget = !br.budgetMax || Number(r.price) <= Number(br.budgetMax)
    const reasons = [
      { key: r.material === br.material ? 'why_material' : 'why_equivalent' },
      { key: 'why_km', p: { km: distance } },
      { key: 'why_ready', p: { date: r.availableFrom } },
      { key: 'why_condition', p: { c: r.condition } },
    ]
    if (inBudget) reasons.push({ key: 'why_budget' })
    out.push({ residue: r, avail, distance, full, inBudget, reasons })
  }
  out.sort((a, b) => a.distance - b.distance || a.residue.price - b.residue.price)
  return out
}

// Combine several small listings to meet a larger requirement (nearest first).
export function suggestAggregation(s, br) {
  const matches = matchResidues(s, br)
  let need = Math.max(0, Number(br.qty) - Number(br.fulfilled || 0))
  const items = []
  for (const m of matches) {
    if (need <= 0) break
    const take = Math.min(m.avail, need)
    items.push({ ...m, take })
    need -= take
  }
  const total = items.reduce((t, i) => t + i.take, 0)
  return { items, total, shortfall: Math.max(0, need), sellers: new Set(items.map((i) => i.residue.sellerId)).size }
}

export function buyersForResidue(s, r) {
  const origin = villageOf(s, r.village)
  return s.buyerReqs
    .filter((b) => b.status === 'open' && b.buyerId !== r.sellerId && materialCompatible(s, b.material, r.material))
    .map((b) => ({ br: b, distance: km(origin, villageOf(s, b.village)) }))
    .filter(({ br, distance }) => distance <= Number(br.maxDistance || 99) && (br.condition === 'any' || !br.condition || br.condition === r.condition))
    .sort((a, b) => a.distance - b.distance)
}

// Crop Rescue: nearby facilities for an urgent need, sorted by distance and free capacity.
export function rescueOptions(s, req) {
  const { matches, alternatives } = matchServices(s, { ...req, type: '', maxDistance: 30 }, 'distance')
  return { matches, alternatives }
}
