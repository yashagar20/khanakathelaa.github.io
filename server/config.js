// Where you deliver. Change these to your own city: name plus map coordinates.
export const CITY = 'Delhi'
export const AREAS = {
  'Connaught Place': [28.6315, 77.2167],
  'Karol Bagh': [28.6514, 77.1907],
  'Chandni Chowk': [28.6506, 77.2303],
  'Lajpat Nagar': [28.5677, 77.2433],
  'Hauz Khas': [28.5494, 77.2001],
  'Saket': [28.5245, 77.2066],
}
export const MAX_KM = 16

// Bill rules, in whole rupees.
export const GST_RATE = 0.05
export const PLATFORM_FEE = 5
export const deliveryFee = (km) => Math.round(15 + Math.max(0, km - 2) * 5)

export const COUPONS = {
  NAYA60: { text: '60% off your first order, up to ₹120', percent: 60, upTo: 120, min: 149, firstOrder: true },
  THELA20: { text: '20% off, up to ₹80, on orders above ₹249', percent: 20, upTo: 80, min: 249 },
  FREEDEL: { text: 'Free delivery on orders above ₹199', freeDelivery: true, min: 199 },
}

// Each status and the ones it may move to. 'cancelled' is handled separately.
export const NEXT_STATUS = { placed: 'accepted', accepted: 'cooking', cooking: 'on_the_way', on_the_way: 'delivered' }
