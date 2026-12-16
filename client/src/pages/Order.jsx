import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Printer, Star } from 'lucide-react'
import { api, kmBetween, useLoad, useStore } from '../store.jsx'
import { openRazorpay } from '../pay.js'
import { clock, Dialog, Form, Loading, PageHead, Printed, Problem, rs, STATUS, useTitle, VegMark, when } from '../ui.jsx'
import { Bill } from './Checkout.jsx'

const STEPS = ['placed', 'accepted', 'cooking', 'on_the_way', 'delivered']
const HEAD = { unpaid: 'Finish paying to send your order', placed: 'Waiting for the thela to accept', accepted: 'The thela has your order', cooking: 'Your food is cooking', on_the_way: 'Your food is on the way', delivered: 'Delivered. Enjoy your food.', cancelled: 'This order was cancelled' }

export function useReorder() {
  const { fillCart, say } = useStore(), nav = useNavigate()
  return async (o) => {
    try {
      const s = await api('GET', `/stalls/${o.stall.slug}`)
      const items = o.items.flatMap(l => { const i = s.items.find(x => x.id === l.id && x.available); return i ? [{ id: i.id, name: i.name, price: i.price, veg: i.veg, qty: l.qty }] : [] })
      if (!items.length) return say('None of those dishes are on the menu today.')
      if (items.length < o.items.length) say('Some dishes are sold out, so we left them out.')
      if (fillCart(s, items)) nav('/cart')
    } catch (e) { say(e.message) }
  }
}

const LiveMap = lazy(() => import('../LiveMap.jsx')) // the map library only loads when there is a rider to show

function Tracking({ ride, stall }) {
  const { at, to, exact, ago } = ride
  const km = at && kmBetween(at, to) * 1.3 // roads are longer than straight lines
  const near = !at ? 'Waiting for the rider to turn on their location.'
    : ago > 60 ? `Rider last seen ${ago < 120 ? 'a minute' : `${Math.round(ago / 60)} minutes`} ago. The map updates when their phone reconnects.`
    : km < 0.15 ? 'Your rider is almost at your door.'
    : `Your rider is about ${km < 1 ? `${Math.ceil(km * 10) * 100} m` : `${km.toFixed(1)} km`} away, roughly ${Math.max(1, Math.ceil(km * 3))} min.`
  return <section className="tracking"><h2>Track your rider</h2><p role="status">{near}</p>
    <Suspense fallback={<div className="map" />}><LiveMap ride={ride} image={stall.image} /></Suspense>
    <small className="soft">{exact ? 'The thela’s pin marks its area.' : 'Pins mark the middle of each area. Pin your exact spot when you add an address for a closer match.'}</small></section>
}

/** Opens the payment window, then lets the server decide whether the money really arrived. */
function PayBox({ order, reload }) {
  const { config, user, say } = useStore(), { state, pathname } = useLocation(), nav = useNavigate()
  const [busy, setBusy] = useState(false), [error, setError] = useState(null), [testing, setTesting] = useState(null), opened = useRef(false)
  const path = `/orders/${order.code}`
  const pay = async () => {
    setBusy(true); setError(null)
    try {
      const proof = config.pay === 'test' ? await new Promise(done => setTesting(() => done)) : await openRazorpay(order, user)
      setTesting(null)
      // Closed without proof: ask anyway, because a UPI payment can go through after the window closes.
      const now = proof ? await api('POST', `${path}/paid`, proof) : await api('POST', `${path}/check`)
      if (now.status === 'placed') say('Payment received. Order sent.')
      else if (now.status === 'unpaid') setError('The payment did not go through. You can try again.')
    } catch (e) { setTesting(null); setError(e.message) }
    await reload(); setBusy(false)
  }
  useEffect(() => { if (state?.pay && !opened.current) { opened.current = true; nav(pathname, { replace: true, state: null }); pay() } }, [])
  return (
    <section className="paybox">
      <p>The thela gets your order as soon as you pay. We hold it until <b>{clock(order.pay.until)}</b>.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn wide" disabled={busy} onClick={pay}>{busy ? 'Waiting for payment…' : `Pay ${rs(order.pay.amount)}`}</button>
      {testing && <Dialog className="small" title="Test payment" onClose={() => testing(null)}>
        <p>This stands in for the Razorpay window until you add your keys. No money moves.</p>
        <div className="form-actions end"><button className="btn plain" onClick={() => testing(null)}>Close without paying</button>
          <button className="btn" onClick={() => api('POST', `${path}/pretend`).then(testing, e => { setError(e.message); testing(null) })}>Pay {rs(order.pay.amount)}</button></div>
      </Dialog>}
    </section>
  )
}

const REFUND = { refund_due: 'Your refund of AMOUNT is being sent.', refunded: 'Your refund of AMOUNT has been sent. Banks usually take 5 to 7 working days to show it.' }
const refundNote = (o) => REFUND[o.pay?.status]?.replace('AMOUNT', rs(o.pay.amount)) ?? 'You have not been charged.'
const cancelNote = (o) => (o.cancelled_by === 'unpaid' ? 'It was not paid for in time.' : o.cancelled_by === 'thela' ? `${o.stall.name} could not take it this time.` : 'You cancelled it.') + ' ' + refundNote(o)
const payNote = (o) => o.status === 'cancelled' ? refundNote(o) : o.status === 'unpaid' ? 'Not paid yet.' : o.payment === 'online' ? 'Paid online.' : `${o.status === 'delivered' ? 'Paid' : 'Pay'} by ${o.payment === 'upi' ? 'UPI' : 'cash'} on delivery.`

