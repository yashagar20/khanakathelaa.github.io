import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const sign = (secret, body) => createHmac('sha256', secret).update(body).digest('hex')
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y) }

/** Razorpay's API. Amounts are in paise. `base` is only changed by the tests. */
export function razorpay({ key, secret, hook, base = 'https://api.razorpay.com/v1' }) {
  const call = async (method, path, body, headers = {}) => {
    const r = await fetch(base + path, { method, headers: { authorization: 'Basic ' + Buffer.from(`${key}:${secret}`).toString('base64'), 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(12000) })
    const out = await r.json().catch(() => ({}))
    if (!r.ok) throw Object.assign(new Error(`Razorpay: ${out.error?.description ?? r.status}`), { status: r.status })
    return out
  }
  return {
    mode: 'live', key,
    async create(amount, receipt) {
      const o = await call('POST', '/orders', { amount, currency: 'INR', receipt, payment: { capture: 'automatic', capture_options: { automatic_expiry_period: 12, refund_speed: 'normal' } } })
      return o.id
    },
    /** The payment that went through for this order, if any. */
    async find(orderId) { return (await call('GET', `/orders/${orderId}/payments`)).items?.find(p => p.status === 'captured') ?? null },
    /** The browser hands us this after paying. Only Razorpay and we know the secret. */
    genuine: (orderId, paymentId, signature) => same(sign(secret, `${orderId}|${paymentId}`), signature),
    genuineHook: (raw, signature) => !!hook && same(sign(hook, raw), signature),
    async refund(paymentId, amount, idem) {
      try {
        const r = await call('POST', `/payments/${paymentId}/refund`, { amount, speed: 'normal' }, { 'X-Refund-Idempotency': idem })
        return r.status !== 'failed'
      } catch (e) { if (e.status === 400 && /fully refunded/i.test(e.message)) return true; throw e }
    },
  }
}

/** Stands in for Razorpay while developing. No money moves. */
function pretend() {
  const secret = randomBytes(16).toString('hex'), paid = new Map()
  return {
    mode: 'test', key: null,
    create: async () => 'order_test_' + randomBytes(7).toString('hex'),
    find: async (id) => paid.get(id) ?? null,
    genuine: (o, p, s) => same(sign(secret, `${o}|${p}`), s),
    genuineHook: () => false,
    refund: async () => true,
    payNow(orderId, amount) { const id = 'pay_test_' + randomBytes(7).toString('hex'); paid.set(orderId, { id, amount }); return { payment_id: id, signature: sign(secret, `${orderId}|${id}`) } },
  }
}

export function payFromEnv(env = process.env) {
  const { RAZORPAY_KEY_ID: key, RAZORPAY_KEY_SECRET: secret, RAZORPAY_WEBHOOK_SECRET: hook } = env, production = env.NODE_ENV === 'production'
  if (!key || !secret) return production ? { mode: 'off' } : pretend()
  if (production && key.startsWith('rzp_test_')) console.warn('Razorpay is using TEST keys: customers will not really be charged.')
  if (production && !hook) console.warn('RAZORPAY_WEBHOOK_SECRET is not set: payments still work, but are confirmed more slowly if a customer closes the page.')
  return razorpay({ key, secret, hook })
}
