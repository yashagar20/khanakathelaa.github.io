import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpDown, BadgePercent, Bookmark, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, EllipsisVertical, EyeOff, Flame, Info, MapPin, Minus, Plus, Search, Share2, SlidersHorizontal, Star, Timer, Utensils, X } from 'lucide-react'
import { api, useLoad, useStore } from '../store.jsx'
import { useBack } from '../motion.js'
import { Carousel, Dialog, Field, Food, Form, MiniCard, PageHead, Problem, Rating, Reel, rs, Stars, Stepper, useTick, useTitle, VegMark } from '../ui.jsx'
import { Offers } from './Explore.jsx'

const shareLink = async (say, title, url) => {
  try { if (navigator.share) await navigator.share({ title, url }); else { await navigator.clipboard.writeText(url); say('Link copied') } }
  catch (e) { if (e.name !== 'AbortError') say('Could not share. Copy the link from the address bar.') }
}
const dishUrl = (stall, item) => `${location.origin}/thela/${stall.slug}?dish=${encodeURIComponent(item.name)}`
const ABOUT = { info: 'Info', reviews: 'Reviews', photos: 'Photos' }

export default function Stall() {
  const { slug } = useParams(), { area, user, say, setAuth, setLists, hidden, hide, unhide, veg } = useStore(), nav = useNavigate()
  const { data: s, error, reload } = useLoad(`/stalls/${encodeURIComponent(slug)}?area=${encodeURIComponent(area)}`)
  const [params, setParams] = useSearchParams(), [q, setQ] = useState(params.get('dish') ?? ''), [looking, setLooking] = useState(!!q)
  const [more, setMore] = useState(false), [gone, setGone] = useState(false), [booking, setBooking] = useState(false)
  useTitle(s?.name)
  const back = useBack()
  useEffect(() => { const d = params.get('dish') ?? ''; setQ(d); setLooking(!!d) }, [slug, params.get('dish')])
  const shots = useMemo(() => {
    if (!s) return []
    const all = s.items.filter(i => i.image && (!veg || i.veg)).sort((a, b) => b.bestseller - a.bestseller || b.sold - a.sold)
    const some = [...new Map(all.map(i => [i.image, i])).values()].slice(0, 7)
    return some.length ? some : [{ image: s.image }]
  }, [s, veg])
  if (error && !s) return <Problem error={error} retry={reload} />
  if (!s) return <div className="stall-wait" role="status" aria-label="Opening the menu"><div className="ghost" /><div className="wrap"><div className="ghost line-1" /><div className="ghost line-2" />{[1, 2, 3].map(n => <div key={n} className="ghost row-ghost" />)}</div></div>

  const about = params.get('tab') in ABOUT ? params.get('tab') : null
  const open = (t) => { if (!t) return back(); setParams({ tab: t }, { replace: !!about }); setMore(false) }
  const book = () => { setMore(false); user ? setBooking(true) : setAuth('login') }
  const reserve = booking && <Booking stall={s} onClose={() => setBooking(false)} onDone={() => { setBooking(false); say('Table requested'); nav('/account/bookings') }} />
  if (about) return <><AboutPage s={s} tab={about} open={open} onBook={book} onHide={() => { hide(s); setGone(true) }} />{reserve}{gone && <Gone s={s} onUndo={() => { unhide(s); setGone(false) }} onClose={() => setGone(false)} />}</>

  const quick = s.is_open && s.trip.reachable
  return (
    <div className="stall-page">
      <div className={`stall-bar ${looking ? 'looking' : ''}`}><div className="wrap">
        <button aria-label="Back" onClick={back}><ArrowLeft size={22} /></button>
        {looking ? <label className="sheet-find"><Search size={19} aria-hidden="true" /><input type="search" autoFocus={!params.get('dish')} aria-label={`Search in ${s.name}`} placeholder={`Search in ${s.name}`} value={q} onChange={e => setQ(e.target.value)} /><button aria-label="Close search" onClick={() => { setQ(''); setLooking(false) }}><X size={19} /></button></label>
          : <><p><b>{s.name}</b><small>{quick ? `${s.trip.mins} mins to ${area}` : s.area}</small></p><button className="wide-search" aria-label="Search this menu" onClick={() => setLooking(true)}><Search size={20} /><span>Search</span></button></>}
        <button aria-label="More options" onClick={() => setMore(true)}><EllipsisVertical size={21} /></button></div></div>
      <div className="stall-hero"><Reel key={String(veg)} shots={shots} eager>{d => d.name && <p key={d.id} className="hero-dish"><VegMark veg={d.veg} /><b>{d.name}</b><span>{rs(d.price)}</span></p>}</Reel></div>

      <div className="stall-sheet"><div className="wrap">
        <header className="stall-head">
          <div><h1>{s.name}<button aria-label={`About ${s.name}`} onClick={() => open('info')}><Info size={19} /></button></h1>
            <p><MapPin size={16} aria-hidden="true" />{s.trip.reachable && <>{s.trip.km < 1 ? 'Under 1' : s.trip.km} km<u /></>}{s.area}</p>
            <p><Timer size={16} aria-hidden="true" />{quick ? <>{s.trip.mins} mins<u />{s.trip.fee ? `${rs(s.trip.fee)} delivery` : 'Free delivery'}</> : s.is_open ? `Does not deliver to ${area}` : 'Closed right now'}</p></div>
          <button className="score" onClick={() => open('reviews')}><Rating value={s.rating} /><small>{s.reviews} {s.reviews === 1 ? 'review' : 'reviews'}</small></button>
        </header>
        <p className="facts">{s.pure_veg && <span className="good"><VegMark veg />Pure veg</span>}{s.cuisines.map(c => <span key={c}>{c}</span>)}<span>{rs(s.cost_for_two)} for two</span>{s.seats > 0 && <button onClick={book}><CalendarDays size={15} />Book a table</button>}</p>
        {!quick && <p className="notice" role="status">{s.is_open ? `${s.name} does not deliver to ${area}. Change your location, or pick a closer thela.` : `${s.name} is closed right now. You can still look at the menu.`}</p>}
        <OfferRow />
        <Menu key={s.id} s={s} q={q} canOrder={quick} clear={() => { setQ(''); setLooking(false) }} />
      </div></div>

      {more && <Dialog className="small" title={s.name} onClose={() => setMore(false)}><div className="group">
        <button className="row" onClick={() => { setMore(false); user ? setLists(s) : setAuth('login') }}><Bookmark size={20} /><span><b>Add to collection</b></span><ChevronRight size={18} /></button>
        <button className="row" onClick={() => open('info')}><Info size={20} /><span><b>See more about this thela</b></span><ChevronRight size={18} /></button>
        <button className="row" onClick={() => shareLink(say, s.name, `${location.origin}/thela/${s.slug}`)}><Share2 size={20} /><span><b>Share this thela</b></span><ChevronRight size={18} /></button>
        {hidden.includes(s.id) ? <button className="row" onClick={() => { unhide(s); setMore(false) }}><EyeOff size={20} /><span><b>Show in my feed again</b></span></button>
          : <button className="row" onClick={() => { setMore(false); hide(s); setGone(true) }}><EyeOff size={20} /><span><b>Hide this thela</b><small>You will not see it in your feed</small></span></button>}</div></Dialog>}
      {gone && <Gone s={s} onUndo={() => { unhide(s); setGone(false) }} onClose={() => setGone(false)} />}
      {reserve}
    </div>
  )
}

