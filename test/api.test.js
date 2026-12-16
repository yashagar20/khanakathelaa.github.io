import test from 'node:test'
import assert from 'node:assert/strict'
import { openDb } from '../server/db.js'
import { createApp } from '../server/app.js'
import { seedDemo, DEMO_LOGINS } from '../server/seed.js'

const db = openDb()
await seedDemo(db)
const server = createApp(db, { demo: DEMO_LOGINS }).listen(0)
test.after(() => server.close())
const base = () => `http://localhost:${server.address().port}/api`

function client() {
  let cookie = ''
  return async (method, path, body) => {
    const res = await fetch(base() + path, { method, headers: { cookie, ...(method !== 'GET' && { 'content-type': 'application/json' }) }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) })
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0]
    return { status: res.status, body: await res.json() }
  }
}
const loggedIn = async (who) => { const c = client(); assert.equal((await c('POST', '/login', DEMO_LOGINS[who])).status, 200); return c }
const setup = async () => {
  const c = await loggedIn('customer')
  const stall = (await c('GET', '/stalls/idli-ka-thela')).body
  const address_id = (await c('GET', '/addresses')).body[0].id
  return { c, stall, address_id, items: [{ id: stall.items[0].id, qty: 2 }] }
}
const order = async ({ c, stall, address_id, items }, extra = {}) => {
  const q = (await c('POST', '/quote', { stall_id: stall.id, items, area: 'Connaught Place', coupon: extra.coupon })).body
  return c('POST', '/orders', { stall_id: stall.id, items, address_id, payment: 'cash', total: q.bill.total, ...extra })
}

test('bill adds up and coupons apply', async () => {
  const s = await setup()
  const q = async (coupon) => (await client()('POST', '/quote', { stall_id: s.stall.id, items: s.items, area: 'Connaught Place', coupon })).body
  assert.deepEqual((await q()).bill, { subtotal: 240, discount: 0, gst: 12, delivery: 15, platform: 5, total: 272 })
  assert.deepEqual((await q('naya60')).bill, { subtotal: 240, discount: 120, gst: 6, delivery: 15, platform: 5, total: 146 })
  assert.equal((await q('FREEDEL')).bill.delivery, 0)
  assert.match((await q('THELA20')).couponError, /Add ₹9 more/)
  assert.match((await q('constructor')).couponError, /not a valid/)
})

test('order runs from placed to delivered, then can be rated once', async () => {
  const s = await setup(), owner = await loggedIn('owner')
  const { status, body: o } = await order(s)
  assert.equal(status, 201)
  const move = (to) => owner('POST', `/partner/stalls/${s.stall.id}/orders/${o.code}/status`, { status: to })
  assert.equal((await move('delivered')).status, 409)
  assert.equal((await s.c('POST', `/orders/${o.code}/review`, { rating: 5 })).status, 409)
  for (const st of ['accepted', 'cooking', 'on_the_way', 'delivered']) assert.equal((await move(st)).status, 200)
  assert.equal((await s.c('POST', `/orders/${o.code}/cancel`)).status, 409)
  assert.equal((await s.c('POST', `/orders/${o.code}/review`, { rating: 6 })).status, 400)
  assert.equal((await s.c('POST', `/orders/${o.code}/review`, { rating: 5, body: 'Good' })).status, 201)
  assert.equal((await s.c('POST', `/orders/${o.code}/review`, { rating: 5 })).status, 409)
  const { body } = await s.c('GET', `/orders/${o.code}`)
  assert.deepEqual(body.events.map(e => e.status), ['placed', 'accepted', 'cooking', 'on_the_way', 'delivered'])
  assert.equal((await order(s, { coupon: 'NAYA60' })).status, 400)
})

test('rejects tampered totals, bad quantities and sold out or foreign dishes', async () => {
  const s = await setup()
  assert.equal((await order(s, { total: 1 })).status, 409)
  for (const qty of [-1, 0, 1.5, 21, '2']) assert.equal((await s.c('POST', '/quote', { stall_id: s.stall.id, items: [{ id: s.items[0].id, qty }], area: 'Saket' })).status, 400)
  const other = (await s.c('GET', '/stalls/dosa-ka-thela')).body.items[0].id
  assert.equal((await order({ ...s, items: [...s.items, { id: other, qty: 1 }] })).status, 409)
  db.run('UPDATE stalls SET is_open = 0 WHERE id = ?', s.stall.id)
  assert.equal((await order(s)).status, 409)
  db.run('UPDATE stalls SET is_open = 1 WHERE id = ?', s.stall.id)
})

