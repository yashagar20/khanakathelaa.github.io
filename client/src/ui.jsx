import { lazy, Suspense, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, BadgePercent, Bike, Bookmark, Briefcase, ChevronLeft, ChevronRight, CirclePlus, House, MapPin, Minus, Plus, Star, Timer, X, Zap } from 'lucide-react'
import { api, kmBetween, useStore } from './store.jsx'
import { dropAway, flood, still, useBack } from './motion.js'

export const rs = (n) => '₹' + n.toLocaleString('en-IN')
export const when = (ms) => new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
export const clock = (ms) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
/** What the rider should do about money. */
export const collect = (total, payment, paid) => paid ? 'Already paid online. Collect nothing.' : `Collect ${rs(total)} by ${payment === 'upi' ? 'UPI' : 'cash'}`
export const STATUS = { unpaid: 'Payment not finished', placed: 'Waiting for the thela', accepted: 'Accepted', cooking: 'Cooking', on_the_way: 'On the way', delivered: 'Delivered', cancelled: 'Cancelled' }

export const useTitle = (t) => useEffect(() => { document.title = t ? `${t} | Khana Ka Thela` : 'Khana Ka Thela' }, [t])

export const photoUrl = (image) => image.startsWith('u-') ? `/api/photos/${image}` : `/food/${image}.webp`
export function Food({ image, alt = '', className = '', eager }) {
  if (!image) return null
  return <img className={`food ${className}`} src={photoUrl(image)} alt={alt} loading={eager ? 'eager' : 'lazy'} />
}

// Dishes cut out of their own photos. A thela's uploaded photo has no cut-out, so it stays a photo.
const CUTS = new Set('about c1 c2 c3 c6 c7 cu1 cu2 cu3 cu4 cu5 cu6 d2 d4 d5 d7 d8 f1 f10 f2 f4 f6 f9 fi1 fi2 fi3 fi4 fi5 home i1 i2 i3 i4 i5 i6 i7 photo-dosa photo-idli photo-m1 photo-m2 photo-m3 photo-m4 photo-pasta photo-pb r1 r2 r3 r4 r5'.split(' '))
export const Cut = ({ image, eager }) => CUTS.has(image) ? <img className="cutout" src={`/cut/s-${image}.webp`} alt="" loading={eager ? 'eager' : 'lazy'} /> : <Food image={image} eager={eager} />

export const VegMark = ({ veg }) => <span className={`vegmark ${veg ? 'veg' : 'nonveg'}`} role="img" aria-label={veg ? 'Vegetarian' : 'Non-vegetarian'} />

export const Rating = ({ value }) => value
  ? <span className="rating" aria-label={`Rated ${value.toFixed(1)} out of 5`}>{value.toFixed(1)}<i aria-hidden="true"><Star size={10} fill="currentColor" /></i></span>
  : <span className="rating new">New</span>

export function Stepper({ stall, item }) {
  const { qtyOf, setQty } = useStore()
  const n = qtyOf(item.id)
  if (!n) return <button className="add" onClick={() => setQty(stall, item, 1)} aria-label={`Add ${item.name}`}>ADD<Plus size={13} strokeWidth={3} /></button>
  return (
    <div className="stepper">
      <button onClick={() => setQty(stall, item, n - 1)} aria-label={`One less ${item.name}`}><Minus size={16} /></button>
      <span className="roll" aria-live="polite"><i key={n}>{n}</i></span>
      <button onClick={() => setQty(stall, item, n + 1)} aria-label={`One more ${item.name}`}><Plus size={16} /></button>
    </div>
  )
}

/** Bookmarks a thela. The message that follows offers the other collections. */
export function SaveButton({ stall }) {
  const { user, toggleSaved, setAuth } = useStore(), on = !!user?.saved.includes(stall.id)
  return <button className="save" aria-pressed={on} aria-label={`Bookmark ${stall.name}`} onClick={() => user ? toggleSaved(stall) : setAuth('login')}><Bookmark key={on} size={25} className={on ? 'on' : ''} fill={on ? 'currentColor' : 'rgb(0 0 0 / .35)'} /></button>
}

