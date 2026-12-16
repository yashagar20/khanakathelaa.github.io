import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Bookmark, Briefcase, CalendarDays, ChevronRight, CirclePlus, ClipboardList, EyeOff, Home, Leaf, LogOut, MapPin, Moon, Phone, Plus, RotateCw, Search, Star, Store, SunMoon, Trash2, UserRound } from 'lucide-react'
import { api, useLoad, useStore } from '../store.jsx'
import { AddressForm, clock, Dialog, Empty, Field, Food, Form, Loading, PageHead, Problem, rs, StallCard, STATUS, useTitle, VegMark, when } from '../ui.jsx'
import { Password } from './Login.jsx'
import { useReorder } from './Order.jsx'

const PAGES = { orders: ['Your orders', Orders], collections: ['Your collections', Saved], hidden: ['Hidden thelas', Hidden], bookings: ['Table bookings', Bookings], addresses: ['Address book', Addresses], profile: ['Your profile', Profile] }
export default function Account() {
  const { tab } = useParams(), page = PAGES[tab]
  useTitle(page?.[0] ?? 'Profile')
  if (tab === 'saved') return <Navigate to="/account/collections" replace />
  if (!page) return <Hub />
  const Body = page[1]
  return <div key={tab} className={`page sub-page ${tab === 'collections' ? 'wide' : ''}`}><PageHead title={page[0]} to={tab === 'orders' ? undefined : '/account'} /><Body /></div>
}

/** Everything about this person in one list of rows. */
function Hub() {
  const { user, logOut, veg, setVeg, theme, hidden } = useStore(), { data: sum } = useLoad('/me/summary'), [look, setLook] = useState(false), nav = useNavigate()
  const row = (Icon, label, to, end) => <Link className="row" to={to}><Icon size={20} /><span>{label}</span>{end && <em>{end}</em>}<ChevronRight size={18} /></Link>
  return <div className="page hub">
    <PageHead title="Profile" to="/delivery" />
    <header className="id-card"><svg className="hexes" aria-hidden="true"><defs><pattern id="hex" width="42" height="72" patternUnits="userSpaceOnUse"><path d="M21 0 42 12v24L21 48 0 36V12ZM21 48v24" fill="none" stroke="currentColor" /></pattern></defs><rect width="100%" height="100%" fill="url(#hex)" /></svg>
      <div><span className="me big-me" aria-hidden="true">{user.name[0]}</span><div><h2>{user.name}</h2><Link to="/account/profile">Edit profile<ChevronRight size={15} /></Link></div></div>
      {sum && <dl><div><dt>Orders enjoyed</dt><dd>{sum.orders}</dd></div><div><dt>Saved with offers</dt><dd>{rs(sum.saved)}</dd></div>{sum.favourite && <button onClick={() => nav(`/thela/${sum.favourite.slug}`)}><dt>Your usual</dt><dd>{sum.favourite.name}</dd></button>}</dl>}</header>
    <section><h2>Your preferences</h2>
      <button className="row" role="switch" aria-checked={veg} onClick={() => setVeg(!veg)}><Leaf size={20} /><span>Veg mode</span><em>{veg ? 'ON' : 'OFF'}</em><ChevronRight size={18} /></button>
      <button className="row" onClick={() => setLook(true)}><Moon size={20} /><span>Appearance</span><em>{LOOKS[theme][1]}</em><ChevronRight size={18} /></button></section>
    <section><h2>Food delivery</h2>{row(ClipboardList, 'Your orders', '/account/orders')}{row(MapPin, 'Address book', '/account/addresses')}{row(Bookmark, 'Your collections', '/account/collections', user.saved.length || null)}{row(EyeOff, 'Hidden thelas', '/account/hidden', hidden.length || null)}</section>
    <section><h2>Dining</h2>{row(CalendarDays, 'Table bookings', '/account/bookings')}</section>
    <section><h2>More</h2>{user.stalls.length > 0 ? row(Store, 'My thela', '/owner') : row(Store, 'Add your thela', '/owner/new')}{row(UserRound, 'Profile and password', '/account/profile')}
      <a className="row" href="tel:+916287007321"><Phone size={20} /><span>Call for help</span><ChevronRight size={18} /></a>
      <button className="row" onClick={logOut}><LogOut size={20} /><span>Log out</span><ChevronRight size={18} /></button></section>
    {look && <Appearance onClose={() => setLook(false)} />}
  </div>
}

const LOOKS = { light: ['Light theme', 'LIGHT'], dark: ['Dark theme', 'DARK'], device: ['Use device theme', 'AUTO'] }
/** Nothing changes until it is saved. Then the new look grows out of the button. */
function Appearance({ onClose }) {
  const { theme, setTheme } = useStore(), [pick, setPick] = useState(theme)
  return <Dialog className="small" title="Appearance" onClose={onClose}><div className="group">{Object.entries(LOOKS).map(([k, [name]]) => <label key={k} className="row"><SunMoon size={20} /><span><b>{name}</b>{k === 'device' && <small>Follows your phone or computer</small>}</span><input type="radio" name="look" checked={pick === k} onChange={() => setPick(k)} /></label>)}</div>
    <button className="btn wide" onClick={() => { setTheme(pick); onClose() }}>Save preference</button></Dialog>
}