test('people cannot see or change what is not theirs', async () => {
  const s = await setup(), { body: o } = await order(s)
  const stranger = client()
  assert.equal((await stranger('GET', '/orders')).status, 401)
  assert.equal((await stranger('POST', '/signup', { name: 'New Person', email: 'New@x.in', phone: '98765 43210', password: 'longenough' })).status, 201)
  assert.equal((await stranger('GET', `/orders/${o.code}`)).status, 404)
  assert.equal((await stranger('GET', `/partner/stalls/${s.stall.id}`)).status, 404)
  assert.equal((await stranger('POST', '/orders', { stall_id: s.stall.id, items: s.items, address_id: s.address_id, payment: 'cash', total: 272 })).status, 400)
  assert.equal((await client()('POST', '/login', { email: 'new@x.in', password: 'wrongwrong' })).status, 401)
  const form = await fetch(base() + '/logout', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'x' })
  assert.equal(form.status, 415)
  assert.equal((await s.c('POST', `/orders/${o.code}/cancel`)).body.status, 'cancelled')
})

test('table booking respects seats', async () => {
  const s = await setup()
  const date = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10)
  const book = (people) => s.c('POST', '/bookings', { stall_id: s.stall.id, date, time: '19:30', people, phone: '9876543210' })
  assert.equal((await book(8)).status, 201)
  assert.equal((await book(5)).status, 409)
  assert.equal((await book(4)).status, 201)
})

test('a new owner can open a thela and sell', async () => {
  const c = client()
  await c('POST', '/signup', { name: 'Owner Two', email: 'two@x.in', phone: '9876543210', password: 'longenough' })
  const { status, body } = await c('POST', '/partner/stalls', { name: 'Chai Ka Thela', about: '', cuisines: 'Chai', area: 'Saket', color: '#123F73', prep_mins: 5, cost_for_two: 60, seats: 0 })
  assert.equal(status, 201)
  assert.equal((await c('PUT', `/partner/stalls/${body.id}/open`, { open: true })).status, 400)
  assert.equal((await c('POST', `/partner/stalls/${body.id}/items`, { section: 'Chai', name: 'Masala Chai', price: 20, veg: true })).status, 201)
  assert.equal((await c('PUT', `/partner/stalls/${body.id}/open`, { open: true })).status, 200)
  assert.ok((await c('GET', '/stalls?area=Saket')).body.some(x => x.name === 'Chai Ka Thela' && x.is_open))
})

test('phone code login', async () => {
  const c = client(), phone = '9812345678'
  const { body: { testCode: code } } = await c('POST', '/otp/send', { phone })
  assert.match(code, /^\d{6}$/)
  assert.equal((await c('POST', '/otp/send', { phone })).status, 429) // no SMS flooding
  const wrong = code === '000000' ? '111111' : '000000'
  assert.equal((await c('POST', '/otp/verify', { phone, code: wrong, name: 'X' })).status, 401)
  assert.equal((await c('POST', '/otp/verify', { phone, code })).body.needsName, true)
  const made = (await c('POST', '/otp/verify', { phone, code, name: 'Phone Person' })).body
  assert.equal(made.name, 'Phone Person'); assert.equal(made.email, '')
  assert.equal((await c('GET', '/me')).body.id, made.id)
  assert.equal((await client()('POST', '/otp/verify', { phone, code })).status, 401) // a code works once
  // Five wrong guesses kill a code, and a number merely typed at signup never opens that account.
  const p2 = '9000000000', right = (await c('POST', '/otp/send', { phone: p2 })).body.testCode
  assert.equal((await client()('POST', '/otp/verify', { phone: p2, code: right })).body.needsName, true)
  for (let i = 0; i < 5; i++) await c('POST', '/otp/verify', { phone: p2, code: right === '000000' ? '111111' : '000000' })
  assert.equal((await c('POST', '/otp/verify', { phone: p2, code: right })).status, 401)
})