/** Which collections a thela is in. Nothing is saved until Done. */
export function Collections({ stall, onClose }) {
  const { user, setUser, say } = useStore(), start = { saved: user.saved.includes(stall.id), ...Object.fromEntries(user.collections.map(c => [c.id, c.stalls.includes(stall.id)])) }
  const [on, setOn] = useState(start), [naming, setNaming] = useState(false), [busy, setBusy] = useState(false)
  const changed = Object.keys(on).filter(k => on[k] !== !!start[k])
  const done = async () => {
    setBusy(true)
    try {
      for (const k of changed) { const out = await api('PUT', k === 'saved' ? `/saved/${stall.id}` : `/collections/${k}`, { stall_id: stall.id, saved: on[k] }); setUser(u => ({ ...u, [k === 'saved' ? 'saved' : 'collections']: out })) }
      say('Collections updated'); onClose()
    } catch (e) { say(e.message); setBusy(false) }
  }
  const row = (k, name, n) => <label key={k} className="list-row"><i><Bookmark size={22} fill="currentColor" /></i><span><b>{name}</b><small>{n} {n === 1 ? 'thela' : 'thelas'}</small></span><input type="checkbox" checked={!!on[k]} onChange={e => setOn({ ...on, [k]: e.target.checked })} /></label>
  if (naming) return <Dialog key="new" className="small" title="Create new collection" onClose={() => setNaming(false)}>
    <Form submit="Create" onSubmit={async v => { const all = await api('POST', '/collections', { ...v, stall_id: stall.id }); setUser(u => ({ ...u, collections: all })); setOn(o => ({ ...o, [all.at(-1).id]: true })); setNaming(false) }}><Field label="Name this collection" name="name" required maxLength={40} autoFocus /></Form></Dialog>
  return <Dialog key="all" className="small" title="Manage collections" onClose={onClose}>
    <div className="lists">{row('saved', 'Bookmarks', user.saved.length)}{user.collections.map(c => row(c.id, c.name, c.stalls.length))}
      <button className="list-row new" onClick={() => setNaming(true)}><i><CirclePlus size={24} /></i><b>Create new collection</b></button></div>
    <button className="btn wide" disabled={!changed.length || busy} onClick={done}>Done</button></Dialog>
}

/** The best coupon this person can actually use. */
export function useOffer() {
  const { config, user } = useStore()
  const c = config.coupons.filter(c => c.percent && !(c.firstOrder && user?.ordered)).sort((a, b) => b.percent - a.percent)[0]
  return c && `${c.percent}% OFF up to ₹${c.upTo}`
}

/** What you save with the best coupon for this cart, as the server would work it out. */
export function useBestCoupon() {
  const { cart, config, user, places } = useStore(), sum = cart.items.reduce((s, i) => s + i.qty * i.price, 0), fee = places.data?.find(s => s.id === cart.stall?.id)?.trip.fee ?? 0
  return config.coupons.filter(c => sum >= c.min && !(c.firstOrder && user?.ordered)).map(c => ({ ...c, saves: c.percent ? Math.min(c.upTo, Math.round(sum * c.percent / 100)) : c.freeDelivery ? fee : 0 })).sort((a, b) => b.saves - a.saves)[0]
}

export const Stars = ({ n, size = 17 }) => <span className="stars" role="img" aria-label={`${n} out of 5 stars`}>{[1, 2, 3, 4, 5].map(k => <Star key={k} size={size} className={k <= n ? 'lit' : ''} fill="currentColor" strokeWidth={0} />)}</span>

/** In veg mode a thela is shown by one of its veg dishes, unless everything it sells is veg. */
export const faceOf = (stall, veg) => veg && !stall.pure_veg ? stall.dishes?.filter(d => d.veg && d.image).sort((a, b) => b.bestseller - a.bestseller)[0]?.image ?? stall.image : stall.image