function Profile() {
  const { user, setUser, say } = useStore()
  return <section className="group padded"><span className="me big-me" aria-hidden="true">{user.name[0]}</span>
    <Form submit="Update profile" onSubmit={async v => { setUser(await api('PUT', '/me', v)); say('Profile saved') }}>
      <Field label="Name" name="name" required maxLength={60} defaultValue={user.name} autoComplete="name" />
      <Field label="Mobile number" name="phone" type="tel" required defaultValue={user.phone} autoComplete="tel" />
      {user.email && <Field label="Email" value={user.email} readOnly hint="You log in with this, so it cannot be changed here" />}
    </Form>
    {user.hasPassword && <details><summary>Change password</summary><div className="fold"><Form submit="Change password" onSubmit={async v => { await api('PUT', '/me/password', v); say('Password changed. Other devices are logged out.') }}>
      <Password label="Current password" name="current" /><Password label="New password" name="next" fresh />
    </Form></div></details>}</section>
}

const STAGE = { unpaid: 0, placed: 1, accepted: 2, cooking: 3, on_the_way: 4 }
function Orders() {
  const { data, error, reload } = useLoad('/orders', 15000), reorder = useReorder(), [q, setQ] = useState('')
  if (error && !data) return <Problem error={error} retry={reload} />
  if (!data) return <Loading />
  if (!data.length) return <Empty title="No orders yet" image="delivery">Your orders will show up here, with live status.</Empty>
  const word = q.trim().toLowerCase(), list = data.filter(o => `${o.stall.name} ${o.items.map(i => i.name).join(' ')}`.toLowerCase().includes(word)), live = list.filter(o => o.status in STAGE), past = list.filter(o => !(o.status in STAGE))
  return <>
    <label className="sheet-find"><Search size={20} aria-hidden="true" /><input type="search" placeholder="Search by thela or dish" aria-label="Search your orders" value={q} onChange={e => setQ(e.target.value)} /></label>
    {live.map(o => <Link key={o.id} to={`/order/${o.code}`} className="live-order"><Food image={o.stall.image} eager />
      <div><h3>{STATUS[o.status]}</h3><p>{o.items.map(i => `${i.qty} × ${i.name}`).join(', ')} from {o.stall.name}</p><div className="stages" aria-hidden="true">{[1, 2, 3, 4].map(n => <i key={n} className={n < STAGE[o.status] ? 'full' : n === STAGE[o.status] ? 'full now' : ''} />)}</div>
        <p className="live-foot"><span>{o.status === 'unpaid' ? 'Pay to send this order' : `Around ${clock(o.created_at + o.eta_mins * 6e4)}`}</span><b>{o.status === 'unpaid' ? 'Finish paying' : 'Track order'}</b></p></div></Link>)}
    {past.map(o => <article key={o.id} className="past">
      <header><span className="thumb"><Food image={o.stall.image} /></span><div><h3>{o.stall.name}</h3><small>{o.stall.area}</small><Link to={`/thela/${o.stall.slug}`}>View menu<ChevronRight size={14} /></Link></div></header>
      <ul>{o.items.map(i => <li key={i.id}><VegMark veg={i.veg} />{i.qty} × {i.name}</li>)}</ul>
      <Link className="past-sum" to={`/order/${o.code}`}><span><small>Order placed on {when(o.created_at)}</small><b className={`st-${o.status}`}>{STATUS[o.status]}</b></span><b className="num">{rs(o.bill.total)}<ChevronRight size={16} /></b></Link>
      <footer>{o.status === 'delivered' ? o.review ? <span className="rated">You rated <b>{o.review.rating}<Star size={13} fill="currentColor" /></b></span> : <span className="rated">Rate<Rate order={o} onDone={reload} /></span> : <span />}<button className="btn" onClick={() => reorder(o)}><RotateCw size={16} />Reorder</button></footer></article>)}
    {!list.length && <p className="note">No order matches “{q}”.</p>}
  </>
}
/** One tap on a star rates the order. */
function Rate({ order, onDone }) {
  const { say } = useStore(), [busy, setBusy] = useState(false)
  const rate = async (rating) => { setBusy(true); try { await api('POST', `/orders/${order.code}/review`, { rating, body: '' }); say(`Thanks. You rated ${order.stall.name} ${rating} out of 5`); onDone() } catch (e) { say(e.message); setBusy(false) } }
  return <span className="rate-row">{[1, 2, 3, 4, 5].map(n => <button key={n} disabled={busy} aria-label={`${n} out of 5 stars`} onClick={() => rate(n)}><Star size={21} /></button>)}</span>
}