test('rider link shares location only while the food is on the road', async () => {
  const s = await setup(), owner = await loggedIn('owner')
  const far = await s.c('POST', '/addresses', { label: 'Far', line: 'Somewhere far', area: 'Saket', phone: '9876543210', lat: 19.07, lng: 72.87 })
  assert.equal(far.status, 400)
  const home = (await s.c('POST', '/addresses', { label: 'Pinned', line: '5, Janpath', area: 'Connaught Place', phone: '9876543210', lat: '28.6300', lng: '77.2180' })).body[0]
  const { body: o } = await order({ ...s, address_id: home.id })
  assert.equal(o.ride, null)
  const move = (status) => owner('POST', `/partner/stalls/${s.stall.id}/orders/${o.code}/status`, { status })
  const mine = async () => (await s.c('GET', `/orders/${o.code}`)).body
  for (const st of ['accepted', 'cooking', 'on_the_way']) assert.equal((await move(st)).status, 200)
  const token = (await owner('GET', `/partner/stalls/${s.stall.id}`)).body.orders.find(x => x.code === o.code).rideToken
  assert.match(token, /^[a-f0-9]{32}$/)
  let seen = await mine()
  assert.ok(!JSON.stringify(seen).includes(token)) // customers must not be able to pose as the rider
  assert.deepEqual([seen.ride.at, seen.ride.to, seen.ride.exact], [null, [28.63, 77.218], true])
  const rider = client()
  assert.equal((await rider('GET', `/ride/${token}`)).body.address.line, '5, Janpath')
  assert.equal((await rider('GET', '/ride/' + '0'.repeat(32))).status, 404)
  for (const bad of [{}, { lat: 'x', lng: 1 }, { lat: 91, lng: 1 }, { lat: 28 }]) assert.equal((await rider('POST', `/ride/${token}/at`, bad)).status, 400)
  assert.equal((await rider('POST', `/ride/${token}/at`, { lat: 28.62, lng: 77.21 })).status, 200)
  seen = await mine()
  assert.deepEqual(seen.ride.at, [28.62, 77.21]); assert.ok(seen.ride.ago <= 2)
  assert.equal((await rider('POST', `/ride/${token}/delivered`)).status, 200)
  seen = await mine()
  assert.equal(seen.status, 'delivered'); assert.equal(seen.ride, null)
  assert.equal((await rider('POST', `/ride/${token}/at`, { lat: 28.62, lng: 77.21 })).status, 404)
  assert.equal(db.get('SELECT COUNT(*) AS n FROM rides').n, 0)
})

// ---- online payment, against a stand-in for Razorpay's API ----
const { razorpay } = await import('../server/pay.js')
const { createServer } = await import('node:http')
const { createHmac } = await import('node:crypto')
const hmac = (secret, body) => createHmac('sha256', secret).update(body).digest('hex')
const rz = { calls: [], paid: {}, refund: () => [200, { status: 'processed' }], down: false, n: 0 }
const fake = createServer(async (req, res) => {
  let raw = ''; for await (const c of req) raw += c
  const body = raw ? JSON.parse(raw) : null
  rz.calls.push({ method: req.method, url: req.url, body, headers: req.headers })
  const [status, out] = rz.down ? [500, {}]
    : req.headers.authorization !== 'Basic ' + Buffer.from('rzp_test_k:sec').toString('base64') ? [401, {}]
    : req.url === '/orders' ? [200, { id: 'order_' + ++rz.n }]
    : req.url.endsWith('/refund') ? rz.refund() : [200, { items: rz.paid[req.url.split('/')[2]] ?? [] }]
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(out))
}).listen(0)
const payApp = createApp(db, { demo: DEMO_LOGINS, pay: razorpay({ key: 'rzp_test_k', secret: 'sec', hook: 'hooksec', base: `http://localhost:${fake.address().port}` }) })
const payServer = payApp.listen(0)
test.after(() => { payServer.close(); fake.close() })
const viaPay = async (who) => {
  let cookie = ''
  const c = async (method, path, body, headers = {}) => {
    const res = await fetch(`http://localhost:${payServer.address().port}/api${path}`, { method, headers: { cookie, 'content-type': 'application/json', ...headers }, body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body ?? {}) })
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0]
    return { status: res.status, body: await res.json() }
  }
  if (who) await c('POST', '/login', DEMO_LOGINS[who])
  return c
}
const paySetup = async () => {
  const s = await setup(), c = await viaPay('customer'), owner = await viaPay('owner')
  const { body: o, status } = await order({ ...s, c }, { payment: 'online' })
  const view = async () => (await c('GET', `/orders/${o.code}`)).body
  const seen = async () => (await owner('GET', `/partner/stalls/${s.stall.id}`)).body.orders.some(x => x.code === o.code)
  const move = (st) => owner('POST', `/partner/stalls/${s.stall.id}/orders/${o.code}/status`, { status: st })
  return { ...s, c, o, status, view, seen, move, rzp: o.pay?.checkout.order_id }
}
const hook = async (event, entity, secret = 'hooksec') => {
  const raw = JSON.stringify({ event, payload: { payment: { entity } } })
  return (await (await viaPay())('POST', '/pay/webhook', raw, { 'x-razorpay-signature': hmac(secret, raw) })).status
}