/** Counts up while the tab is open and the person is fine with movement. */
export function useTick(ms, on = true) {
  const [n, set] = useState(0)
  useEffect(() => { if (!on || still()) return; const t = setInterval(() => { if (!document.hidden) set(x => x + 1) }, ms); return () => clearInterval(t) }, [ms, on])
  return n
}

/** Photos that slide by on their own. They wait while the pointer is on them or they are off screen. */
export function Reel({ shots, eager, every = 3200, onAt, children }) {
  const ref = useRef(null), hold = useRef(true), [at, setAt] = useState(0), n = shots.length, now = at % n
  useEffect(() => {
    if (n < 2 || still()) return
    const io = new IntersectionObserver(([e]) => { hold.current = !e.isIntersecting }, { threshold: .5 }); io.observe(ref.current)
    const t = setInterval(() => { if (!hold.current && !document.hidden && !ref.current?.matches(':hover, :focus-within')) setAt(i => (i + 1) % n) }, every + Math.random() * 1200)
    return () => { io.disconnect(); clearInterval(t) }
  }, [n])
  useEffect(() => { onAt?.(now) }, [now])
  return <div className="reel" ref={ref}><div className="track" style={{ transform: `translateX(${-100 * now}%)` }}>{shots.map((s, i) => <Food key={s.image + i} image={s.image} eager={eager && !i} />)}</div>
    {children?.(shots[now], now)}{n > 1 && <span className="dots" aria-hidden="true">{shots.map((_, i) => <i key={i} className={i === now ? 'now' : ''} />)}</span>}</div>
}

/** Delivery time. Close thelas take turns between "Near & Fast" and the minutes. */
export function Pace({ stall, short }) {
  const { trip, is_open } = stall, quick = is_open && trip.reachable && trip.mins <= 30, n = useTick(3000, quick), km = `${trip.km < 1 ? 'under 1' : trip.km} km`
  if (!is_open || !trip.reachable) return <p className="pace">{is_open ? 'Does not deliver to you' : 'Closed right now'}</p>
  const time = <><span>{trip.mins} mins</span>{!short && <><u />{km}</>}</>
  return quick ? <p className="pace quick"><Zap size={15} fill="currentColor" aria-hidden="true" /><span className="roll" key={n % 2}><i>{n % 2 ? time : 'Near & Fast'}</i></span></p>
    : <p className="pace"><Timer size={15} aria-hidden="true" />{time}{!short && <><u /><Bike size={16} aria-hidden="true" />{trip.fee ? rs(trip.fee) : 'Free'}</>}</p>
}

/** Only veg dishes, everywhere. */
export function VegToggle() {
  const { veg, setVeg } = useStore()
  return <button className="veg-mode" role="switch" aria-checked={veg} aria-label="Veg mode" onClick={() => setVeg(!veg)}><span aria-hidden="true">VEG<small>MODE</small></span><i aria-hidden="true" /></button>
}

export function StallCard({ stall, match, dining }) {
  const offer = useOffer(), { veg } = useStore(), off = !stall.is_open || (!dining && !stall.trip.reachable)
  const dishes = (stall.dishes ?? []).filter(d => d.image && (!veg || d.veg)).sort((a, b) => (b.name === match) - (a.name === match) || b.bestseller - a.bestseller)
  const shots = [...new Map(dishes.map(d => [d.image, d])).values()].slice(0, 6)
  return (
    <article data-id={stall.id} className={`card ${off ? 'off' : ''}`}>
      <Link to={`/thela/${stall.slug}${match ? `?dish=${encodeURIComponent(match)}` : ''}`}>
        <div className="shot"><Reel shots={shots.length ? shots : [{ image: faceOf(stall, veg) }]}>{d => d.name && <span key={d.id} className="dish-tag"><VegMark veg={d.veg} /><i>{d.name}</i> · {rs(d.price)}</span>}</Reel></div>
        <div className="card-text">
          <div className="card-name"><h3>{stall.name}</h3><Rating value={stall.rating} /></div>
          {dining ? <p className="pace"><MapPin size={15} aria-hidden="true" />{stall.area}<u />{stall.seats} seats</p> : <Pace stall={stall} />}
          {!off && !dining && offer && <p className="deal"><BadgePercent size={18} aria-hidden="true" />{offer}</p>}
          <p className="kinds"><span>{stall.cuisines.join(', ')}</span><span>{rs(stall.cost_for_two)} for two</span></p>
        </div>
      </Link>
      <SaveButton stall={stall} />
    </article>
  )
}