function Saved() {
  const { user, setUser, say, places } = useStore(), [open, setOpen] = useState('saved'), [naming, setNaming] = useState(false), [sure, setSure] = useState(false)
  if (places.error && !places.data) return <Problem error={places.error} retry={places.reload} />
  if (!places.data) return <Loading />
  const all = [{ id: 'saved', name: 'Bookmarks', stalls: user.saved }, ...user.collections], now = all.find(c => c.id === open) ?? all[0], list = places.data.filter(s => now.stalls.includes(s.id))
  return <>
    <div className="tiles folders">{all.map(c => { const faces = places.data.filter(s => c.stalls.includes(s.id)).slice(0, 3); return <button key={c.id} className="tile photo" aria-pressed={c.id === now.id} onClick={() => setOpen(c.id)}><span className={`faces n${faces.length}`}>{faces.length ? faces.map(s => <Food key={s.id} image={s.image} />) : <Bookmark size={28} />}</span>{c.name}<small>{c.stalls.length} {c.stalls.length === 1 ? 'thela' : 'thelas'}</small></button> })}
      <button className="tile" onClick={() => setNaming(true)}><i><CirclePlus size={28} /></i>New collection</button></div>
    <div className="card-name"><h2>{now.name}</h2>{now.id !== 'saved' && <button className="text" onClick={() => setSure(true)}><Trash2 size={16} /> Delete</button>}</div>
    {list.length ? <div className="cards">{list.map(s => <StallCard key={s.id} stall={s} />)}</div> : <Empty title="Nothing here yet">Tap the bookmark on a thela to keep it. The message that follows lets you change its collection.</Empty>}
    {naming && <Dialog className="small" title="Create new collection" onClose={() => setNaming(false)}><Form submit="Create" onSubmit={async v => { const out = await api('POST', '/collections', v); setUser(u => ({ ...u, collections: out })); setOpen(out.at(-1).id); setNaming(false) }}><Field label="Name this collection" name="name" required maxLength={40} autoFocus /></Form></Dialog>}
    {sure && <Dialog className="small" title={`Delete ${now.name}?`} onClose={() => setSure(false)}><p>The thelas stay on the app. Only this list goes away.</p><Form submit="Delete collection" onSubmit={async () => { const out = await api('DELETE', `/collections/${now.id}`); setUser(u => ({ ...u, collections: out })); setOpen('saved'); setSure(false); say('Collection deleted') }} /></Dialog>}
  </>
}

function Hidden() {
  const { places, hidden, unhide } = useStore(), list = (places.data ?? []).filter(s => hidden.includes(s.id))
  if (!list.length) return <Empty title="No hidden thelas">Open a thela, tap the three dots, then “Hide this thela”. It is only hidden on this device.</Empty>
  return <><p className="soft">These will not show up in your feed on this device.</p>{list.map(s => <article key={s.id} className="past slim"><header><span className="thumb"><Food image={s.image} /></span><div><h3>{s.name}</h3><small>{s.area}</small><small>{s.cuisines.join(', ')}</small></div><button className="btn plain" onClick={() => unhide(s)}>Unhide</button></header></article>)}</>
}
const BOOKING = { requested: 'Waiting for the thela', confirmed: 'Confirmed', declined: 'Declined', cancelled: 'Cancelled' }
export const slot = (b) => new Date(`${b.date}T${b.time}`).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
function Bookings() {
  const { say } = useStore(), { data, error, reload } = useLoad('/bookings', 15000)
  if (error && !data) return <Problem error={error} retry={reload} />
  if (!data) return <Loading />
  if (!data.length) return <Empty title="No tables booked">Thelas with seating have a “Book a table” button.</Empty>
  return <div className="rows">{data.map(b => (
    <article key={b.id}><div><h2><Link to={`/thela/${b.slug}`}>{b.stall}</Link></h2><p>{slot(b)}, {b.people} {b.people === 1 ? 'person' : 'people'}</p><p className="soft">{b.area}</p></div>
      <div className="row-end"><span className={`tag ${b.status}`}>{BOOKING[b.status]}</span>
        {['requested', 'confirmed'].includes(b.status) && <button className="btn plain" onClick={() => api('POST', `/bookings/${b.id}/cancel`).then(() => { say('Booking cancelled'); reload() }, e => say(e.message))}>Cancel booking</button>}</div></article>))}</div>
}
function Addresses() {
  const { say } = useStore(), { data, error, reload } = useLoad('/addresses'), [adding, setAdding] = useState(false)
  if (error && !data) return <Problem error={error} retry={reload} />
  if (!data) return <Loading />
  return <>
    <div className="places">{data.map(a => { const Icon = { home: Home, work: Briefcase, office: Briefcase }[a.label.toLowerCase()] ?? MapPin; return <article key={a.id}><Icon size={22} /><h3>{a.label}</h3><p>{a.line}, {a.area}{a.landmark && `. ${a.landmark}`}</p><p className="soft">{a.phone}</p>
      <button className="text" aria-label={`Remove ${a.label}`} onClick={() => api('DELETE', `/addresses/${a.id}`).then(() => { say('Address removed'); reload() }, e => say(e.message))}>Remove</button></article> })}
      <button className="add-place" onClick={() => setAdding(true)}><Plus size={24} />Add an address</button></div>
    {adding && <Dialog title="Add an address" onClose={() => setAdding(false)}><AddressForm onSubmit={v => api('POST', '/addresses', v)} onSaved={() => { setAdding(false); reload(); say('Address saved') }} /></Dialog>}
  </>
}