test('an online order reaches the thela only after a genuine payment', async () => {
  const p = await paySetup()
  assert.equal(p.status, 201)
  assert.equal((await p.view()).status, 'unpaid')
  const asked = rz.calls.findLast(c => c.url === '/orders').body
  assert.deepEqual([asked.amount, asked.currency, asked.receipt, asked.payment.capture], [p.o.bill.total * 100, 'INR', p.o.code, 'automatic'])
  assert.equal(await p.seen(), false)
  assert.equal((await p.move('accepted')).status, 409)
  const paid = (payment_id, signature) => p.c('POST', `/orders/${p.o.code}/paid`, { payment_id, signature })
  for (const bad of [undefined, '', 'x', hmac('wrong', `${p.rzp}|pay_1`), hmac('sec', `order_other|pay_1`)]) assert.equal((await paid('pay_1', bad)).status, 400)
  assert.equal((await p.c('POST', `/orders/${p.o.code}/pretend`)).status, 404) // the test button never exists with real keys
  assert.equal((await p.view()).status, 'unpaid')
  assert.equal((await paid('pay_1', hmac('sec', `${p.rzp}|pay_1`))).body.status, 'placed')
  assert.equal(await hook('payment.captured', { id: 'pay_1', order_id: p.rzp, amount: asked.amount }), 200) // reported twice, counted once
  const v = await p.view()
  assert.deepEqual([v.pay.status, v.events.length, v.pay.checkout], ['paid', 1, undefined])
  assert.equal(await p.seen(), true)
  // The thela declines: the full amount goes back, once.
  assert.equal((await p.move('cancelled')).status, 200)
  await new Promise(r => setTimeout(r, 100)); await payApp.locals.sweep()
  const refunds = rz.calls.filter(c => c.url === '/payments/pay_1/refund')
  assert.equal(refunds.length, 1); assert.equal(refunds[0].body.amount, asked.amount); assert.match(refunds[0].headers['x-refund-idempotency'], /^[\w-]{10,}$/)
  assert.equal((await p.view()).pay.status, 'refunded')
})

test('webhook: forged or wrong-amount messages are ignored, real ones count', async () => {
  const p = await paySetup(), amount = p.o.bill.total * 100
  assert.equal(await hook('payment.captured', { id: 'pay_2', order_id: p.rzp, amount }, 'guess'), 400)
  assert.equal(await hook('payment.failed', { id: 'pay_2', order_id: p.rzp, amount }), 200)
  assert.equal(await hook('payment.captured', { id: 'pay_2', order_id: p.rzp, amount: 100 }), 200)
  assert.equal((await p.view()).status, 'unpaid')
  assert.equal(await hook('payment.captured', { id: 'pay_2', order_id: p.rzp, amount }), 200)
  assert.equal((await p.view()).status, 'placed')
})