/** The small card: photo with the offer on it, rating, name and time. */
export function MiniCard({ stall }) {
  const offer = useOffer(), { veg } = useStore(), off = !stall.is_open || !stall.trip.reachable
  return <article className={`mini ${off ? 'off' : ''}`}><Link to={`/thela/${stall.slug}`}>
    <div className="shot"><Food image={faceOf(stall, veg)} />{!off && offer && <span className="dish-tag">{offer.replace(' up to', ' upto')}</span>}</div>
    <Rating value={stall.rating} /><h3>{stall.name}</h3><Pace stall={stall} short /></Link></article>
}

/** A sideways row with arrow buttons on desktop and swipe on phones. */
export function Carousel({ children, label }) {
  const ref = useRef(null), [edge, setEdge] = useState({ left: false, right: false })
  const check = () => { const e = ref.current; if (e) setEdge({ left: e.scrollLeft > 4, right: e.scrollLeft + e.clientWidth < e.scrollWidth - 4 }) }
  useEffect(() => { const o = new ResizeObserver(check); o.observe(ref.current); return () => o.disconnect() }, [])
  const go = (d) => ref.current.scrollBy({ left: d * ref.current.clientWidth * .7, behavior: 'smooth' })
  return (
    <div className="carousel">
      <div ref={ref} onScroll={check} role="group" aria-label={label}>{children}</div>
      {edge.left && <button className="arrow left" aria-label="Scroll left" onClick={() => go(-1)}><ChevronLeft size={20} /></button>}
      {edge.right && <button className="arrow" aria-label="Scroll right" onClick={() => go(1)}><ChevronRight size={20} /></button>}
    </div>
  )
}

export function Dialog({ title, onClose, children, className = '' }) {
  const ref = useRef(null), id = useId()
  useLayoutEffect(() => { const d = ref.current; d.showModal(); return () => { dropAway(d); d.close() } }, [])
  return (
    <dialog ref={ref} className={className} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="dialog-in"><header><h2 id={id}>{title}</h2></header>{children}</div>
      <button className="shutter" onClick={onClose} aria-label="Close"><X size={22} /></button>
    </dialog>
  )
}

export function Field({ label, hint, children, ...input }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children ? children(id) : <input id={id} {...input} aria-describedby={hint ? id + 'h' : undefined} />}
      {hint && <small id={id + 'h'}>{hint}</small>}
    </div>
  )
}

/** A form that shows its own error and blocks double submits. */
export function Form({ onSubmit, submit, children, className = '', secondary }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(null)
  return (
    <form className={`form ${className}`} onSubmit={async (e) => {
      e.preventDefault()
      if (busy) return
      setBusy(true); setError(null)
      try { await onSubmit(Object.fromEntries(new FormData(e.currentTarget))) } catch (err) { setError(err.message) }
      setBusy(false)
    }}>
      {children}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions"><button className="btn" disabled={busy}>{submit}</button>{secondary}</div>
    </form>
  )
}

