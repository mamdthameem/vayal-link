// Service categories. qtyUnit is what a request asks for; capacity is per day in that unit.
export const CATEGORIES = {
  machinery: { icon: '🚜', qtyUnit: 'acre', rateUnit: 'acre' },
  labour: { icon: '👷', qtyUnit: 'worker', rateUnit: 'worker_day' },
  transport: { icon: '🚚', qtyUnit: 'kg', rateUnit: 'trip' },
  drying: { icon: '☀️', qtyUnit: 'kg', rateUnit: 'quintal' },
  storage: { icon: '🏚️', qtyUnit: 'kg', rateUnit: 'quintal_week' },
  processing: { icon: '🏭', qtyUnit: 'kg', rateUnit: 'quintal' },
}
export const CATEGORY_KEYS = Object.keys(CATEGORIES)

// Estimated cost of a service for a quantity (estimate only; final price agreed between users)
export function estimateCost(listing, qty) {
  if (!listing) return 0
  const q = Number(qty || 0)
  switch (listing.category) {
    case 'transport':
      return Math.max(1, Math.ceil(q / (listing.loadPerTrip || 1))) * listing.rate
    case 'drying':
    case 'storage':
    case 'processing':
      return (q / 100) * listing.rate
    default:
      return q * listing.rate
  }
}

export const ROLES = ['farmer', 'machinery', 'labour', 'transport', 'processing', 'buyer', 'admin']
export const PROVIDER_ROLES = ['machinery', 'labour', 'transport', 'processing']
// which listing categories each provider role can publish
export const ROLE_CATEGORIES = {
  machinery: ['machinery'],
  labour: ['labour'],
  transport: ['transport'],
  processing: ['drying', 'storage', 'processing'],
}

export const RESCUE_ISSUES = {
  rain_drying: 'drying',
  urgent_drying: 'drying',
  temp_storage: 'storage',
  machine_breakdown: 'machinery',
  urgent_transport: 'transport',
  processing_delay: 'processing',
}

export const BOOKING_STATUSES = ['requested', 'accepted', 'in_progress', 'completed', 'rejected', 'cancelled']
export const OFFER_STATUSES = ['proposed', 'accepted', 'transport', 'collected', 'completed', 'cancelled']
export const PLAN_STATUSES = ['draft', 'posted', 'responses', 'confirmed', 'in_progress', 'completed', 'cancelled']