test('money that arrives after cancelling is sent back, and a failed refund is retried safely', async () => {
  const p = await paySetup(), amount = p.o.bill.total * 100
  assert.equal((await p.c('POST', `/orders/${p.o.code}/cancel`)).body.status, 'cancelled')
  rz.refund = () => [500, {}]
  await hook('payment.captured', { id: 'pay_3', order_id: p.rzp, amount })
  await new Promise(r => setTimeout(r, 100))
  assert.deepEqual([(await p.view()).status, (await p.view()).pay.status], ['cancelled', 'refund_due'])
  assert.equal(await p.seen(), false)
  rz.refund = () => [400, { error: { description: 'The payment has been fully refunded already.' } }]
  db.run('UPDATE payments SET checked_at = 0 WHERE payment_id = ?', 'pay_3')
  await payApp.locals.sweep()
  const keys = rz.calls.filter(c => c.url === '/payments/pay_3/refund').map(c => c.headers['x-refund-idempotency'])
  assert.equal(keys.length, 2); assert.equal(keys[0], keys[1])
  assert.equal((await p.view()).pay.status, 'refunded')
  rz.refund = () => [200, { status: 'processed' }]
})

test('unpaid orders close after 15 minutes, unless Razorpay says they were paid', async () => {
  const a = await paySetup(), b = await paySetup()
  const old = () => db.run('UPDATE orders SET created_at = ? WHERE code IN (?, ?)', Date.now() - 16 * 60e3, a.o.code, b.o.code)
  old(); rz.down = true; await payApp.locals.sweep(); rz.down = false
  assert.equal((await a.view()).status, 'unpaid') // not closed while Razorpay cannot be asked
  rz.paid[b.rzp] = [{ id: 'pay_4', status: 'captured', amount: b.o.bill.total * 100 }]
  await payApp.locals.sweep()
  assert.deepEqual([(await a.view()).status, (await a.view()).cancelled_by, (await b.view()).status], ['cancelled', 'unpaid', 'placed'])
  rz.down = true
  const s = await setup(), c = await viaPay('customer'), before = db.get('SELECT COUNT(*) AS n FROM orders').n
  assert.equal((await order({ ...s, c }, { payment: 'online' })).status, 502)
  assert.equal(db.get('SELECT COUNT(*) AS n FROM orders').n, before)
  rz.down = false
})

test('insights add up, belong to the owner, and compare with the period before', async () => {
  const s = await setup(), owner = await loggedIn('owner'), id = s.stall.id
  const read = async (d) => (await owner('GET', `/partner/stalls/${id}/insights?days=${d}`)).body
  const start = await read(7)
  const { body: o } = await order(s)
  for (const status of ['accepted', 'cooking', 'on_the_way', 'delivered']) await owner('POST', `/partner/stalls/${id}/orders/${o.code}/status`, { status })
  const now = await read(7), sales = o.bill.subtotal - o.bill.discount
  assert.equal(now.now.sales - start.now.sales, sales); assert.equal(now.now.orders - start.now.orders, 1)
  assert.equal(now.series.length, 7); assert.equal(now.series.reduce((t, d) => t + d.sales, 0), now.now.sales)
  assert.equal(now.hours.reduce((a, b) => a + b), now.now.orders)
  db.run('UPDATE orders SET created_at = ? WHERE code = ?', Date.now() - 8 * 864e5, o.code)
  const later = await read(7)
  assert.equal(later.now.sales, start.now.sales); assert.equal(later.before.sales - start.before.sales, sales)
  assert.equal((await s.c('GET', `/partner/stalls/${id}/insights`)).status, 404)
})

