import express from 'express'
import { randomBytes, randomInt } from 'node:crypto'
import { randomUUID } from 'node:crypto'
import { checkCode, otpFromEnv, sendCode, useUpCode } from './otp.js'
import { googleFromEnv, googlePerson } from './google.js'
import { insights } from './insights.js'
import { payFromEnv } from './pay.js'
import { existsSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { AREAS, CITY, COUPONS, NEXT_STATUS } from './config.js'
import { ApiError, delivery, priceOrder, roadKm } from './pricing.js'
import { hashPassword, checkPassword, startSession, sessionUser, endSession, limiter } from './auth.js'

const PAY_WITHIN = 15 * 60e3
const root = fileURLToPath(new URL('..', import.meta.url))
const IMAGES = readdirSync(root + 'client/public/food').map(f => f.replace('.webp', '')).sort()

// ---- input checks ----
const text = (v, label, { min = 1, max = 120 } = {}) => {
  const s = typeof v === 'string' ? v.trim() : ''
  if (s.length < min) throw new ApiError(400, min > 1 ? `${label} needs at least ${min} characters.` : `Enter ${label.toLowerCase()}.`)
  if (s.length > max) throw new ApiError(400, `${label} can be up to ${max} characters.`)
  return s
}
const int = (v, label, min, max) => {
  const n = Number(v)
  if (v === '' || v == null || !Number.isInteger(n) || n < min || n > max) throw new ApiError(400, `${label} must be a whole number from ${min} to ${max}.`)
  return n
}
const phone = (v) => {
  const s = String(v ?? '').replace(/[\s-]/g, '').replace(/^(\+91|0)/, '')
  if (!/^[6-9]\d{9}$/.test(s)) throw new ApiError(400, 'Enter a 10-digit mobile number.')
  return s
}
const area = (v) => { if (!Object.hasOwn(AREAS, v)) throw new ApiError(400, 'Choose an area from the list.'); return v }
/** A point on the map, or nulls if none was given. */
const pin = (b) => {
  if (b.lat == null || b.lat === '') return [null, null]
  const lat = Number(b.lat), lng = Number(b.lng)
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180) || b.lng == null || b.lng === '') throw new ApiError(400, 'That location is not valid.')
  return [lat, lng]
}