const PinMap = lazy(() => import('./PinMap.jsx')) // the map only loads when someone adds an address
const KINDS = { Home: House, Work: Briefcase, Other: MapPin }
export function AddressForm({ onSaved, onSubmit }) {
  const { config, area, user } = useStore(), [spot, setSpot] = useState(null), [where, setWhere] = useState(area), [kind, setKind] = useState('Home'), id = useId()
  const moved = (p) => { setSpot(p); setWhere(Object.entries(config.coords).map(([a, c]) => [a, kmBetween(c, p)]).sort((x, y) => x[1] - y[1])[0][0]) }
  return (
    <Form submit="Save address" onSubmit={async (v) => onSaved(await onSubmit({ ...v, label: kind === 'Other' ? v.other || 'Other' : kind, area: where, lat: spot?.[0] ?? '', lng: spot?.[1] ?? '' }))}>
      <Suspense fallback={<div className="pin-map" />}><PinMap center={config.coords[where]} spot={spot} onMove={moved} onClear={() => setSpot(null)} /></Suspense>
      <Field label="Area">{(id) => <select id={id} value={where} onChange={e => { setWhere(e.target.value); setSpot(null) }}>{config.areas.map(a => <option key={a}>{a}</option>)}</select>}</Field>
      <Field label="Address details" name="line" required minLength={5} maxLength={200} autoComplete="street-address" hint="For example: flat, floor, building and street" />
      <Field label="Landmark (optional)" name="landmark" maxLength={100} />
      <Field label="Mobile number for this address" name="phone" type="tel" required defaultValue={user.phone} autoComplete="tel" />
      <div className="field"><span id={id}>Save address as</span><div className="chips" role="group" aria-labelledby={id}>{Object.entries(KINDS).map(([k, Icon]) => <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}><Icon size={16} />{k}</button>)}</div></div>
      {kind === 'Other' && <Field label="Name this address" name="other" required maxLength={30} />}
    </Form>
  )
}

/** The finder's first words. Shown over its opening glow, then again on its own page, in the same place. */
export const Greeting = ({ name }) => <div className="greet"><h2>Hi {name}!</h2><p>What do you feel like eating?</p></div>

/** Opens the finder the way its button does. */
export function useAsk() {
  const nav = useNavigate()
  return (e) => { e?.preventDefault(); flood(() => nav('/ask', { state: { flood: true } })) }
}

/** A back arrow and a title, like a phone screen's own header. */
export function PageHead({ title, sub, to, children }) {
  const back = useBack(to)
  return <div className="page-head"><button aria-label="Back" onClick={back}><ArrowLeft size={24} /></button><h1>{title}{sub && <small>{sub}</small>}</h1>{children}</div>
}

const LINES = ['Somewhere in the city, a tawa is heating up', 'Nobody ever regretted extra chutney', 'Good things come to those who wait for biryani', 'The best family inheritance? A chaat recipe', 'Dosa first, decisions later', 'Chai makes every queue shorter']
/** A turning ring under a line about food. */
export const Loading = ({ what = 'Loading' }) => {
  const [line] = useState(() => LINES[Math.floor(Math.random() * LINES.length)])
  return <div className="loading" role="status" aria-label={what}><p aria-hidden="true">{line}</p><svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="12.5" pathLength="100" /><circle cx="15" cy="15" r="8.5" pathLength="100" /></svg></div>
}
export const Problem = ({ error, retry }) => (
  <div className="page empty"><h1>{error.status === 404 ? 'Nothing here' : 'This did not load'}</h1><p>{error.message}</p>
    {error.status === 404 ? <Link className="btn" to="/delivery">See all thelas</Link> : <button className="btn" onClick={retry}>Try again</button>}</div>
)
export const Empty = ({ title, children, to = '/delivery', action = 'See all thelas', image }) => (
  <div className="empty">{image && <img src={`/cut/${image}.webp`} alt="" />}<h2>{title}</h2><p>{children}</p><Link className="btn" to={to}>{action}</Link></div>
)

/** Puts its contents on paper, or into a PDF, without the rest of the page. */
export function Printed({ children, onDone }) {
  useEffect(() => { addEventListener('afterprint', onDone, { once: true }); const t = setTimeout(print, 60); return () => { clearTimeout(t); removeEventListener('afterprint', onDone) } }, [])
  return createPortal(<div className="print-slip">{children}</div>, document.body)
}