test('photos: only real images from signed-in people', async () => {
  const up = (cookie, bytes, type = 'image/jpeg') => fetch(base() + '/partner/photos', { method: 'POST', headers: { 'content-type': type, cookie }, body: bytes })
  const login = await fetch(base() + '/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(DEMO_LOGINS.owner) })
  const cookie = login.headers.get('set-cookie').split(';')[0], jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
  assert.equal((await up('', jpg)).status, 401)
  assert.equal((await up(cookie, '<svg onload=alert(1)>')).status, 400)
  assert.equal((await up(cookie, jpg, 'text/html')).status, 400)
  assert.equal((await up(cookie, Buffer.alloc(3e6, 255))).status, 413)
  const { name } = await (await up(cookie, jpg)).json()
  const got = await fetch(`${base()}/photos/${name}`)
  assert.equal(got.headers.get('content-type'), 'image/jpeg'); assert.deepEqual(Buffer.from(await got.arrayBuffer()), jpg)
  const s = await setup(), owner = await loggedIn('owner'), dish = { section: 'New', name: 'Photo dish', price: 50, veg: true }
  assert.equal((await owner('POST', `/partner/stalls/${s.stall.id}/items`, { ...dish, image: name })).status, 201)
  assert.equal((await owner('POST', `/partner/stalls/${s.stall.id}/items`, { ...dish, image: 'u-nope' })).status, 400)
})

test('profile, password change signs out other devices, and owners can reply to reviews', async () => {
  const a = client(), b = client(), me = { email: 'pw@x.in', password: 'firstpass' }
  await a('POST', '/signup', { name: 'Pw', phone: '9876543210', ...me }); await b('POST', '/login', me)
  assert.equal((await a('PUT', '/me', { name: 'New Name', phone: '9123456780' })).body.name, 'New Name')
  assert.equal((await a('PUT', '/me/password', { current: 'wrong', next: 'secondpass' })).status, 400)
  assert.equal((await a('PUT', '/me/password', { current: 'firstpass', next: 'secondpass' })).status, 200)
  assert.ok((await a('GET', '/me')).body); assert.equal((await b('GET', '/me')).body, null)
  const s = await setup(), owner = await loggedIn('owner'), id = s.stall.latest[0].id, other = (await s.c('GET', '/stalls/dosa-ka-thela')).body.latest[0].id
  assert.equal((await owner('PUT', `/partner/stalls/${s.stall.id}/reviews/${id}/reply`, { reply: 'Thank you!' })).status, 200)
  assert.equal((await owner('PUT', `/partner/stalls/${s.stall.id}/reviews/${other}/reply`, { reply: 'x' })).status, 404)
  assert.equal((await s.c('GET', '/stalls/idli-ka-thela')).body.latest.find(r => r.id === id).reply, 'Thank you!')
})

test('google login trusts only notes signed for this site, and never takes over a password account', async () => {
  const { generateKeyPairSync, sign } = await import('node:crypto')
  const a = generateKeyPairSync('rsa', { modulusLength: 2048 }), b = generateKeyPairSync('rsa', { modulusLength: 2048 }), now = Math.floor(Date.now() / 1000)
  const note = (claims = {}, key = a, head = {}) => {
    const e = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
    const t = `${e({ alg: 'RS256', kid: 'k1', ...head })}.${e({ iss: 'https://accounts.google.com', aud: 'mine', sub: '1', email: 'G@x.in', email_verified: true, name: 'Gita', iat: now, exp: now + 3600, ...claims })}`
    return `${t}.${sign('RSA-SHA256', Buffer.from(t), key.privateKey).toString('base64url')}`
  }
  const start = (google) => { const s = createApp(db, { google }).listen(0); return { s, url: `http://localhost:${s.address().port}/api` } }
  const live = start({ mode: 'live', clientId: 'mine', fetchKeys: async () => [{ ...a.publicKey.export({ format: 'jwk' }), kid: 'k1' }] }), off = start({ mode: 'off' })
  const go = async (credential, password, url = live.url) => { const r = await fetch(url + '/google', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ credential, password }) }); return { status: r.status, body: await r.json(), cookie: r.headers.get('set-cookie') } }
  try {
    for (const wrong of [note({}, b), note({ aud: 'other' }), note({ iss: 'https://evil.test' }), note({ exp: now - 100 }), note({ email_verified: false }), note({}, a, { alg: 'none' }), note({}, a, { kid: 'k2' }), 'junk', undefined])
      assert.equal((await go(wrong)).status, 401)
    const first = await go(note())
    assert.equal(first.status, 200); assert.equal(first.body.email, 'g@x.in'); assert.equal(first.body.hasPassword, false); assert.ok(first.cookie)
    assert.equal((await go(note({ email: 'changed@x.in' }))).body.id, first.body.id)
    await client()('POST', '/signup', { name: 'Old', email: 'old@x.in', phone: '9876543210', password: 'oldpassword' })
    const asks = await go(note({ sub: '2', email: 'old@x.in' }))
    assert.equal(asks.body.needsPassword, true); assert.equal(asks.cookie, null)
    assert.equal((await go(note({ sub: '2', email: 'old@x.in' }), 'wrong-one')).status, 401)
    assert.equal((await go(note({ sub: '2', email: 'old@x.in' }), 'oldpassword')).body.name, 'Old')
    assert.equal((await go(note({ sub: '2', email: 'old@x.in' }))).body.name, 'Old')
    assert.equal((await go('x', '', off.url)).status, 503)
  } finally { live.s.close(); off.s.close() }
})