const Gone = ({ s, onUndo, onClose }) => <Dialog className="small middle" title={`${s.name} is now hidden from your feed`} onClose={onClose}><p>You can bring it back any time from Hidden thelas in your profile.</p>
  <div className="form-actions"><button className="btn" onClick={onClose}>Got it</button><button className="btn plain" onClick={onUndo}>Undo</button></div></Dialog>

/** One offer at a time, rolling up. All of them are one tap away. */
function OfferRow() {
  const { config, user } = useStore(), [all, setAll] = useState(false), list = config.coupons.filter(c => !(c.firstOrder && user?.ordered)), n = useTick(3600, list.length > 1)
  if (!list.length) return null
  const c = list[n % list.length]
  return <><button className="offer-row" onClick={() => setAll(true)}><BadgePercent size={22} aria-hidden="true" /><span className="roll"><i key={c.code}><b>{c.percent ? `${c.percent}% OFF up to ₹${c.upTo}` : `Free delivery above ₹${c.min}`}</b></i></span><small>{list.length} {list.length === 1 ? 'offer' : 'offers'}<ChevronDown size={15} /></small></button>
    {all && <Dialog className="small" title="Offers on this order" onClose={() => setAll(false)}><Offers /></Dialog>}</>
}

/** The thela's own page: where it is, what people say, photos. */
function AboutPage({ s, tab, open, onBook, onHide }) {
  const { area, config, hidden, unhide } = useStore(), [photo, setPhoto] = useState(null)
  const photos = [...new Map([{ image: s.image, name: s.name }, ...s.items].filter(i => i.image).map(i => [i.image, i])).values()], best = s.items.filter(i => i.bestseller)
  return <div className="page about-page"><PageHead title={s.name} sub={`${s.area}, ${config.city}`} />
    <div className="tabs">{Object.entries(ABOUT).map(([k, label]) => <button key={k} aria-pressed={tab === k} onClick={() => open(k)}>{label}{k === 'reviews' && ` (${s.reviews})`}</button>)}</div>
    <div key={tab}>
      {tab === 'info' && <>
        <section className="group padded"><div className="card-name"><h2>{s.name}</h2><Rating value={s.rating} /></div><p className="soft">{s.cuisines.join(', ')}</p><p>{s.about || `${s.name} has not added a description yet.`}</p>
          <p><b className={s.is_open ? 'good' : 'error'}>{s.is_open ? 'Open now' : 'Closed now'}</b><span className="gap">{rs(s.cost_for_two)} for two</span></p></section>
        <section className="group">
          <div className="row"><MapPin size={20} /><span><b>{s.area}, {config.city}</b><small>{s.trip.reachable ? `Delivers to ${area} in about ${s.trip.mins} mins` : `Does not deliver to ${area}`}</small></span></div>
          <div className="row"><VegMark veg={s.pure_veg} /><span><b>{s.pure_veg ? 'Pure veg kitchen' : 'Serves veg and non-veg'}</b></span></div>
          {s.seats > 0 ? <button className="row" onClick={onBook}><CalendarDays size={20} /><span><b>Book a table</b><small>Seating for {s.seats}</small></span><ChevronRight size={18} /></button> : <div className="row"><Utensils size={20} /><span><b>Delivery only</b><small>This thela has no seating</small></span></div>}
          {best.length > 0 && <div className="row"><Star size={20} /><span><b>Known for</b><small>{best.map(i => i.name).join(', ')}</small></span></div>}
          <button className="row" onClick={() => hidden.includes(s.id) ? unhide(s) : onHide()}><EyeOff size={20} /><span><b>{hidden.includes(s.id) ? 'Show in my feed again' : 'Hide this thela'}</b></span><ChevronRight size={18} /></button></section></>}
      {tab === 'reviews' && <div className="reviews">{!s.latest.length && <p className="note">No reviews yet. Order something and write the first one.</p>}
        {s.latest.map(r => <article key={r.id}><i aria-hidden="true">{r.name[0]}</i><div><b>{r.name}</b><p><Stars n={r.rating} /> <time className="soft">{new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</time></p>{r.body && <p>{r.body}</p>}{r.reply && <div className="reply"><b>{s.name} replied</b><p>{r.reply}</p></div>}</div></article>)}</div>}
      {tab === 'photos' && <div className="photo-grid">{photos.map((p, i) => <button key={p.image} onClick={() => setPhoto(i)} aria-label={`Photo of ${p.name}`}><Food image={p.image} /></button>)}</div>}
    </div>
    <button className="btn wide" onClick={() => open(null)}>Go back to menu</button>
    {photo !== null && <Dialog className="lightbox" title={photos[photo].name} onClose={() => setPhoto(null)}><Food key={photo} image={photos[photo].image} alt={photos[photo].name} eager />
      {photos.length > 1 && <div className="form-actions"><button className="btn plain" onClick={() => setPhoto((photo + photos.length - 1) % photos.length)}><ChevronLeft size={18} />Previous</button><span>{photo + 1} of {photos.length}</span><button className="btn plain" onClick={() => setPhoto((photo + 1) % photos.length)}>Next<ChevronRight size={18} /></button></div>}</Dialog>}
  </div>
}

const REORDERED = 30, NONE = { sort: '', diet: '', best: false, often: false, under: false }
const TESTS = { diet: (i, f) => !f.diet || !!i.veg === (f.diet === 'veg'), best: (i, f) => !f.best || i.bestseller, often: (i, f) => !f.often || i.sold >= REORDERED, under: (i, f) => !f.under || i.price <= 150 }
const passes = (i, f) => Object.values(TESTS).every(t => t(i, f))

function Menu({ s, q, canOrder, clear }) {
  const { area, veg, setVeg, places, hidden, qtyOf, cart, setQty, fillCart } = useStore()
  const [f, setF] = useState(NONE), [tuning, setTuning] = useState(false), [listed, setListed] = useState(false), [shut, setShut] = useState([]), [active, setActive] = useState(null), [shown, setShown] = useState(null), [fresh, setFresh] = useState(null)
  const word = q.trim().toLowerCase(), on = (f.sort ? 1 : 0) + (f.diet ? 1 : 0) + f.best + f.often + f.under
  const pool = s.items.filter(i => (!veg || i.veg) && `${i.name} ${i.section}`.toLowerCase().includes(word)), sorted = (l) => f.sort ? [...l].sort((a, b) => f.sort === 'low' ? a.price - b.price : b.price - a.price) : l
  const items = sorted(pool.filter(i => passes(i, f))), best = items.filter(i => i.bestseller && i.available)
  const sections = [...(best.length && !word && !on ? [['Recommended for you', best]] : []), ...Map.groupBy(items, i => i.section)], names = sections.map(x => x[0]).join('|')
  const byId = new Map(s.items.map(i => [i.id, i])), combos = !word && !on && canOrder ? s.together.map(t => ({ ...t, a: byId.get(t.a), b: byId.get(t.b) })).filter(t => t.a?.image && t.b?.image && (!veg || (t.a.veg && t.b.veg))).slice(0, 6) : []
  useEffect(() => {
    const spy = new IntersectionObserver(es => { const e = es.findLast(e => e.isIntersecting); if (e) setActive(e.target.id) }, { rootMargin: '-160px 0px -60% 0px' })
    document.querySelectorAll('.menu-section').forEach(e => spy.observe(e))
    return () => spy.disconnect()
  }, [names])
  const isShut = (n) => !word && !on && shut.includes(n)
  const jump = (name) => { setListed(false); setShut(x => x.filter(n => n !== name)); setTimeout(() => document.getElementById(`m-${name}`)?.scrollIntoView(), 60) }
  const open = (places.data ?? []).filter(o => o.id !== s.id && o.is_open && o.trip.reachable && !hidden.includes(o.id) && (!veg || o.dishes.some(d => d.veg))), like = (o) => o.cuisines.filter(c => s.cuisines.includes(c)).length
  const similar = open.sort((a, b) => like(b) - like(a) || (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 8)
  /** What people add alongside this dish: real pairs first, then the most ordered from other sections. */
  const goesWith = (i) => {
    const real = s.together.flatMap(t => t.a === i.id ? [byId.get(t.b)] : t.b === i.id ? [byId.get(t.a)] : []), rest = s.items.filter(p => p.section !== i.section).sort((a, b) => b.sold - a.sold)
    return [...new Set([...real, ...rest])].filter(p => p?.available && p.id !== i.id && (!(veg || i.veg) || p.veg)).slice(0, 6)
  }
  const addBoth = ({ a, b }) => cart.items.length && cart.stall.id !== s.id ? fillCart(s, [a, b].map(i => ({ ...i, qty: 1 }))) : [a, b].forEach(i => setQty(s, i, qtyOf(i.id) + 1))
  const flip = (k, v = true) => setF(x => ({ ...x, [k]: x[k] === v ? NONE[k] : v })), chip = (k, v, label) => <button className="chip" aria-pressed={f[k] === v} onClick={() => flip(k, v)}>{label}{f[k] === v && <X size={14} />}</button>
  return <>
    <div className="chips menu-chips"><button className="chip" aria-pressed={on > 0} onClick={() => setTuning(true)}><SlidersHorizontal size={16} />Filters{on > 0 && ` (${on})`}<ChevronDown size={15} /></button>
      {!s.pure_veg && <button className="chip" aria-pressed={veg} onClick={() => setVeg(!veg)}><VegMark veg />Veg only{veg && <X size={14} />}</button>}
      {s.items.some(i => i.sold >= REORDERED) && chip('often', true, <><Flame size={15} />Highly reordered</>)}{s.items.some(i => i.bestseller) && chip('best', true, 'Bestseller')}{chip('under', true, 'Under ₹150')}</div>
    {combos.length > 0 && <section className="combos"><h2>Most ordered together</h2><Carousel label="Dishes ordered together">{combos.map(t => { const done = qtyOf(t.a.id) > 0 && qtyOf(t.b.id) > 0; return <article key={`${t.a.id}-${t.b.id}`} className="combo dish">
      <div><Food image={t.a.image} /><Food image={t.b.image} /><Plus size={18} aria-hidden="true" /></div><h3>{t.a.name} + {t.b.name}</h3><small>Ordered together {Math.floor(t.n / 10) * 10}+ times</small><p><b>{rs(t.a.price + t.b.price)}</b><button className="add" disabled={done} onClick={() => addBoth(t)}>{done ? 'ADDED' : 'ADD BOTH'}</button></p></article> })}</Carousel></section>}
    <div className="menu">
      <nav aria-label="Menu sections">{sections.map(([name, list]) => <button key={name} aria-current={active === `m-${name}` || undefined} onClick={() => jump(name)}>{name} ({list.length})</button>)}</nav>
      <div>
        {!sections.length && <div className="empty"><h2>No dish matches</h2><p>Try a different word or fewer filters.{veg && ' Veg mode is on.'}</p><button className="btn" onClick={() => { setF(NONE); clear() }}>Show the full menu</button></div>}
        {sections.map(([name, list]) => (
          <section key={name} id={`m-${name}`} className="menu-section"><h3><button aria-expanded={!isShut(name)} onClick={() => setShut(x => x.includes(name) ? x.filter(n => n !== name) : [...x, name])}>{name} ({list.length})<ChevronDown size={22} /></button></h3>
            {!isShut(name) && list.map(i => <div key={i.id} className="dish-wrap">
              <article className={`dish ${i.available ? '' : 'sold'}`}>
                <div><div className="dish-top"><VegMark veg={i.veg} />{!!i.bestseller && <span className="best"><Star size={12} fill="currentColor" /> Bestseller</span>}</div>
                  <h4><button onClick={() => setShown(i)}>{i.name}</button></h4><Sold n={i.sold} /><p className="price">{rs(i.price)}</p><p className="soft about">{i.about?.length > 75 ? <>{i.about.slice(0, 65).trimEnd()}… <button onClick={() => setShown(i)}>read more</button></> : i.about}</p>
                  <DishShare stall={s} item={i} /></div>
                <div className={`dish-side ${i.image ? '' : 'bare'}`} onClick={e => { if (e.target.closest('.add')) setFresh(`${name}/${i.id}`) }}>{i.image && <button className="dish-photo" onClick={() => setShown(i)} aria-label={`See ${i.name}`}><Food image={i.image} /></button>}{i.available ? canOrder && <Stepper stall={s} item={i} /> : <span className="soldout">Sold out</span>}</div>
              </article>
              {fresh === `${name}/${i.id}` && qtyOf(i.id) > 0 && <div className="with"><h5>You will love pairing it with</h5><Carousel label={`Goes with ${i.name}`}>{goesWith(i).map(p => <Pairing key={p.id} stall={s} item={p} />)}</Carousel></div>}</div>)}
          </section>))}
      </div>
    </div>
    {similar.length > 2 && <section className="similar minis"><h2 className="caps">More thelas near {area}</h2><Carousel label="Other thelas">{similar.map(o => <MiniCard key={o.id} stall={o} />)}</Carousel></section>}
    <button className="menu-float" onClick={() => setListed(true)}><Utensils size={18} />Menu</button>
    {listed && <Dialog className="small" title="Menu" onClose={() => setListed(false)}><ul className="menu-list">{sections.map(([name, l]) => <li key={name}><button onClick={() => jump(name)}>{name}<span>{l.length}</span></button></li>)}</ul></Dialog>}
    {tuning && <Tune now={f} pool={pool} pure={s.pure_veg || veg} onClose={() => setTuning(false)} onApply={v => { setF(v); setTuning(false) }} />}
    {shown && <Dish stall={s} item={shown} canOrder={canOrder} pairs={goesWith(shown)} onClose={() => setShown(null)} />}
  </>
}

const DishShare = ({ stall, item }) => { const { say } = useStore(); return <button className="round" aria-label={`Share ${item.name}`} onClick={() => shareLink(say, item.name, dishUrl(stall, item))}><Share2 size={15} /></button> }
const Pairing = ({ stall, item: p }) => <div className="pairing dish"><Food image={p.image} /><span><VegMark veg={p.veg} /> {p.name}</span><b>{rs(p.price)}</b><Stepper stall={stall} item={p} /></div>

/** Filters and sorting. The button says how many dishes will be left. */
function Tune({ now, pool, pure, onClose, onApply }) {
  const [f, setF] = useState(now), left = pool.filter(i => passes(i, f)).length
  const pick = (k, v, label, icon) => <button className="chip" aria-pressed={f[k] === v} onClick={() => setF({ ...f, [k]: f[k] === v ? NONE[k] : v })}>{icon}{label}</button>
  return <Dialog className="small" title="Filters and sorting" onClose={onClose}><div className="tune">
    <section><h3>Sort by</h3><div className="chips">{pick('sort', 'low', 'Price: low to high', <ArrowUpDown size={15} />)}{pick('sort', 'high', 'Price: high to low', <ArrowUpDown size={15} />)}</div></section>
    {!pure && <section><h3>Veg or non-veg</h3><div className="chips">{pick('diet', 'veg', 'Veg', <VegMark veg />)}{pick('diet', 'non', 'Non-veg', <VegMark />)}</div></section>}
    <section><h3>Top picks</h3><div className="chips">{pick('best', true, 'Bestseller', <Star size={15} />)}{pick('often', true, 'Highly reordered', <Flame size={15} />)}</div></section>
    <section><h3>Price</h3><div className="chips">{pick('under', true, 'Under ₹150')}</div></section></div>
    <div className="sheet-bar"><button className="btn plain" onClick={() => setF(NONE)}>Clear all</button><button className="btn" disabled={!left} onClick={() => onApply(f)}>{left ? `Show ${left} ${left === 1 ? 'dish' : 'dishes'}` : 'No dishes'}</button></div></Dialog>
}

const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const TIMES = Array.from({ length: 29 }, (_, i) => `${String(8 + (i >> 1)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
function Booking({ stall, onClose, onDone }) {
  const { user } = useStore()
  return (
    <Dialog title={`Book a table at ${stall.name}`} onClose={onClose}>
      <Form submit="Request table" onSubmit={async (v) => { await api('POST', '/bookings', { ...v, stall_id: stall.id }); onDone() }}>
        <div className="two">
          <Field label="Date" name="date" type="date" required min={day(0)} max={day(30)} defaultValue={day(1)} />
          <Field label="Time">{id => <select id={id} name="time" defaultValue="19:30">{TIMES.map(t => <option key={t} value={t}>{new Date(`2000-01-01T${t}`).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</option>)}</select>}</Field>
          <Field label="People" name="people" type="number" required min={1} max={Math.min(20, stall.seats)} defaultValue={2} />
          <Field label="Mobile number" name="phone" type="tel" required defaultValue={user.phone} />
        </div>
        <p className="soft">The thela will confirm. You can follow it under Bookings in your account.</p>
      </Form>
    </Dialog>
  )
}

/** Real orders from the last 30 days, rounded down. Small numbers stay hidden. */
const Sold = ({ n }) => n >= 10 ? <p className="sold-count"><Flame size={14} fill="currentColor" aria-hidden="true" />Ordered {n >= 100 ? Math.floor(n / 50) * 50 : Math.floor(n / 10) * 10}+ times lately</p> : null

function Dish({ stall, item: i, canOrder, pairs, onClose }) {
  const { qtyOf, setQty, say } = useStore(), had = qtyOf(i.id), [n, setN] = useState(had || 1)
  const put = () => { if (had !== n && setQty(stall, i, n)) say(had ? 'Cart updated' : `${i.name} added`); onClose() }
  return <Dialog className="sheet" title={i.name} onClose={onClose}>
    <div className="sheet-photo"><Food image={i.image} alt={i.name} eager /></div>
    <div className="sheet-text"><div className="dish-top"><VegMark veg={i.veg} />{!!i.bestseller && <span className="best"><Star size={12} fill="currentColor" /> Bestseller</span>}<button className="round" aria-label="Share this dish" onClick={() => shareLink(say, i.name, dishUrl(stall, i))}><Share2 size={17} /></button></div>
      <Sold n={i.sold} /><p>{i.about || `From the ${i.section} section at ${stall.name}.`}</p></div>
    <div className="sheet-bar">{!i.available ? <span className="soldout">Sold out today</span> : !canOrder ? <span className="soft">{stall.is_open ? 'This thela does not deliver to your area.' : 'This thela is closed right now.'}</span> : <>
      <div className="stepper big-step"><button aria-label="One less" disabled={n < 2} onClick={() => setN(n - 1)}><Minus size={17} /></button><span className="roll" aria-live="polite"><i key={n}>{n}</i></span><button aria-label="One more" disabled={n > 19} onClick={() => setN(n + 1)}><Plus size={17} /></button></div>
      <button className="btn" onClick={put}>{had ? 'Update' : 'Add'} {n === 1 ? 'item' : 'items'} {rs(i.price * n)}</button></>}</div>
    {canOrder && pairs.length > 0 && <div className="pairs"><h3>Goes well with it</h3><Carousel label="More dishes">{pairs.map(p => <Pairing key={p.id} stall={stall} item={p} />)}</Carousel></div>}
  </Dialog>
}
