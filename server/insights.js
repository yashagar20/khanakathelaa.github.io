const DAY = 864e5, IST = 198e5
const dayOf = (ms) => Math.floor((ms + IST) / DAY)
const total = (orders) => {
  const sales = orders.reduce((s, o) => s + o.sales, 0), people = Map.groupBy(orders, o => o.user_id)
  return { sales, orders: orders.length, average: orders.length ? Math.round(sales / orders.length) : 0, customers: people.size }
}

/** Numbers for the owner's overview: this period against the same length of time before it. Days follow Indian time. */
export function insights(db, stallId, days) {
  const today = dayOf(Date.now()), first = today - days + 1, before = first - days
  const since = before * DAY - IST
  const all = db.all(`SELECT id, user_id, payment, created_at, json_extract(bill, '$.subtotal') - json_extract(bill, '$.discount') AS sales
    FROM orders WHERE stall_id = ? AND status = 'delivered' AND created_at >= ?`, stallId, since).map(o => ({ ...o, day: dayOf(o.created_at) }))
  const now = all.filter(o => o.day >= first), prev = all.filter(o => o.day < first)
  const series = (list, from) => Array.from({ length: days }, (_, i) => {
    const mine = list.filter(o => o.day === from + i)
    return { date: new Date((from + i) * DAY).toISOString().slice(0, 10), sales: mine.reduce((s, o) => s + o.sales, 0), orders: mine.length }
  })
  const hours = Array(24).fill(0)
  for (const o of now) hours[new Date(o.created_at + IST).getUTCHours()]++
  const start = first * DAY - IST
  const seenBefore = new Set(db.all("SELECT DISTINCT user_id FROM orders WHERE stall_id = ? AND status = 'delivered' AND created_at < ?", stallId, start).map(r => r.user_id))
  const people = Map.groupBy(now, o => o.user_id)
  return {
    days, now: { ...total(now), returning: [...people].filter(([id, list]) => seenBefore.has(id) || list.length > 1).length }, before: total(prev),
    series: series(now, first), previous: series(prev, before), hours,
    dishes: db.all(`SELECT l.name, SUM(l.qty) AS qty, SUM(l.qty * l.price) AS sales, MAX(i.image) AS image FROM order_items l JOIN orders o ON o.id = l.order_id LEFT JOIN items i ON i.id = l.item_id
      WHERE o.stall_id = ? AND o.status = 'delivered' AND o.created_at >= ? GROUP BY l.name ORDER BY qty DESC, sales DESC LIMIT 6`, stallId, start),
    payments: ['online', 'upi', 'cash'].map(k => ({ kind: k, orders: now.filter(o => o.payment === k).length })),
    declined: db.get("SELECT COUNT(*) AS n FROM orders WHERE stall_id = ? AND cancelled_by = 'thela' AND created_at >= ?", stallId, start).n,
  }
}