test('collections belong to one person, and pairs only count dishes really ordered together', async () => {
  const s = await setup(), other = await loggedIn('owner'), me = await loggedIn('customer')
  const made = await me('POST', '/collections', { name: 'Late night', stall_id: s.stall.id })
  assert.equal(made.status, 201); const c = made.body.at(-1); assert.deepEqual(c.stalls, [s.stall.id])
  assert.equal((await me('POST', '/collections', { name: 'late NIGHT' })).status, 409)
  assert.equal((await me('POST', '/collections', { name: 'bookmarks' })).status, 409)
  assert.equal((await other('PUT', `/collections/${c.id}`, { stall_id: s.stall.id, saved: false })).status, 404)
  assert.equal((await other('DELETE', `/collections/${c.id}`)).status, 404)
  assert.deepEqual((await me('PUT', `/collections/${c.id}`, { stall_id: s.stall.id, saved: false })).body.at(-1).stalls, [])
  assert.equal((await me('DELETE', `/collections/${c.id}`)).body.some(x => x.id === c.id), false)
  assert.ok(Array.isArray(s.stall.together)); assert.ok(s.stall.together.every(p => p.n >= 10 && p.a !== p.b))
})

test('the food finder reads budget, veg and dish names, and says so when nothing matches', async () => {
  const { suggest } = await import('../client/src/ask.js')
  const trip = { reachable: true, mins: 25, km: 1 }, stall = (id, cuisines, dishes) => ({ id, name: `T${id}`, cuisines, is_open: true, rating: 4.5, trip, dishes: dishes.map(([name, price, veg], i) => ({ id: id * 10 + i, name, price, veg, image: '', bestseller: 0 })) })
  const all = [stall(1, ['Dosa'], [['Masala Dosa', 170, 1], ['Dosa', 150, 1]]), stall(2, ['Biryani'], [['Chicken Biryani', 260, 0], ['Veg Biryani', 210, 1]]), stall(3, ['Desserts'], [['Kulfi', 60, 1]])]
  const names = (t, o) => suggest(t, all, o).picks.map(p => p.dish.name)
  assert.deepEqual(names('dosa under 160'), ['Dosa']); assert.deepEqual(names('veg biryani'), ['Veg Biryani'])
  assert.deepEqual(names('biryani', { veg: true }), ['Veg Biryani']); assert.deepEqual(names('something sweet'), ['Kulfi'])
  const dear = suggest('biryani under 100', all); assert.equal(dear.exact, false); assert.equal(dear.picks[0].dish.name, 'Veg Biryani')
  const dinner = suggest('veg dinner under 200', all); assert.ok(dinner.exact && dinner.picks.every(p => p.dish.veg && p.dish.price <= 200 && !p.stall.cuisines.some(c => /fruit/i.test(c))))
  const others = suggest('veg dinner under 200', all, { skip: [dinner.picks[0].dish.id] }); assert.ok(others.picks.every(p => p.dish.id !== dinner.picks[0].dish.id))
  const none = suggest('pizza', all); assert.equal(none.exact, false); assert.match(none.say, /pizza/); assert.ok(none.picks.length)
  assert.deepEqual(suggest('dosa', all.map(s => ({ ...s, is_open: false }))).picks, [])
})