export default function Order() {
  const { code } = useParams(), { say } = useStore(), reorder = useReorder()
  const { data: o, error, reload } = useLoad(`/orders/${encodeURIComponent(code)}`, 5000)
  const [stars, setStars] = useState(0), [printing, setPrinting] = useState(false)
  useTitle(`Order ${code}`)
  if (error && !o) return <Problem error={error} retry={reload} />
  if (!o) return <Loading what="Finding your order" />
  const at = STEPS.indexOf(o.status), live = at >= 0 && at < 4
  const act = async (path, body, done) => { await api('POST', `/orders/${o.code}/${path}`, body); await reload(); say(done) }
  return (
    <div className="page checkout">
      <PageHead title={o.stall.name} sub={`Order ${o.code}`} to="/account/orders" />
      <div>
        <div className={`status ${o.status}`} role="status">
          <h1 key={o.status}>{HEAD[o.status]}</h1>
          <p>{live ? <>Should reach you around <b>{clock(o.created_at + o.eta_mins * 6e4)}</b>.</> : o.status === 'cancelled' ? cancelNote(o) : `From ${o.stall.name}`}</p>
        </div>
        {at >= 0 && (
          <>
             <div className={`road ${live && at > 0 ? 'moving' : ''}`} aria-hidden="true" style={{ '--at': at / 4 }}><img src="/cut/delivery.webp" alt="" /></div>
            <ol className="steps">{STEPS.map((s, i) => { const e = o.events.find(x => x.status === s); return <li key={s} className={i <= at ? 'done' : ''} aria-current={i === at ? 'step' : undefined}><b>{s === 'placed' ? 'Order sent' : STATUS[s]}</b><span className="soft">{e ? clock(e.at) : ''}</span></li> })}</ol>
          </>
        )}
        {o.ride && <Tracking ride={o.ride} stall={o.stall} />}
        {o.status === 'unpaid' && <PayBox order={o} reload={reload} />}
        {['unpaid', 'placed'].includes(o.status) && <p><button className="btn plain" onClick={() => act('cancel', {}, 'Order cancelled').catch(e => { say(e.message); reload() })}>Cancel order</button> <span className="soft">You can cancel until the thela accepts.{o.pay?.status === 'paid' && ' You get a full refund.'}</span></p>}
        {o.status === 'delivered' && !o.review && (
          <section className="rate"><h2>How was it?</h2>
            <Form submit="Post review" onSubmit={v => { if (!stars) throw new Error('Choose a star rating first.'); return act('review', { rating: stars, body: v.body }, 'Review posted') }}>
              <div className="starpick" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map(n => <label key={n}><input type="radio" name="stars" checked={stars === n} onChange={() => setStars(n)} /><span className="sr">{n} out of 5</span><Star size={34} fill={n <= stars ? 'currentColor' : 'none'} /></label>)}</div>
              <label className="field">Anything to add? (optional)<textarea name="body" rows={3} maxLength={500} /></label>
            </Form></section>
        )}
        {o.review && <p className="good">You gave this order {o.review.rating} out of 5.{o.review.body && ` “${o.review.body}”`}</p>}
        <section><h2>Delivering to</h2><p>{o.address.name}, {o.address.phone}<br />{o.address.line}, {o.address.area}{o.address.landmark && `. ${o.address.landmark}`}</p></section>
      </div>
      <aside>
        <div className="slip">
          <h2><Link to={`/thela/${o.stall.slug}`}>{o.stall.name}</Link></h2>
          <p className="soft">Order {o.code}, {when(o.created_at)}</p>
          {o.items.map((i, n) => <div key={n} className="line"><VegMark veg={i.veg} /><span>{i.qty} × {i.name}</span><span className="num">{rs(i.price * i.qty)}</span></div>)}
          {o.note && <p>Note: {o.note}</p>}
          <Bill bill={o.bill} />
          <p className="soft">{payNote(o)}</p>
          {['delivered', 'cancelled'].includes(o.status) && <button className="btn wide" onClick={() => reorder(o)}>Order again</button>}
          {o.status === 'delivered' && <button className="btn plain wide" onClick={() => setPrinting(true)}><Printer size={18} />Print or save receipt</button>}
        </div>
        {printing && <Printed onDone={() => setPrinting(false)}><h1>khana ka thela</h1><p>Order {o.code}<br />{when(o.created_at)}<br />{o.stall.name}, {o.stall.area}</p>
          <ul>{o.items.map((i, n) => <li key={n}><span>{i.qty} × {i.name}</span><span>{rs(i.price * i.qty)}</span></li>)}</ul><Bill bill={o.bill} /><p>{payNote(o)}</p><p>Delivered to {o.address.name}<br />{o.address.line}, {o.address.area}</p></Printed>}
      </aside>
    </div>
  )
}
