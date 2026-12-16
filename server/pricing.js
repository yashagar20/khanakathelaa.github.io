import { AREAS, MAX_KM, GST_RATE, PLATFORM_FEE, deliveryFee, COUPONS } from './config.js'

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status }
}

export const distanceKm = (a, b) => roadKm(AREAS[a], AREAS[b])
export function roadKm([la1, lo1], [la2, lo2]) {
  const rad = Math.PI / 180
  const h = Math.sin((la2 - la1) * rad / 2) ** 2 + Math.cos(la1 * rad) * Math.cos(la2 * rad) * Math.sin((lo2 - lo1) * rad / 2) ** 2
  return 1.3 * 12742 * Math.asin(Math.sqrt(h)) // 1.3: roads are longer than straight lines
}

export function delivery(stall, area) {
  if (!Object.hasOwn(AREAS, area)) throw new ApiError(400, 'Choose a delivery area from the list.')
  const km = AREAS[stall.area] ? distanceKm(stall.area, area) : Infinity
  return {
    km: Math.round(km * 10) / 10,
    fee: km <= MAX_KM ? deliveryFee(km) : null,
    mins: km <= MAX_KM ? Math.ceil((stall.prep_mins + 5 + km * 3) / 5) * 5 : null,
    reachable: km <= MAX_KM,
  }
}

/** The only place a bill is worked out. Prices always come from the database, never from the browser. */
export function priceOrder(db, { stall, items, area, coupon, userId }) {
  if (!Array.isArray(items) || !items.length || items.length > 50) throw new ApiError(400, 'Your cart is empty.')
  const merged = new Map()
  for (const { id, qty } of items) {
    if (!Number.isInteger(id) || !Number.isInteger(qty) || qty < 1) throw new ApiError(400, 'Something in your cart is not valid.')
    merged.set(id, (merged.get(id) ?? 0) + qty)
  }
  const lines = [], unavailable = []
  for (const [id, qty] of merged) {
    if (qty > 20) throw new ApiError(400, 'You can order up to 20 of one dish.')
    const item = db.get('SELECT * FROM items WHERE id = ? AND stall_id = ?', id, stall.id)
    if (!item?.available) { unavailable.push({ id, name: item?.name ?? 'A dish that was removed' }); continue }
    lines.push({ id, name: item.name, price: item.price, veg: item.veg, image: item.image, qty, total: item.price * qty })
  }
  const trip = delivery(stall, area)
  const subtotal = lines.reduce((s, l) => s + l.total, 0)
  let discount = 0, couponError = null, applied = null, fee = trip.fee ?? 0
  const code = String(coupon ?? '').trim().toUpperCase()
  if (code) {
    const c = Object.hasOwn(COUPONS, code) ? COUPONS[code] : null
    if (!c) couponError = `${code} is not a valid coupon.`
    else if (subtotal < c.min) couponError = `Add ₹${c.min - subtotal} more to use ${code}.`
    else if (c.firstOrder && userId && db.get("SELECT 1 FROM orders WHERE user_id = ? AND status != 'cancelled'", userId)) couponError = `${code} only works on your first order.`
    else {
      applied = code
      if (c.percent) discount = Math.min(c.upTo, Math.round(subtotal * c.percent / 100))
      if (c.freeDelivery) fee = 0
    }
  }
  const gst = Math.round((subtotal - discount) * GST_RATE)
  const total = lines.length ? subtotal - discount + gst + fee + PLATFORM_FEE : 0
  return { lines, unavailable, trip, coupon: applied, couponError, bill: { subtotal, discount, gst, delivery: fee, platform: PLATFORM_FEE, total } }
}
