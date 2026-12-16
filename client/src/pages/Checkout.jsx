import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BadgePercent, Banknote, ChevronDown, ChevronRight, ChevronUp, CirclePlus, MapPin, NotebookPen, Phone, Plus, QrCode, ReceiptText, Smartphone, Timer } from 'lucide-react'
import { api, useLoad, useStore } from '../store.jsx'
import { still } from '../motion.js'
import { AddressForm, Dialog, Empty, Food, PageHead, rs, Stepper, useBestCoupon, useTitle, VegMark } from '../ui.jsx'

export function Bill({ bill }) {
  return (
    <dl className="bill">
      <div><dt>Dishes</dt><dd>{rs(bill.subtotal)}</dd></div>
      {bill.discount > 0 && <div className="good"><dt>Coupon</dt><dd>−{rs(bill.discount)}</dd></div>}
      <div><dt>Delivery</dt><dd>{bill.delivery ? rs(bill.delivery) : 'Free'}</dd></div>
      <div><dt>GST (5%)</dt><dd>{rs(bill.gst)}</dd></div>
      <div><dt>Platform fee</dt><dd>{rs(bill.platform)}</dd></div>
      <div className="total"><dt>To pay</dt><dd>{rs(bill.total)}</dd></div>
    </dl>
  )
}

const PAY = { online: ['Pay now', 'UPI, card, net banking or wallet', Smartphone], cash: ['Cash on delivery', 'Keep change ready if you can', Banknote], upi: ['UPI on delivery', 'Scan the rider’s QR code at your door', QrCode] }

/** Paper bits for a coupon that just worked. They fall off the screen; nothing fades. */
function confetti() {
  if (still()) return
  const box = document.createElement('div'); box.className = 'confetti'; box.ariaHidden = 'true'; document.body.append(box)
  const runs = Array.from({ length: 44 }, (_, i) => {
    const bit = document.createElement('i'), x = (Math.random() - .5) * innerWidth * .9
    bit.style.background = ['#45C47D', '#F3D796', '#F2455D', '#5B9BFF', '#B28CFF'][i % 5]; box.append(bit)
    return bit.animate({ transform: ['none', `translate(${x * .7}px, ${-160 - Math.random() * 260}px) rotate(${x}deg)`, `translate(${x}px, ${innerHeight}px) rotate(${x * 5}deg)`] }, { duration: 1500 + Math.random() * 900, easing: 'cubic-bezier(.2, .6, .5, 1)', fill: 'forwards' }).finished
  })
  Promise.allSettled(runs).then(() => box.remove())
}