export function createApp(db, { demo = null, otp = otpFromEnv(), pay = payFromEnv(), google = googleFromEnv() } = {}) {
  const goog = (path) => google.mode === 'live' ? ` https://accounts.google.com/gsi/${path}` : ''
  const rzp = pay.mode === 'live' ? ' https://*.razorpay.com' : '' // only opened up when Razorpay is in use
  const app = express()
  app.disable('x-powered-by')
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY))
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Content-Security-Policy': `default-src 'self'; script-src 'self'${rzp}${goog('client')}; frame-src 'self'${rzp}${goog('')}; connect-src 'self'${rzp}${goog('')}; img-src 'self' data: https://tile.openstreetmap.org${rzp}; style-src 'self' 'unsafe-inline'${goog('style')}; font-src 'self' data:; frame-ancestors 'none'; form-action 'self'${rzp}` })
    next()
  })

  const api = express.Router()
  app.use('/api', api)
  const image = (v) => { if (v && !IMAGES.includes(v) && !db.get('SELECT 1 FROM photos WHERE name = ?', String(v))) throw new ApiError(400, 'Choose a photo from the list.'); return v || '' }
  // Photos arrive as raw bytes. Only JPEG and WebP, judged by content, so nothing that can run in a browser gets stored.
  api.post('/partner/photos', (req, res, next) => { req.user = sessionUser(db, req); next(req.user ? undefined : new ApiError(401, 'Log in to continue.')) },
    express.raw({ type: ['image/webp', 'image/jpeg'], limit: '2mb' }), (req, res) => {
      const b = req.body
      const type = !Buffer.isBuffer(b) ? null : b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' ? 'image/webp' : b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? 'image/jpeg' : null
      if (!type) throw new ApiError(400, 'Choose a JPEG, PNG or WebP photo.')
      if (db.get('SELECT COUNT(*) AS n FROM photos WHERE user_id = ?', req.user.id).n >= 300) throw new ApiError(400, 'You have reached the limit of 300 photos.')
      const name = 'u-' + randomBytes(16).toString('hex')
      db.run('INSERT INTO photos VALUES (?, ?, ?, ?, ?)', name, req.user.id, type, b, Date.now())
      res.status(201).json({ name })
    })
  api.get('/photos/:name', (req, res) => {
    const p = db.get('SELECT type, data FROM photos WHERE name = ?', req.params.name)
    if (!p) throw new ApiError(404, 'Not found.')
    res.set({ 'Content-Type': p.type, 'Cache-Control': 'public, max-age=31536000, immutable' }).send(Buffer.from(p.data))
  })
  // Razorpay calls this itself, so a payment counts even if the customer closed the page. The signature covers the exact bytes sent.
  api.post('/pay/webhook', express.raw({ type: () => true, limit: '200kb' }), (req, res) => {
    if (pay.mode !== 'live' || !Buffer.isBuffer(req.body) || !pay.genuineHook(req.body, req.get('x-razorpay-signature') ?? '')) return res.status(400).json({ error: 'Not signed by Razorpay.' })
    const e = JSON.parse(req.body), p = e.payload?.payment?.entity
    if (['payment.captured', 'order.paid'].includes(e.event) && p) markPaid(p.order_id, p.id, p.amount)
    res.json({ ok: true })
  })
  api.use(express.json({ limit: '50kb' }))
  api.use((req, res, next) => {
    // Cross-site forms cannot send JSON, so this plus the SameSite cookie blocks forged requests.
    if (req.method !== 'GET' && !req.is('application/json')) throw new ApiError(415, 'Send JSON.')
    req.body ??= {}
    req.user = sessionUser(db, req)
    res.set('Cache-Control', 'no-store')
    next()
  })
  const signedIn = (req, res, next) => { if (!req.user) throw new ApiError(401, 'Log in to continue.'); next() }
  const authLimit = limiter(demo ? 200 : 20, 10 * 60e3)

  // ---- shapes ----
  const STALL = `SELECT s.*, ROUND(AVG(r.rating), 1) AS rating, COUNT(r.id) AS reviews,
    NOT EXISTS (SELECT 1 FROM items i WHERE i.stall_id = s.id AND i.veg = 0) AS pure_veg
    FROM stalls s LEFT JOIN reviews r ON r.stall_id = s.id`
  const shapeStall = ({ owner_id, created_at, ...s }, area) => ({ ...s, cuisines: JSON.parse(s.cuisines), is_open: !!s.is_open, pure_veg: !!s.pure_veg, trip: area ? delivery(s, area) : null })
  const route = (o) => {
    const a = JSON.parse(o.address), { area } = db.get('SELECT area FROM stalls WHERE id = ?', o.stall_id)
    return { from: AREAS[area], to: a.lat != null ? [a.lat, a.lng] : AREAS[a.area], exact: a.lat != null }
  }
  const rideOf = (o) => {
    if (o.status !== 'on_the_way') return null
    const r = db.get('SELECT lat, lng, seen_at FROM rides WHERE order_id = ?', o.id)
    return { ...route(o), at: r?.seen_at ? [r.lat, r.lng] : null, ago: r?.seen_at ? Math.round((Date.now() - r.seen_at) / 1000) : null }
  }
  const shapeOrder = (o) => ({
    ...o, ride: rideOf(o), pay: payOf(o), address: JSON.parse(o.address), bill: JSON.parse(o.bill),
    items: db.all('SELECT item_id AS id, name, price, qty, veg FROM order_items WHERE order_id = ?', o.id),
    events: db.all('SELECT status, at FROM order_events WHERE order_id = ? ORDER BY at, rowid', o.id),
    stall: db.get('SELECT id, slug, name, image, color, area FROM stalls WHERE id = ?', o.stall_id),
    review: db.get('SELECT rating, body FROM reviews WHERE order_id = ?', o.id) ?? null,
  })
  const setStatus = (id, status, by = null) => {
    db.run('UPDATE orders SET status = ?, cancelled_by = ? WHERE id = ?', status, by, id)
    db.run('INSERT INTO order_events VALUES (?, ?, ?)', id, status, Date.now())
    if (status === 'on_the_way') db.run('INSERT OR IGNORE INTO rides (order_id, token) VALUES (?, ?)', id, randomBytes(16).toString('hex'))
    else db.run('DELETE FROM rides WHERE order_id = ?', id)
    if (status === 'cancelled' && db.run("UPDATE payments SET status = 'refund_due', checked_at = 0 WHERE order_id = ? AND status = 'paid'", id).changes) sendRefunds()
  }

  // ---- online payment ----
  const payOf = (o) => {
    const p = db.get('SELECT * FROM payments WHERE order_id = ?', o.id)
    return p ? { status: p.status, amount: p.amount / 100, ...(o.status === 'unpaid' && { checkout: { key: pay.key, order_id: p.gateway_order, amount: p.amount }, until: o.created_at + PAY_WITHIN }) } : null
  }
  /** The only way an order becomes paid. Safe to call twice: the browser and Razorpay both report the same payment. */
  const markPaid = (gatewayOrder, paymentId, amount) => db.tx(() => {
    const p = db.get('SELECT p.*, o.status AS order_status FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.gateway_order = ?', String(gatewayOrder))
    if (!p || p.status !== 'created') return
    if (amount != null && amount !== p.amount) return console.error(`Payment ${paymentId} is for ${amount}, expected ${p.amount}. Check it in Razorpay.`)
    const late = p.order_status !== 'unpaid' // paid after the order was cancelled, so it goes straight back
    db.run('UPDATE payments SET status = ?, payment_id = ?, checked_at = 0 WHERE order_id = ?', late ? 'refund_due' : 'paid', paymentId, p.order_id)
    if (late) return void setImmediate(sendRefunds)
    db.run('UPDATE orders SET created_at = ? WHERE id = ?', Date.now(), p.order_id) // the delivery clock starts now
    setStatus(p.order_id, 'placed')
  })
  /** Asks the payment company directly, for when neither the browser nor the webhook told us. */
  const settle = async (p) => {
    db.run('UPDATE payments SET checked_at = ? WHERE order_id = ?', Date.now(), p.order_id)
    const done = await pay.find(p.gateway_order)
    if (done) markPaid(p.gateway_order, done.id, done.amount)
  }
  let refunding = false
  const sendRefunds = async () => {
    if (refunding || pay.mode === 'off') return
    refunding = true
    try {
      for (let p; p = db.get("SELECT p.*, o.code FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.status = 'refund_due' AND p.checked_at < ? LIMIT 1", Date.now() - 5 * 60e3);) {
        db.run('UPDATE payments SET checked_at = ? WHERE order_id = ?', Date.now(), p.order_id)
        try {
          // Same key on a retry, so a lost reply can never refund twice. A new key only after a definite failure.
          if (await pay.refund(p.payment_id, p.amount, `refund-${p.code}-${p.refund_try}`)) db.run("UPDATE payments SET status = 'refunded' WHERE order_id = ?", p.order_id)
          else db.run('UPDATE payments SET refund_try = refund_try + 1 WHERE order_id = ?', p.order_id)
        } catch (e) { console.error(`Refund for ${p.code} will be tried again: ${e.message}`) }
      }
    } finally { refunding = false }
  }
  /** Run every half minute: catches missed payments, closes unpaid orders and retries refunds. */
  app.locals.sweep = async () => {
    if (pay.mode === 'off') return
    const now = Date.now()
    const waiting = db.all(`SELECT p.*, o.status AS order_status, o.created_at AS ordered_at FROM payments p JOIN orders o ON o.id = p.order_id
      WHERE p.status = 'created' AND p.gateway_order IS NOT NULL AND ((o.status = 'unpaid' AND o.created_at < ?) OR (p.created_at > ? AND p.checked_at < ?))`, now - PAY_WITHIN, now - 864e5, now - 5 * 60e3)
    for (const p of waiting) {
      try { await settle(p) } catch (e) { console.error(e.message); continue } // never close an order we could not check
      if (p.ordered_at < now - PAY_WITHIN && db.get('SELECT status FROM orders WHERE id = ?', p.order_id).status === 'unpaid') setStatus(p.order_id, 'cancelled', 'unpaid')
    }
    // Orders cut off by a restart before Razorpay was even asked.
    db.run("DELETE FROM orders WHERE status = 'unpaid' AND created_at < ? AND id IN (SELECT order_id FROM payments WHERE gateway_order IS NULL)", now - PAY_WITHIN)
    await sendRefunds()
  }

  // ---- public ----
  api.get('/config', (req, res) => res.json({
    city: CITY, areas: Object.keys(AREAS), coords: AREAS, images: IMAGES, demo, otp: otp.mode, pay: pay.mode, google: google.mode, googleClient: google.clientId,
    coupons: Object.entries(COUPONS).map(([code, c]) => ({ code, text: c.text, percent: c.percent ?? 0, upTo: c.upTo ?? 0, min: c.min, freeDelivery: !!c.freeDelivery, firstOrder: !!c.firstOrder })),
  }))
  const queryArea = (req) => Object.hasOwn(AREAS, req.query.area) ? req.query.area : Object.keys(AREAS)[0]

  api.get('/stalls', (req, res) => {
    const stalls = db.all(`${STALL} WHERE EXISTS (SELECT 1 FROM items i WHERE i.stall_id = s.id) GROUP BY s.id`)
    const dishes = Map.groupBy(db.all('SELECT id, stall_id, name, price, veg, image, bestseller FROM items WHERE available = 1'), d => d.stall_id)
    res.json(stalls.map(s => ({ ...shapeStall(s, queryArea(req)), dishes: dishes.get(s.id) ?? [] })))
  })
  api.get('/stalls/:slug', (req, res) => {
    const s = db.get(`${STALL} WHERE s.slug = ? GROUP BY s.id`, req.params.slug)
    if (!s) throw new ApiError(404, 'This thela does not exist.')
    res.json({
      ...shapeStall(s, queryArea(req)),
      items: db.all(`SELECT i.*, (SELECT COALESCE(SUM(l.qty), 0) FROM order_items l JOIN orders o ON o.id = l.order_id WHERE l.item_id = i.id AND o.status = 'delivered' AND o.created_at > ?) AS sold
        FROM items i WHERE i.stall_id = ? ORDER BY i.id`, Date.now() - 30 * 864e5, s.id),
      // Pairs people really order together. Small numbers stay out, so nobody's single order shows.
      together: db.all(`SELECT a.item_id AS a, b.item_id AS b, COUNT(DISTINCT a.order_id) AS n FROM order_items a JOIN order_items b ON b.order_id = a.order_id AND b.item_id > a.item_id
        JOIN orders o ON o.id = a.order_id JOIN items x ON x.id = a.item_id JOIN items y ON y.id = b.item_id
        WHERE o.stall_id = ? AND o.status = 'delivered' AND o.created_at > ? AND x.available = 1 AND y.available = 1 GROUP BY a.item_id, b.item_id HAVING n >= 10 ORDER BY n DESC LIMIT 12`, s.id, Date.now() - 90 * 864e5),
      latest: db.all('SELECT r.id, r.rating, r.body, r.reply, r.created_at, u.name FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.stall_id = ? ORDER BY r.created_at DESC LIMIT 30', s.id)
        .map(r => ({ ...r, name: r.name.split(' ')[0] })),
    })
  })
  const stallFor = (id) => {
    const s = db.get('SELECT * FROM stalls WHERE id = ?', int(id, 'Stall', 1, 1e9))
    if (!s) throw new ApiError(404, 'This thela does not exist.')
    return s
  }
  api.post('/quote', (req, res) => {
    const { stall_id, items, coupon } = req.body
    const stall = stallFor(stall_id)
    res.json({ ...priceOrder(db, { stall, items, area: req.body.area, coupon, userId: req.user?.id }), is_open: !!stall.is_open })
  })

  // ---- accounts ----
  const collections = (userId) => db.all('SELECT id, name FROM collections WHERE user_id = ? ORDER BY id', userId).map(c => ({ ...c, stalls: db.all('SELECT stall_id FROM collection_stalls WHERE collection_id = ?', c.id).map(r => r.stall_id) }))
  const me = (u) => ({ id: u.id, name: u.name, email: u.email.endsWith('@phone.invalid') ? '' : u.email, since: db.get('SELECT created_at FROM users WHERE id = ?', u.id).created_at, phone: u.phone,
    hasPassword: !db.get("SELECT 1 FROM users WHERE id = ? AND pass LIKE '00:%'", u.id), // phone and Google accounts have none
    ordered: !!db.get("SELECT 1 FROM orders WHERE user_id = ? AND status != 'cancelled'", u.id),
    saved: db.all('SELECT stall_id FROM saved WHERE user_id = ?', u.id).map(r => r.stall_id),
    collections: collections(u.id),
    stalls: db.all('SELECT id, name, slug FROM stalls WHERE owner_id = ? ORDER BY id', u.id) })
  api.get('/me', (req, res) => res.json(req.user ? me(req.user) : null))
  api.post('/signup', authLimit, async (req, res) => {
    const name = text(req.body.name, 'Your name', { max: 60 })
    const email = text(req.body.email, 'Your email', { max: 200 }).toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, 'Enter a full email address, like name@example.com.')
    const ph = phone(req.body.phone)
    const pw = req.body.password
    if (typeof pw !== 'string' || pw.length < 8 || pw.length > 200) throw new ApiError(400, 'Use a password of at least 8 characters.')
    const pass = await hashPassword(pw)
    if (db.get('SELECT 1 FROM users WHERE email = ?', email)) throw new ApiError(409, 'This email already has an account. Log in instead.')
    const { lastInsertRowid } = db.run('INSERT INTO users (name, email, phone, pass, created_at) VALUES (?, ?, ?, ?, ?)', name, email, ph, pass, Date.now())
    startSession(db, res, lastInsertRowid)
    res.status(201).json(me({ id: lastInsertRowid, name, email, phone: ph }))
  })
  api.post('/login', authLimit, async (req, res) => {
    const u = db.get('SELECT * FROM users WHERE email = ?', String(req.body.email ?? '').trim().toLowerCase())
    if (!await checkPassword(String(req.body.password ?? '').slice(0, 200), u?.pass)) throw new ApiError(401, 'That email and password do not match.')
    startSession(db, res, u.id)
    res.json(me(u))
  })
  api.post('/otp/send', authLimit, async (req, res) => res.json(await sendCode(db, otp, phone(req.body.phone))))
  api.post('/otp/verify', authLimit, (req, res) => {
    const ph = phone(req.body.phone)
    checkCode(db, ph, req.body.code)
    let id = db.get('SELECT user_id FROM phone_logins WHERE phone = ?', ph)?.user_id
    if (!id) {
      if (!req.body.name) return res.json({ needsName: true }) // the code stays valid for the next step
      const name = text(req.body.name, 'Your name', { max: 60 })
      id = db.tx(() => {
        const { lastInsertRowid } = db.run("INSERT INTO users (name, email, phone, pass, created_at) VALUES (?, ?, ?, '00:' || hex(randomblob(64)), ?)", name, `${randomUUID()}@phone.invalid`, ph, Date.now())
        db.run('INSERT INTO phone_logins VALUES (?, ?)', ph, lastInsertRowid)
        return lastInsertRowid
      })
    }
    useUpCode(db, ph)
    startSession(db, res, id)
    res.json(me(db.get('SELECT * FROM users WHERE id = ?', id)))
  })
  api.post('/google', authLimit, async (req, res) => {
    const g = await googlePerson(google, req.body.credential)
    let id = db.get('SELECT user_id FROM google_logins WHERE sub = ?', g.sub)?.user_id
    if (!id) {
      // Emails typed at signup are never proven. Asking for that password once stops anyone from planting an account and sharing it later.
      const old = db.get('SELECT * FROM users WHERE email = ?', g.email)
      if (old) {
        if (!req.body.password) return res.json({ needsPassword: true, email: g.email })
        if (!await checkPassword(String(req.body.password).slice(0, 200), old.pass)) throw new ApiError(401, 'That password is not right.')
      }
      id = db.tx(() => {
        const uid = old?.id ?? db.run("INSERT INTO users (name, email, phone, pass, created_at) VALUES (?, ?, '', '00:' || hex(randomblob(64)), ?)", g.name, g.email, Date.now()).lastInsertRowid
        db.run('INSERT INTO google_logins VALUES (?, ?)', g.sub, uid)
        return uid
      })
    }
    startSession(db, res, id)
    res.json(me(db.get('SELECT * FROM users WHERE id = ?', id)))
  })
  api.post('/logout', (req, res) => { endSession(db, req, res); res.json({ ok: true }) })

  api.put('/me', signedIn, (req, res) => {
    db.run('UPDATE users SET name = ?, phone = ? WHERE id = ?', text(req.body.name, 'Your name', { max: 60 }), phone(req.body.phone), req.user.id)
    res.json(me(db.get('SELECT * FROM users WHERE id = ?', req.user.id)))
  })
  api.put('/me/password', signedIn, authLimit, async (req, res) => {
    const u = db.get('SELECT * FROM users WHERE id = ?', req.user.id), next = req.body.next
    if (!await checkPassword(String(req.body.current ?? '').slice(0, 200), u.pass)) throw new ApiError(400, 'Your current password is not right.')
    if (typeof next !== 'string' || next.length < 8 || next.length > 200) throw new ApiError(400, 'Use a password of at least 8 characters.')
    db.run('UPDATE users SET pass = ? WHERE id = ?', await hashPassword(next), u.id)
    db.run('DELETE FROM sessions WHERE user_id = ?', u.id) // signs out every other device
    startSession(db, res, u.id)
    res.json({ ok: true })
  })

  // ---- customer ----
  api.get('/me/summary', signedIn, (req, res) => res.json({
    ...db.get("SELECT COUNT(*) AS orders, COALESCE(SUM(json_extract(bill, '$.discount')), 0) AS saved FROM orders WHERE user_id = ? AND status = 'delivered'", req.user.id),
    favourite: db.get("SELECT s.name, s.slug FROM orders o JOIN stalls s ON s.id = o.stall_id WHERE o.user_id = ? AND o.status = 'delivered' GROUP BY s.id ORDER BY COUNT(*) DESC, MAX(o.created_at) DESC LIMIT 1", req.user.id) ?? null,
  }))
  api.put('/saved/:id', signedIn, (req, res) => {
    const s = stallFor(req.params.id)
    if (req.body.saved) db.run('INSERT OR IGNORE INTO saved VALUES (?, ?)', req.user.id, s.id)
    else db.run('DELETE FROM saved WHERE user_id = ? AND stall_id = ?', req.user.id, s.id)
    res.json(me(req.user).saved)
  })
  const myCollection = (req) => {
    const c = db.get('SELECT id FROM collections WHERE id = ? AND user_id = ?', Number(req.params.id) || 0, req.user.id)
    if (!c) throw new ApiError(404, 'We could not find that collection.')
    return c.id
  }
  api.post('/collections', signedIn, (req, res) => {
    const name = text(req.body.name, 'A name for this collection', { max: 40 }), mine = collections(req.user.id)
    if (mine.length >= 30) throw new ApiError(400, 'You can make up to 30 collections.')
    if ([...mine.map(c => c.name), 'Bookmarks'].some(n => n.toLowerCase() === name.toLowerCase())) throw new ApiError(409, 'You already have a collection with that name.')
    const { lastInsertRowid } = db.run('INSERT INTO collections (user_id, name) VALUES (?, ?)', req.user.id, name)
    if (req.body.stall_id) db.run('INSERT INTO collection_stalls VALUES (?, ?)', lastInsertRowid, stallFor(req.body.stall_id).id)
    res.status(201).json(collections(req.user.id))
  })
  api.put('/collections/:id', signedIn, (req, res) => {
    const id = myCollection(req), s = stallFor(req.body.stall_id)
    if (req.body.saved) db.run('INSERT OR IGNORE INTO collection_stalls VALUES (?, ?)', id, s.id)
    else db.run('DELETE FROM collection_stalls WHERE collection_id = ? AND stall_id = ?', id, s.id)
    res.json(collections(req.user.id))
  })
  api.delete('/collections/:id', signedIn, (req, res) => { db.run('DELETE FROM collections WHERE id = ?', myCollection(req)); res.json(collections(req.user.id)) })
  const addresses = (u) => db.all('SELECT id, label, line, landmark, area, phone, lat, lng FROM addresses WHERE user_id = ? ORDER BY id DESC', u.id)
  api.get('/addresses', signedIn, (req, res) => res.json(addresses(req.user)))
  api.post('/addresses', signedIn, (req, res) => {
    const b = req.body
    if (addresses(req.user).length >= 10) throw new ApiError(400, 'You can save up to 10 addresses. Remove one first.')
    const [lat, lng] = pin(b)
    if (lat != null && roadKm([lat, lng], AREAS[area(b.area)]) > 15) throw new ApiError(400, `Your pin is a long way from ${b.area}. Remove the pin or choose another area.`)
    db.run('INSERT INTO addresses (user_id, label, line, landmark, area, phone, lat, lng) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', req.user.id,
      text(b.label, 'A name for this address', { max: 30 }), text(b.line, 'Address', { min: 5, max: 200 }), text(b.landmark, 'Landmark', { min: 0, max: 100 }), area(b.area), phone(b.phone), lat, lng)
    res.status(201).json(addresses(req.user))
  })
  api.delete('/addresses/:id', signedIn, (req, res) => {
    db.run('DELETE FROM addresses WHERE id = ? AND user_id = ?', Number(req.params.id), req.user.id)
    res.json(addresses(req.user))
  })

  api.post('/orders', signedIn, async (req, res) => {
    const b = req.body
    const online = b.payment === 'online'
    if (!['cash', 'upi'].includes(b.payment) && !(online && pay.mode !== 'off')) throw new ApiError(400, 'Choose how you will pay.')
    if (online && db.get("SELECT COUNT(*) AS n FROM orders WHERE user_id = ? AND status = 'unpaid'", req.user.id).n >= 3) throw new ApiError(429, 'You have orders waiting for payment. Pay for or cancel those first.')
    const note = text(b.note, 'Note', { min: 0, max: 200 })
    const order = db.tx(() => {
      const stall = stallFor(b.stall_id)
      if (!stall.is_open) throw new ApiError(409, `${stall.name} just closed. Try again when it opens.`)
      const addr = db.get('SELECT label, line, landmark, area, phone, lat, lng FROM addresses WHERE id = ? AND user_id = ?', Number(b.address_id) || 0, req.user.id)
      if (!addr) throw new ApiError(400, 'Choose a delivery address.')
      const q = priceOrder(db, { stall, items: b.items, area: addr.area, coupon: b.coupon, userId: req.user.id })
      if (q.unavailable.length) throw new ApiError(409, `${q.unavailable.map(u => u.name).join(', ')} just sold out. Remove it to continue.`)
      if (!q.trip.reachable) throw new ApiError(400, `${stall.name} does not deliver to ${addr.area}.`)
      if (q.couponError) throw new ApiError(400, q.couponError)
      // The customer agreed to a specific total. If a price changed since, show them the new one first.
      if (b.total !== q.bill.total) throw new ApiError(409, 'The price changed while you were ordering. Check the new total and try again.')
      let code
      do code = 'KT' + randomInt(1e5, 1e6); while (db.get('SELECT 1 FROM orders WHERE code = ?', code))
      const { lastInsertRowid: id } = db.run('INSERT INTO orders (code, user_id, stall_id, status, address, bill, coupon, payment, note, eta_mins, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        code, req.user.id, stall.id, online ? 'unpaid' : 'placed', JSON.stringify({ name: req.user.name, ...addr }), JSON.stringify(q.bill), q.coupon, b.payment, note, q.trip.mins, Date.now())
      for (const l of q.lines) db.run('INSERT INTO order_items VALUES (?, ?, ?, ?, ?, ?)', id, l.id, l.name, l.price, l.qty, l.veg)
      if (online) db.run('INSERT INTO payments (order_id, amount, created_at) VALUES (?, ?, ?)', id, q.bill.total * 100, Date.now())
      else db.run('INSERT INTO order_events VALUES (?, ?, ?)', id, 'placed', Date.now())
      return db.get('SELECT * FROM orders WHERE id = ?', id)
    })
    if (online) {
      try { db.run('UPDATE payments SET gateway_order = ? WHERE order_id = ?', await pay.create(JSON.parse(order.bill).total * 100, order.code), order.id) }
      catch (e) { console.error(e.message); db.run('DELETE FROM orders WHERE id = ?', order.id); throw new ApiError(502, 'Online payment is not answering. Try again, or pay on delivery.') }
    }
    res.status(201).json(shapeOrder(order))
  })
  const myOrder = (req) => {
    const o = db.get('SELECT * FROM orders WHERE code = ? AND user_id = ?', req.params.code, req.user.id)
    if (!o) throw new ApiError(404, 'We could not find that order.')
    return o
  }
  api.get('/orders', signedIn, (req, res) => res.json(db.all('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 50', req.user.id).map(shapeOrder)))
  api.get('/orders/:code', signedIn, (req, res) => res.json(shapeOrder(myOrder(req))))
  const payment = (o) => {
    const p = db.get('SELECT * FROM payments WHERE order_id = ? AND gateway_order IS NOT NULL', o.id)
    if (!p) throw new ApiError(404, 'This order has no online payment.')
    return p
  }
  api.post('/orders/:code/paid', signedIn, (req, res) => {
    const p = payment(myOrder(req)), { payment_id, signature } = req.body
    if (typeof payment_id !== 'string' || !pay.genuine(p.gateway_order, payment_id, signature ?? '')) throw new ApiError(400, 'We could not confirm that payment. If money left your account, this page will update by itself.')
    markPaid(p.gateway_order, payment_id)
    res.json(shapeOrder(myOrder(req)))
  })
  api.post('/orders/:code/check', signedIn, async (req, res) => {
    const p = payment(myOrder(req))
    if (p.status === 'created' && p.checked_at < Date.now() - 3000) await settle(p).catch(e => console.error(e.message))
    res.json(shapeOrder(myOrder(req)))
  })
  if (pay.mode === 'test') api.post('/orders/:code/pretend', signedIn, (req, res) => {
    const o = myOrder(req), p = payment(o)
    if (o.status !== 'unpaid') throw new ApiError(409, 'This order is not waiting for payment.')
    res.json(pay.payNow(p.gateway_order, p.amount))
  })
  api.post('/orders/:code/cancel', signedIn, (req, res) => {
    const o = myOrder(req)
    if (!['unpaid', 'placed'].includes(o.status)) throw new ApiError(409, 'The thela has already accepted this order, so it can no longer be cancelled here.')
    setStatus(o.id, 'cancelled', 'customer')
    res.json(shapeOrder(myOrder(req)))
  })
  api.post('/orders/:code/review', signedIn, (req, res) => {
    const o = myOrder(req)
    if (o.status !== 'delivered') throw new ApiError(409, 'You can rate an order once it is delivered.')
    if (db.get('SELECT 1 FROM reviews WHERE order_id = ?', o.id)) throw new ApiError(409, 'You have already rated this order.')
    db.run('INSERT INTO reviews (order_id, user_id, stall_id, rating, body, created_at) VALUES (?, ?, ?, ?, ?, ?)', o.id, req.user.id, o.stall_id,
      int(req.body.rating, 'Rating', 1, 5), text(req.body.body, 'Review', { min: 0, max: 500 }), Date.now())
    res.status(201).json(shapeOrder(o))
  })

  // ---- rider: the secret link is the key, so no account is needed. It dies when the order arrives. ----
  const rideOrder = (req) => {
    const o = db.get("SELECT o.* FROM rides r JOIN orders o ON o.id = r.order_id WHERE r.token = ? AND o.status = 'on_the_way'", req.params.token)
    if (!o) throw new ApiError(404, 'This delivery is finished, or the link is not complete.')
    return o
  }
  api.get('/ride/:token', (req, res) => {
    const o = rideOrder(req), s = shapeOrder(o)
    res.json({ code: o.code, stall: s.stall, address: s.address, items: s.items.map(i => ({ name: i.name, qty: i.qty })), note: o.note, total: s.bill.total, paid: s.pay?.status === 'paid', payment: o.payment, ride: s.ride })
  })
  api.post('/ride/:token/at', (req, res) => {
    const o = rideOrder(req), [lat, lng] = pin(req.body)
    if (lat == null) throw new ApiError(400, 'That location is not valid.')
    db.run('UPDATE rides SET lat = ?, lng = ?, seen_at = ? WHERE order_id = ?', lat, lng, Date.now(), o.id)
    res.json({ ok: true })
  })
  api.post('/ride/:token/delivered', (req, res) => { setStatus(rideOrder(req).id, 'delivered'); res.json({ ok: true }) })

  const BOOKING = 'SELECT b.*, s.name AS stall, s.slug, s.area FROM bookings b JOIN stalls s ON s.id = b.stall_id'
  api.get('/bookings', signedIn, (req, res) => res.json(db.all(`${BOOKING} WHERE b.user_id = ? ORDER BY b.date DESC, b.time DESC LIMIT 50`, req.user.id)))
  api.post('/bookings', signedIn, (req, res) => {
    const b = req.body, stall = stallFor(b.stall_id)
    if (!stall.seats) throw new ApiError(400, `${stall.name} has no seating.`)
    const people = int(b.people, 'People', 1, Math.min(stall.seats, 20))
    const at = /^\d{4}-\d\d-\d\d$/.test(b.date) && /^([01]\d|2[0-3]):[03]0$/.test(b.time) ? Date.parse(`${b.date}T${b.time}:00+05:30`) : NaN
    if (Number.isNaN(at)) throw new ApiError(400, 'Choose a date and time.')
    if (at < Date.now() || at > Date.now() + 31 * 864e5) throw new ApiError(400, 'Choose a time in the next 30 days.')
    const ph = phone(b.phone)
    db.tx(() => {
      const { taken } = db.get("SELECT COALESCE(SUM(people), 0) AS taken FROM bookings WHERE stall_id = ? AND date = ? AND time = ? AND status IN ('requested', 'confirmed')", stall.id, b.date, b.time)
      if (taken + people > stall.seats) throw new ApiError(409, stall.seats - taken > 0 ? `Only ${stall.seats - taken} seats are left at that time.` : 'That time is full. Choose another.')
      db.run('INSERT INTO bookings (user_id, stall_id, date, time, people, phone, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', req.user.id, stall.id, b.date, b.time, people, ph, Date.now())
    })
    res.status(201).json({ ok: true })
  })
  api.post('/bookings/:id/cancel', signedIn, (req, res) => {
    const { changes } = db.run("UPDATE bookings SET status = 'cancelled' WHERE id = ? AND user_id = ? AND status IN ('requested', 'confirmed')", Number(req.params.id), req.user.id)
    if (!changes) throw new ApiError(404, 'We could not find that booking.')
    res.json({ ok: true })
  })

  // ---- stall owners ----
  const stallInput = (b) => {
    const cuisines = (Array.isArray(b.cuisines) ? b.cuisines : String(b.cuisines ?? '').split(',')).map(c => String(c).trim()).filter(Boolean).slice(0, 4)
    if (!cuisines.length) throw new ApiError(400, 'Enter at least one type of food you sell.')
    if (cuisines.some(c => c.length > 30)) throw new ApiError(400, 'Keep each food type under 30 characters.')
    if (!/^#[0-9a-f]{6}$/i.test(b.color)) throw new ApiError(400, 'Choose an awning colour.')
    return [text(b.name, 'Thela name', { min: 3, max: 40 }), text(b.about, 'Description', { min: 0, max: 200 }), JSON.stringify(cuisines), area(b.area), image(b.image), b.color,
      int(b.prep_mins, 'Cooking time', 5, 90), int(b.cost_for_two, 'Cost for two', 20, 10000), int(b.seats, 'Seats', 0, 200)]
  }
  api.post('/partner/stalls', signedIn, (req, res) => {
    const v = stallInput(req.body)
    if (db.get('SELECT COUNT(*) AS n FROM stalls WHERE owner_id = ?', req.user.id).n >= 20) throw new ApiError(400, 'You have reached the limit of 20 thelas.')
    const base = v[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'thela'
    let slug = base
    for (let i = 2; db.get('SELECT 1 FROM stalls WHERE slug = ?', slug); i++) slug = `${base}-${i}`
    const { lastInsertRowid } = db.run('INSERT INTO stalls (name, about, cuisines, area, image, color, prep_mins, cost_for_two, seats, owner_id, slug, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', ...v, req.user.id, slug, Date.now())
    res.status(201).json({ id: lastInsertRowid, slug })
  })
  const partner = express.Router({ mergeParams: true })
  api.use('/partner/stalls/:id', signedIn, (req, res, next) => {
    req.stall = db.get('SELECT * FROM stalls WHERE id = ? AND owner_id = ?', Number(req.params.id) || 0, req.user.id)
    if (!req.stall) throw new ApiError(404, 'This is not one of your thelas.')
    next()
  }, partner)
  partner.get('/', (req, res) => {
    const id = req.stall.id
    const dayStart = Math.floor((Date.now() + 198e5) / 864e5) * 864e5 - 198e5 // midnight in India
    const done = db.all("SELECT bill FROM orders WHERE stall_id = ? AND status = 'delivered' AND created_at >= ?", id, dayStart)
    res.json({
      stall: shapeStall(db.get(`${STALL} WHERE s.id = ? GROUP BY s.id`, id)),
      items: db.all('SELECT * FROM items WHERE stall_id = ? ORDER BY section, id', id),
      orders: db.all("SELECT * FROM orders o WHERE stall_id = ? AND EXISTS (SELECT 1 FROM order_events e WHERE e.order_id = o.id AND e.status = 'placed') ORDER BY status IN ('delivered', 'cancelled'), created_at DESC LIMIT 60", id).map(o => ({ ...shapeOrder(o), rideToken: db.get('SELECT token FROM rides WHERE order_id = ?', o.id)?.token ?? null })),
      bookings: db.all('SELECT b.*, u.name FROM bookings b JOIN users u ON u.id = b.user_id WHERE b.stall_id = ? ORDER BY b.date DESC, b.time LIMIT 60', id),
      reviews: db.all('SELECT r.id, r.rating, r.body, r.reply, r.created_at, u.name FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.stall_id = ? ORDER BY r.created_at DESC LIMIT 60', id),
      today: { delivered: done.length, sales: done.reduce((s, o) => { const b = JSON.parse(o.bill); return s + b.subtotal - b.discount }, 0) },
    })
  })
  partner.put('/', (req, res) => {
    db.run('UPDATE stalls SET name = ?, about = ?, cuisines = ?, area = ?, image = ?, color = ?, prep_mins = ?, cost_for_two = ?, seats = ? WHERE id = ?', ...stallInput(req.body), req.stall.id)
    res.json({ ok: true })
  })
  partner.get('/insights', (req, res) => res.json(insights(db, req.stall.id, [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30)))
  partner.put('/reviews/:review/reply', (req, res) => {
    const { changes } = db.run('UPDATE reviews SET reply = ? WHERE id = ? AND stall_id = ?', text(req.body.reply, 'Reply', { min: 0, max: 400 }), Number(req.params.review), req.stall.id)
    if (!changes) throw new ApiError(404, 'That review no longer exists.')
    res.json({ ok: true })
  })
  partner.put('/open', (req, res) => {
    if (req.body.open && !db.get('SELECT 1 FROM items WHERE stall_id = ? AND available = 1', req.stall.id)) throw new ApiError(400, 'Add at least one dish before you open.')
    db.run('UPDATE stalls SET is_open = ? WHERE id = ?', req.body.open ? 1 : 0, req.stall.id)
    res.json({ ok: true })
  })
  const itemInput = (b) => [text(b.section, 'Menu section', { max: 40 }), text(b.name, 'Dish name', { max: 60 }), text(b.about, 'Description', { min: 0, max: 200 }),
    int(b.price, 'Price', 1, 10000), image(b.image), b.veg ? 1 : 0, b.bestseller ? 1 : 0, b.available === false ? 0 : 1]
  partner.post('/items', (req, res) => {
    db.run('INSERT INTO items (section, name, about, price, image, veg, bestseller, available, stall_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', ...itemInput(req.body), req.stall.id)
    res.status(201).json({ ok: true })
  })
  partner.put('/items/:item', (req, res) => {
    const { changes } = db.run('UPDATE items SET section = ?, name = ?, about = ?, price = ?, image = ?, veg = ?, bestseller = ?, available = ? WHERE id = ? AND stall_id = ?', ...itemInput(req.body), Number(req.params.item), req.stall.id)
    if (!changes) throw new ApiError(404, 'That dish no longer exists.')
    res.json({ ok: true })
  })
  partner.delete('/items/:item', (req, res) => {
    db.run('DELETE FROM items WHERE id = ? AND stall_id = ?', Number(req.params.item), req.stall.id)
    res.json({ ok: true })
  })
  partner.post('/orders/:code/status', (req, res) => {
    const o = db.get('SELECT * FROM orders WHERE code = ? AND stall_id = ?', req.params.code, req.stall.id)
    if (!o) throw new ApiError(404, 'We could not find that order.')
    const to = req.body.status
    const ok = to === 'cancelled' ? o.status === 'placed' : NEXT_STATUS[o.status] === to && !!to
    if (!ok) throw new ApiError(409, 'This order has already moved on. The list is now up to date.')
    setStatus(o.id, to, to === 'cancelled' ? 'thela' : null)
    res.json({ ok: true })
  })
  partner.post('/bookings/:booking/status', (req, res) => {
    if (!['confirmed', 'declined'].includes(req.body.status)) throw new ApiError(400, 'Confirm or decline the booking.')
    const { changes } = db.run("UPDATE bookings SET status = ? WHERE id = ? AND stall_id = ? AND status = 'requested'", req.body.status, Number(req.params.booking), req.stall.id)
    if (!changes) throw new ApiError(409, 'This booking was already answered or cancelled.')
    res.json({ ok: true })
  })

  api.use((req, res) => res.status(404).json({ error: 'Not found.' }))
  api.use((err, req, res, next) => {
    const status = err.status ?? 500
    if (status >= 500) console.error(err)
    res.status(status).json({ error: err instanceof ApiError ? err.message : status < 500 ? 'That request was not valid.' : 'Something broke on our side. Try again in a moment.' })
  })

  // ---- built website ----
  const dist = root + 'dist'
  if (existsSync(dist)) {
    app.use('/assets', express.static(dist + '/assets', { immutable: true, maxAge: '1y' }))
    app.use(express.static(dist))
    app.use((req, res) => res.sendFile('index.html', { root: dist }))
  }
  return app
}