export default function Checkout() {
  useTitle('Cart')
  const { cart, setCart, clearCart, user, setUser, area, setArea, config, say, setAuth, veg } = useStore()
  const nav = useNavigate(), best = useBestCoupon()
  const addr = useLoad(user ? '/addresses' : null), menu = useLoad(cart.stall ? `/stalls/${cart.stall.slug}?area=${encodeURIComponent(area)}` : null)
  const [list, setList] = useState(null), [picked, setPicked] = useState(null), [sheet, setSheet] = useState(null) // address, add, pay, bill, coupons or note
  const [coupon, setCoupon] = useState(null), [typed, setTyped] = useState('') // null: use the best one that fits
  const [quote, setQuote] = useState(null), [error, setError] = useState(null), [busy, setBusy] = useState(false)
  const [payment, setPayment] = useState('cash'), [note, setNote] = useState(''), [tab, setTab] = useState('Popular')
  const seq = useRef(0), cheered = useRef(null), code = coupon ?? (best?.saves ? best.code : '')

  useEffect(() => { if (addr.data) { setList(addr.data); setPicked(p => p ?? (addr.data.find(a => a.area === area) ?? addr.data[0])?.id ?? null) } }, [addr.data])
  const address = list?.find(a => a.id === picked), to = address?.area ?? area
  const load = useCallback(async () => {
    if (!cart.items.length) return
    const n = ++seq.current
    try { const q = await api('POST', '/quote', { stall_id: cart.stall.id, items: cart.items.map(i => ({ id: i.id, qty: i.qty })), area: to, coupon: code }); if (n === seq.current) { setQuote(q); setError(null) } }
    catch (e) { if (n === seq.current) { setQuote(null); setError(e.message) } }
  }, [cart, to, code, user])
  useEffect(() => { load(); return () => { seq.current++ } }, [load])
  const applied = quote?.coupon
  useEffect(() => { if (applied && cheered.current !== applied) { cheered.current = applied; confetti() } }, [applied])

  if (!cart.items.length) return <div className="page"><PageHead title="Cart" /><Empty title="Your cart is empty" image="delivery">Pick a thela and add a dish or two.</Empty></div>

  const gone = quote?.unavailable ?? [], bill = quote?.bill, trip = quote?.trip, before = bill && bill.total + bill.discount
  const freed = applied && config.coupons.find(c => c.code === applied)?.freeDelivery ? trip.fee : 0, saved = bill ? bill.discount || freed : 0
  const blocked = !quote ? null : !quote.is_open ? `${cart.stall.name} is closed right now.` : !trip.reachable ? `${cart.stall.name} does not deliver to ${to}. Choose another address.` : null
  const place = async () => {
    setBusy(true); setError(null)
    try {
      const o = await api('POST', '/orders', { stall_id: cart.stall.id, items: cart.items.map(i => ({ id: i.id, qty: i.qty })), address_id: picked, coupon: quote.coupon, payment, note, total: bill.total })
      nav(`/order/${o.code}`, { replace: true, state: { pay: payment === 'online' } }); clearCart(); setUser(u => ({ ...u, ordered: true }))
    } catch (e) { await load(); setError(e.message); setBusy(false) }
  }
  const chooseAddress = () => user ? setSheet(list?.length ? 'address' : 'add') : setAuth('login')
  const use = (c) => { setTyped(c); setCoupon(c); setSheet(null) }
  const extras = (menu.data?.items ?? []).filter(i => i.available && (!veg || i.veg) && !cart.items.some(c => c.id === i.id))
  const tabs = new Map([['Popular', [...extras].sort((a, b) => b.sold - a.sold).slice(0, 10)], ...Map.groupBy(extras, i => i.section)]), shelf = tabs.get(tab) ?? tabs.get('Popular')
  const PayIcon = PAY[payment][2]
  return (
    <div className="page checkout">
      <PageHead title={cart.stall.name} to={`/thela/${cart.stall.slug}`} sub={<button onClick={chooseAddress}>{trip?.reachable ? `${trip.mins} mins to ` : 'Delivering to '}<b>{address?.label ?? to}</b>{address && <i> | {address.line}</i>}<ChevronDown size={15} /></button>} />
      {saved > 0 && <p className="saved-strip" key={saved}><BadgePercent size={19} aria-hidden="true" />You saved {rs(saved)} on this order</p>}

      <section className="group padded">
        {cart.items.map(i => {
          const live = quote?.lines.find(l => l.id === i.id), out = gone.some(g => g.id === i.id)
          return <div key={i.id} className={`line ${out ? 'sold' : ''}`}><VegMark veg={i.veg} /><span>{i.name}{out && <b className="error"> Sold out</b>}</span><Stepper stall={cart.stall} item={i} /><span className="num">{rs((live?.price ?? i.price) * i.qty)}</span></div>
        })}
        {gone.length > 0 && <button className="btn plain" onClick={() => setCart(c => { const items = c.items.filter(i => !gone.some(g => g.id === i.id)); return items.length ? { ...c, items } : { stall: null, items: [] } })}>Remove sold-out dishes</button>}
        <Link className="more-items" to={`/thela/${cart.stall.slug}`}><Plus size={17} />Add more items</Link>
        <div className="chips"><button className="chip" aria-pressed={!!note} onClick={() => setSheet('note')}><NotebookPen size={16} />{note || 'Add a note for the thela'}</button></div>
      </section>

      {shelf?.length > 0 && <section className="group padded complete"><h2>Complete your meal with</h2>
        <div className="chips" role="group" aria-label="Kind of dish">{[...tabs.keys()].map(t => <button key={t} className="chip" aria-pressed={shelf === tabs.get(t)} onClick={() => setTab(t)}>{t}</button>)}</div>
        <div key={tab} className="shelf-row">{shelf.map(i => <article key={i.id} className="dish"><div><Food image={i.image} /><Plus1 stall={cart.stall} item={i} /></div><span><VegMark veg={i.veg} /> {i.name}</span><b>{rs(i.price)}</b></article>)}</div></section>}

      <section className="group coupon-card"><div className="row"><BadgePercent size={24} className="blue" /><span><b>{applied ? freed ? 'Free delivery unlocked' : `You saved ${rs(saved)} with ‘${applied}’` : 'Save with a coupon'}</b>{!applied && quote?.couponError && coupon && <small className="error" role="alert">{quote.couponError}</small>}</span>
        {applied && <button className="text" onClick={() => { setCoupon(''); setTyped(''); cheered.current = null }}>Remove</button>}</div>
        <button className="row" onClick={() => setSheet('coupons')}><span>View all coupons</span><ChevronRight size={18} /></button></section>

      <section className="group">
        <div className="row"><Timer size={20} /><span>{trip?.reachable ? <>Delivery in <b>{trip.mins} mins</b></> : 'Delivery time'}</span></div>
        <button className="row" onClick={chooseAddress}><MapPin size={20} /><span>{address ? <>Delivery at <b>{address.label}</b><small>{address.line}, {address.area}{address.landmark && `. ${address.landmark}`}</small></> : <b>{user ? 'Add a delivery address' : 'Log in to add your address'}</b>}</span><ChevronRight size={18} /></button>
        {address && <div className="row"><Phone size={20} /><span><b>{user.name}</b>, {address.phone}</span></div>}
        {bill && <button className="row" onClick={() => setSheet('bill')}><ReceiptText size={20} /><span>Total bill {saved > 0 && <s>{rs(bill.discount ? before : bill.total + freed)}</s>} <b className="num">{rs(bill.total)}</b>{saved > 0 && <em className="saved-tag">You saved {rs(saved)}</em>}<small>Includes delivery, GST and fees</small></span><ChevronRight size={18} /></button>}</section>

      <section><h2 className="caps">Cancellation policy</h2><p className="soft">You can cancel until the thela accepts your order. After that your food is being made, so it can no longer be cancelled here. A cancelled online payment is sent back to you.</p></section>

      <div className="paybar"><div>
        {(error || blocked) && <p className="error" role="alert">{error ?? blocked}</p>}
        <div><button className="pay-with" onClick={() => setSheet('pay')}><small><PayIcon size={17} />PAY USING<ChevronUp size={14} /></small><b>{PAY[payment][0]}</b></button>
          {!user ? <button className="btn" onClick={() => setAuth('login')}>Log in to order</button>
            : list && !address ? <button className="btn" onClick={() => setSheet('add')}>Add address</button>
            : <button className="btn" disabled={busy || !quote || !address || !!blocked || gone.length > 0} onClick={place}>{bill && <span><b className="num">{rs(bill.total)}</b><small>TOTAL</small></span>}{busy ? 'Placing…' : payment === 'online' ? 'Pay now' : 'Place order'}<ChevronRight size={19} /></button>}</div></div></div>

      {sheet === 'bill' && bill && <Dialog className="small" title="Bill summary" onClose={() => setSheet(null)}><Bill bill={bill} />{saved > 0 && <p className="saved-strip cut">You saved {rs(saved)} on this order</p>}</Dialog>}
      {sheet === 'note' && <Dialog className="small" title="Add a note for the thela" onClose={() => setSheet(null)}><label className="cooking"><textarea rows={4} autoFocus value={note} onChange={e => setNote(e.target.value)} maxLength={200} aria-label="Cooking request" placeholder="For example: less spicy, no onion, do not send cutlery" /><small className="num">{note.length}/200</small></label><button className="btn wide" onClick={() => setSheet(null)}>{note ? 'Save note' : 'Done'}</button></Dialog>}
      {sheet === 'pay' && <Dialog className="small" title="Payment options" onClose={() => setSheet(null)}><div className="group">{Object.entries(PAY).filter(([k]) => k !== 'online' || config.pay !== 'off').map(([k, [name, text, Icon]]) => <label key={k} className="row"><Icon size={21} /><span><b>{name}</b><small>{text}{k === 'online' && config.pay === 'test' && '. Test mode: no money moves'}</small></span><input type="radio" name="pay" checked={payment === k} onChange={() => setPayment(k)} /></label>)}</div><button className="btn wide" onClick={() => setSheet(null)}>Use {PAY[payment][0]}</button></Dialog>}
      {sheet === 'coupons' && <Dialog className="small" title="Coupons" onClose={() => setSheet(null)}>
        <form className="coupon" onSubmit={e => { e.preventDefault(); if (typed.trim()) use(typed.trim()) }}><div><input aria-label="Coupon code" placeholder="Type a coupon code" value={typed} onChange={e => setTyped(e.target.value.toUpperCase())} autoComplete="off" /><button className="btn dark">Apply</button></div></form>
        <div className="group">{config.coupons.filter(c => !(c.firstOrder && user?.ordered)).map(c => { const short = c.min - (bill?.subtotal ?? 0); return <div key={c.code} className="row"><BadgePercent size={22} className="blue" /><span><b>{c.text}</b><small>{short > 0 ? `Add dishes worth ${rs(short)} more to use this` : `On orders from ${rs(c.min)}`}</small><em className="code-tag">{c.code}</em></span><button className="text" disabled={short > 0 || applied === c.code} onClick={() => use(c.code)}>{applied === c.code ? 'Applied' : 'Apply'}</button></div> })}</div></Dialog>}
      {sheet === 'address' && <Dialog key="address" className="tall" title="Select an address" onClose={() => setSheet(null)}>
        <button className="row group go" onClick={() => setSheet('add')}><CirclePlus size={20} /><span><b>Add address</b></span><ChevronRight size={18} /></button><h3 className="caps">Saved addresses</h3>
        {list.map(a => <button key={a.id} className={`row group ${a.id === picked ? 'chosen' : ''}`} aria-pressed={a.id === picked} onClick={() => { setPicked(a.id); setArea(a.area); setSheet(null) }}><MapPin size={20} /><span><b>{a.label}</b><small>{a.line}, {a.area}{a.landmark && `. ${a.landmark}`}</small><small>Phone number: {a.phone}</small></span></button>)}</Dialog>}
      {sheet === 'add' && <Dialog key="add" title="Select delivery location" onClose={() => setSheet(null)}><AddressForm onSubmit={v => api('POST', '/addresses', v)} onSaved={l => { setList(l); setPicked(l[0].id); setArea(l[0].area); setSheet(null); say('Address saved') }} /></Dialog>}
    </div>
  )
}

function Plus1({ stall, item }) {
  const { setQty, say } = useStore()
  return <button className="plus" aria-label={`Add ${item.name}`} onClick={() => { if (setQty(stall, item, 1)) say(`${item.name} added`) }}><Plus size={18} /></button>
}
