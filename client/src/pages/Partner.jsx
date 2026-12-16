import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, useNavigate, useParams } from 'react-router-dom'
import { ArrowUpRight, Bell, BellOff, CalendarDays, Check, ChefHat, ExternalLink, ImagePlus, LayoutDashboard, Pencil, Plus, Printer, ReceiptText, Search, Settings, Star, Trash2, TrendingDown, TrendingUp, UtensilsCrossed } from 'lucide-react'
import { api, useLoad, useStore } from '../store.jsx'
import { collect, Dialog, Field, Food, Form, Loading, Printed, Problem, Rating, rs, Stars, STATUS, useTitle, VegMark, when } from '../ui.jsx'
import { BusyHours, Ranked, SalesChart } from '../charts.jsx'
import { uploadPhoto } from '../photo.js'
import { chime } from '../chime.js'
import { slot } from './Account.jsx'

const NEXT = { placed: ['accepted', 'Accept'], accepted: ['cooking', 'Start cooking'], cooking: ['on_the_way', 'Hand to rider'], on_the_way: ['delivered', 'Mark delivered'] }
const TABS = { overview: ['Overview', LayoutDashboard], orders: ['Orders', ReceiptText], menu: ['Menu', UtensilsCrossed], bookings: ['Tables', CalendarDays], reviews: ['Reviews', Star], details: ['Settings', Settings] }
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`

/** Takes a photo from the person's device, or one from the built-in set. */
function PhotoPick({ value }) {
  const { config } = useStore(), [v, set] = useState(value ?? ''), [busy, setBusy] = useState(false), [error, setError] = useState(null)
  const take = async (file) => {
    if (!file) return
    setBusy(true); setError(null)
    try { set(await uploadPhoto(file)) } catch (e) { setError(e.message) }
    setBusy(false)
  }
  return (
    <fieldset className="photo-pick"><legend>Photo</legend><input type="hidden" name="image" value={v} />
      <label className="drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); take(e.dataTransfer.files[0]) }}>
        <input type="file" className="sr" accept="image/*" onChange={e => { take(e.target.files[0]); e.target.value = '' }} />
        {v ? <Food image={v} eager /> : <ImagePlus size={30} aria-hidden="true" />}
        <span><b>{busy ? 'Uploading…' : v ? 'Change photo' : 'Upload a photo'}</b>{!v && !busy && <small>Drop one here or choose from your device</small>}</span>
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      {v && <button type="button" className="text" onClick={() => set('')}>Remove photo</button>}
      <details><summary>Or pick a ready-made photo</summary><div className="photos">{config.images.map((i, n) => <button type="button" key={i} aria-label={`Photo ${n + 1}`} aria-pressed={v === i} onClick={() => set(i)}><Food image={i} /></button>)}</div></details>
    </fieldset>
  )
}
function StallForm({ stall, submit, onSubmit }) {
  const { config, area } = useStore()
  return (
    <Form submit={submit} onSubmit={onSubmit}>
      <PhotoPick value={stall?.image} />
      <Field label="Thela name" name="name" required minLength={3} maxLength={40} defaultValue={stall?.name} />
      <Field label="What makes it good? (optional)" name="about" maxLength={200} defaultValue={stall?.about} />
      <div className="two">
        <Field label="Food you sell" name="cuisines" required defaultValue={stall?.cuisines.join(', ')} hint="Up to four, separated by commas." />
        <Field label="Area">{id => <select id={id} name="area" defaultValue={stall?.area ?? area}>{config.areas.map(a => <option key={a}>{a}</option>)}</select>}</Field>
        <Field label="Cooking time (minutes)" name="prep_mins" type="number" required min={5} max={90} defaultValue={stall?.prep_mins ?? 15} />
        <Field label="Usual cost for two (₹)" name="cost_for_two" type="number" required min={20} max={10000} defaultValue={stall?.cost_for_two ?? 200} />
        <Field label="Seats" name="seats" type="number" required min={0} max={200} defaultValue={stall?.seats ?? 0} hint="Enter 0 if people only order delivery." />
      </div>
      <input type="hidden" name="color" value={stall?.color ?? '#D6263B'} />
    </Form>
  )
}
export function NewStall() {
  useTitle('Open a thela')
  const { setUser, say } = useStore(), nav = useNavigate()
  return <div className="page new-stall"><div><h1>Open your thela</h1><p>Tell customers what you sell. After this you add your menu, then switch it open when you are ready.</p>
    <ul><li><ReceiptText size={20} /><span><b>A live kitchen board</b>New orders ring and move from pan to rider.</span></li><li><LayoutDashboard size={20} /><span><b>Your numbers, every day</b>Sales, busy hours and bestsellers.</span></li><li><CalendarDays size={20} /><span><b>Table bookings</b>Confirm or decline in one tap.</span></li></ul></div>
    <div className="panel"><StallForm submit="Create thela" onSubmit={async v => { const { id } = await api('POST', '/partner/stalls', v); setUser(await api('GET', '/me')); say('Thela created'); nav(`/owner/${id}/menu`) }} /></div></div>
}

/** Rings, says so and marks the browser tab when an order arrives. */
function useNewOrders(orders, stall) {
  const { say } = useStore(), [sound, setSound] = useState(() => localStorage.getItem('kkt-bell') !== 'off'), seen = useRef(null)
  const waiting = orders?.filter(o => o.status === 'placed') ?? []
  useEffect(() => {
    if (!orders) return
    const fresh = seen.current?.stall === stall && waiting.filter(o => !seen.current.codes.has(o.code))
    seen.current = { stall, codes: new Set(orders.map(o => o.code)) }
    if (!fresh?.length) return
    say(fresh.length === 1 ? `New order ${fresh[0].code}` : `${fresh.length} new orders`)
    if (sound) { chime(); if (window.Notification?.permission === 'granted' && document.hidden) new Notification('New order', { body: fresh[0].items.map(i => `${i.qty} × ${i.name}`).join(', ') }) }
  }, [orders])
  const toggle = () => {
    const on = !sound
    setSound(on); localStorage.setItem('kkt-bell', on ? 'on' : 'off')
    if (on) { chime(); window.Notification?.requestPermission?.() }
    say(on ? 'New orders will ring' : 'New orders are silent')
  }
  return [waiting.length, sound, toggle]
}

export default function Partner() {
  const { user, setUser, say } = useStore(), nav = useNavigate()
  const { id, tab: asked } = useParams(), tab = asked in TABS ? asked : 'overview'
  const sid = id ?? user.stalls[0]?.id
  const { data, error, reload } = useLoad(sid ? `/partner/stalls/${sid}` : null, 5000, true)
  const [waiting, sound, toggleSound] = useNewOrders(data?.orders, sid)
  useTitle(`${waiting ? `(${waiting}) ` : ''}${TABS[tab][0]}`)
  if (!sid) return <Navigate to="/owner/new" replace />
  if (error && !data) return <Problem error={error} retry={reload} />
  if (!data) return <div className="studio"><div className="side" /><div className="desk"><Loading what="Opening your dashboard" /></div></div>
  const { stall } = data, base = `/partner/stalls/${sid}`
  const act = (m, path, body, done) => api(m, base + path, body).then(() => done && say(done), e => say(e.message)).then(reload)
  const badge = { orders: waiting, bookings: data.bookings.filter(b => b.status === 'requested').length, reviews: data.reviews.filter(r => r.body && !r.reply).length }
  const Body = { overview: Overview, orders: Orders, menu: Menu, bookings: Tables, reviews: Reviews }[tab]
  const open = <button className={`open ${stall.is_open ? 'on' : ''}`} role="switch" aria-checked={stall.is_open} onClick={() => act('PUT', '/open', { open: !stall.is_open }, stall.is_open ? 'Closed for orders' : 'Open for orders')}><i /><span>{stall.is_open ? 'Open' : 'Closed'}</span></button>
  const links = <div className="side-foot"><Link to={`/thela/${stall.slug}`}><ExternalLink size={18} />See it as a customer</Link><Link to="/owner/new"><Plus size={18} />Add a thela</Link><Link to="/account"><span className="me">{user.name[0]}</span>{user.name}</Link></div>
  return (
    <div className="studio">
      <aside className="side">
        <Link to="/" className="logo">khana ka thela</Link>
        <nav aria-label="Dashboard">{Object.entries(TABS).map(([k, [t, Icon]]) => <NavLink key={k} to={`/owner/${sid}/${k}`} className={k === tab ? 'active' : ''}><Icon size={20} /><span>{t}</span>{badge[k] > 0 && <b aria-label={`${badge[k]} waiting`}>{badge[k]}</b>}</NavLink>)}</nav>
        {links}
      </aside>
      <div className="desk">
        <header className="desk-top">
          <span className="thumb"><Food image={stall.image} eager /></span>
          {user.stalls.length > 1 ? <select className="switch" aria-label="Choose thela" value={sid} onChange={e => nav(`/owner/${e.target.value}/${tab}`)}>{user.stalls.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select> : <b className="switch">{stall.name}</b>}
          <button className="round" aria-pressed={sound} aria-label="Ring for new orders" title={sound ? 'New orders ring' : 'New orders are silent'} onClick={toggleSound}>{sound ? <Bell size={19} /> : <BellOff size={19} />}</button>
          {open}
        </header>
        <div key={tab + sid} className="desk-body">
          {tab === 'details' ? <><h1>Settings</h1><div className="panel settings"><StallForm stall={stall} submit="Save details" onSubmit={async v => { await api('PUT', base, v); await reload(); setUser(await api('GET', '/me')); say('Details saved') }} /></div></>
            : <Body data={data} base={base} sid={sid} reload={reload} act={act} />}
        </div>
        {links}
      </div>
    </div>
  )
}

function Change({ now, before }) {
  if (!before) return <small className="soft">No earlier period to compare</small>
  const p = Math.round((now - before) / before * 100), Icon = p < 0 ? TrendingDown : TrendingUp
  return <small className={p < 0 ? 'down' : 'up'}><Icon size={15} aria-hidden="true" /> {p > 0 && '+'}{p}% <span>on the period before</span></small>
}
/** What to do before the first sale. The charts take its place after that. */
function FirstSteps({ data, sid, act }) {
  const { stall, items } = data, steps = [
    [!!stall.image, 'Add a photo of your thela', 'It is the first thing people see in the list.', <Link className="btn plain" to={`/owner/${sid}/details`}>Add photo</Link>],
    [items.length > 0, 'Put your dishes on the menu', 'Start with the three you are known for.', <Link className="btn plain" to={`/owner/${sid}/menu`}>Add dishes</Link>],
    [stall.is_open, 'Open for orders', 'Customers near you can order from that moment.', <button className="btn plain" disabled={!items.length} onClick={() => act('PUT', '/open', { open: true }, 'Open for orders')}>Open now</button>],
  ], done = steps.filter(s => s[0]).length
  return <section className="panel first"><div><h2>{done === 3 ? 'You are ready. Waiting for your first order.' : 'Get ready for your first order'}</h2><p className="soft">{done === 3 ? 'Keep this page open and it will ring. Your sales and busy hours show here after the first delivery.' : `${done} of 3 done`}</p><div className="meter"><i style={{ width: `${done / 3 * 100}%` }} /></div></div>
    <ol>{steps.map(([ok, title, why, go]) => <li key={title} className={ok ? 'ok' : ''}><i>{ok && <Check size={16} strokeWidth={3} />}</i><div><b>{title}</b><p className="soft">{why}</p></div>{ok ? <span className="good">Done</span> : go}</li>)}</ol></section>
}
const PAY = { online: 'Paid online', upi: 'UPI at the door', cash: 'Cash' }
function Overview({ data, base, sid, act }) {
  const { user } = useStore(), [days, setDays] = useState(30), { data: x, error, reload } = useLoad(`${base}/insights?days=${days}`, 60000)
  const last = useRef(null); if (x) last.current = x
  const i = x ?? last.current
  const hour = new Date().getHours(), hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const todo = [
    [data.orders.filter(o => o.status === 'placed').length, 'order waiting for you', 'orders waiting for you', 'orders'],
    [data.bookings.filter(b => b.status === 'requested').length, 'table request', 'table requests', 'bookings'],
    [data.reviews.filter(r => r.body && !r.reply).length, 'review to answer', 'reviews to answer', 'reviews'],
    [data.items.filter(d => !d.available).length, 'dish sold out', 'dishes sold out', 'menu'],
  ].filter(t => t[0])
  return (
    <>
      <div className="desk-head"><div><h1>{hello}, {user.name.split(' ')[0]}</h1><p className="soft">{plural(data.today.delivered, 'order')} delivered today, {rs(data.today.sales)} in food sales.</p></div>
        <div className={`seg d${days}`} role="group" aria-label="Period">{[7, 30, 90].map(d => <button key={d} aria-pressed={d === days} onClick={() => setDays(d)}>{d} days</button>)}</div></div>
      {todo.length > 0 && <div className="todo">{todo.map(([n, one, many, t]) => <Link key={t} to={`/owner/${sid}/${t}`}><b>{n}</b>{n === 1 ? one : many}<ArrowUpRight size={17} /></Link>)}</div>}
      {error && !i ? <Problem error={error} retry={reload} /> : !i ? <div className="kpis">{[1, 2, 3, 4].map(k => <div key={k} className="panel ghost" />)}</div> : !i.now.orders && !i.before.orders ? <FirstSteps data={data} sid={sid} act={act} /> : <div className={`board ${x ? '' : 'stale'}`} aria-busy={!x}>
        <div className="kpis">
          <div className="panel hero-kpi"><span>Food sales</span><strong>{rs(i.now.sales)}</strong><Change now={i.now.sales} before={i.before.sales} /></div>
          <div className="panel"><span>Orders delivered</span><strong>{i.now.orders}</strong><Change now={i.now.orders} before={i.before.orders} /></div>
          <div className="panel"><span>Average order</span><strong>{rs(i.now.average)}</strong><Change now={i.now.average} before={i.before.average} /></div>
          <div className="panel"><span>Customers</span><strong>{i.now.customers}</strong><small className="soft">{i.now.returning} came back for more</small></div>
        </div>
        <section className="panel wide-panel"><h2>Sales by day</h2><SalesChart series={i.series} previous={i.previous} /></section>
        <section className="panel"><h2>Bestsellers</h2>{i.dishes.length ? <Ranked rows={i.dishes.map(d => ({ name: d.name, value: d.qty, label: `${d.qty} sold`, image: <Food image={d.image} /> }))} /> : <p className="note">Your most ordered dishes will show here.</p>}</section>
        <section className="panel"><h2>Busy hours</h2><BusyHours hours={i.hours} /></section>
        <section className="panel"><h2>How people pay</h2><Ranked of={i.now.orders} rows={i.payments.map(p => ({ name: PAY[p.kind], value: p.orders, label: i.now.orders ? `${Math.round(p.orders / i.now.orders * 100)}%` : '0%' }))} />
          {i.declined > 0 && <p className="soft">You declined {plural(i.declined, 'order')} in this period.</p>}</section>
        <section className="panel"><h2>Latest reviews</h2>{data.stall.rating && <p className="big-rating"><strong>{data.stall.rating.toFixed(1)}</strong><span><Stars n={Math.round(data.stall.rating)} /><small className="soft">from {plural(data.stall.reviews, 'review')}</small></span></p>}
          {data.reviews.filter(r => r.body).slice(0, 2).map(r => <blockquote key={r.id}>{r.body}<footer className="soft">{r.name.split(' ')[0]}, {r.rating} out of 5</footer></blockquote>)}
          {!data.reviews.length && <p className="note">Reviews arrive after your first deliveries.</p>}</section>
      </div>}
    </>
  )
}

function RiderLink({ order }) {
  const { say } = useStore(), url = `${location.origin}/ride/${order.rideToken}`
  const copy = () => navigator.clipboard.writeText(url).then(() => say('Rider link copied'), () => say('Copying is blocked here. Open the link and copy it from the address bar.'))
  const share = () => navigator.share({ title: `Deliver ${order.code}`, url }).catch(() => {})
  const { at, ago } = order.ride
  return <div className="rider-link"><b>Rider link</b><p className="soft">{!at ? 'Send this to your rider. It shares their location with the customer.' : ago > 60 ? 'Rider’s phone has gone quiet.' : 'Rider is sharing their location.'}</p>
    <div className="form-actions">{navigator.share && <button className="btn plain" onClick={share}>Send</button>}<button className="btn plain" onClick={copy}>Copy</button><a className="btn plain" href={url} target="_blank" rel="noopener">Open</a></div></div>
}

/** A kitchen slip sized for a receipt printer. */
const Slip = ({ order: o, stall, onDone }) => <Printed onDone={onDone}><h1>{o.code}</h1><p>{stall.name}, {when(o.created_at)}</p><ul className="kitchen">{o.items.map((i, n) => <li key={n}>{i.qty} × {i.name}</li>)}</ul>{o.note && <p><b>Note: {o.note}</b></p>}<p>{o.address.name}, {o.address.phone}<br />{o.address.line}, {o.address.area}</p><p><b>{collect(o.bill.total, o.payment, o.pay?.status === 'paid')}</b></p></Printed>

const LANES = [['New', ['placed'], 'New orders land here and ring.'], ['In the kitchen', ['accepted', 'cooking'], 'Nothing on the flame.'], ['With the rider', ['on_the_way'], 'No one is on the road.']]
function Orders({ data, act }) {
  const [slip, setSlip] = useState(null), [q, setQ] = useState(''), [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 30000); return () => clearInterval(t) }, [])
  const past = data.orders.filter(o => !NEXT[o.status]).filter(o => `${o.code} ${o.address.name} ${o.items.map(i => i.name)}`.toLowerCase().includes(q.trim().toLowerCase()))
  return <>
    <h1>Orders</h1>
    <div className="lanes">{LANES.map(([name, states, none]) => {
      const list = data.orders.filter(o => states.includes(o.status)).sort((a, b) => a.created_at - b.created_at)
      return <section key={name} className="lane"><h2>{name}<span>{list.length}</span></h2>
        {!list.length && <p className="lane-none">{none}</p>}
        {list.map(o => {
          const [to, label] = NEXT[o.status], mins = Math.max(0, Math.floor((Date.now() - o.created_at) / 6e4)), late = mins > o.eta_mins
          return <article key={o.id} className={`ticket ${o.status} ${late ? 'late' : ''}`}>
            <header><b>{o.code}</b>{o.status === 'cooking' && <span className="flame"><ChefHat size={15} /> Cooking</span>}<time dateTime={new Date(o.created_at).toISOString()}>{mins < 1 ? 'Just now' : `${mins} min`}{late && ', late'}</time></header>
            <div className="meter"><i style={{ width: `${Math.min(100, mins / o.eta_mins * 100)}%` }} /></div>
            <ul>{o.items.map((i, n) => <li key={n}><b>{i.qty}</b><VegMark veg={i.veg} />{i.name}</li>)}</ul>
            {o.note && <p className="notice">{o.note}</p>}
            <p className="to">{o.address.name}, <a href={`tel:+91${o.address.phone}`}>{o.address.phone}</a><br />{o.address.line}, {o.address.area}{o.address.landmark && `. ${o.address.landmark}`}</p>
            <p><b>{collect(o.bill.total, o.payment, o.pay?.status === 'paid')}</b></p>
            {o.rideToken && <RiderLink order={o} />}
            <div className="form-actions"><button className="btn grow" onClick={() => act('POST', `/orders/${o.code}/status`, { status: to }, `${o.code}: ${STATUS[to].toLowerCase()}`)}>{label}</button>
              {o.status === 'placed' && <button className="btn plain" onClick={() => act('POST', `/orders/${o.code}/status`, { status: 'cancelled' }, `${o.code} declined`)}>Decline</button>}
              <button className="round" aria-label={`Print ${o.code}`} title="Print kitchen slip" onClick={() => setSlip(o)}><Printer size={18} /></button></div>
          </article>
        })}</section>
    })}</div>
    <section className="panel history"><div className="desk-head"><h2>Recent orders</h2><label className="find-in"><Search size={17} aria-hidden="true" /><input type="search" aria-label="Search recent orders" placeholder="Code, name or dish" value={q} onChange={e => setQ(e.target.value)} /></label></div>
      {past.length ? <div className="scroll"><table><thead><tr><th>Order</th><th>Dishes</th><th>When</th><th>Payment</th><th>Total</th><th>Status</th></tr></thead><tbody>{past.map(o => <tr key={o.id}><td><b>{o.code}</b></td><td>{o.items.map(i => `${i.qty} × ${i.name}`).join(', ')}</td><td>{when(o.created_at)}</td><td>{PAY[o.payment]}</td><td className="num">{rs(o.bill.total)}</td><td><span className={`tag ${o.status}`}>{STATUS[o.status]}</span></td></tr>)}</tbody></table></div> : <p className="note">{q ? 'No order matches that.' : 'Finished orders are kept here.'}</p>}</section>
    {slip && <Slip order={slip} stall={data.stall} onDone={() => setSlip(null)} />}
  </>
}

function Menu({ data, base, reload, act }) {
  const { say } = useStore(), [edit, setEdit] = useState(null), [removing, setRemoving] = useState(null), [q, setQ] = useState('')
  const items = data.items.filter(i => i.name.toLowerCase().includes(q.trim().toLowerCase())), sections = [...Map.groupBy(items, i => i.section)]
  return <>
    <div className="desk-head"><div><h1>Menu</h1><p className="soft">{plural(data.items.length, 'dish', 'dishes')}, {data.items.filter(i => !i.available).length} sold out</p></div>
      <div className="form-actions"><label className="find-in"><Search size={17} aria-hidden="true" /><input type="search" aria-label="Search your menu" placeholder="Search your menu" value={q} onChange={e => setQ(e.target.value)} /></label><button className="btn" onClick={() => setEdit({})}><Plus size={18} />Add a dish</button></div></div>
    {!items.length && <p className="note">{q ? 'No dish matches that.' : 'Your menu is empty. Add a dish, then switch your thela open.'}</p>}
    {sections.map(([name, list]) => <section key={name} className="shelf"><h2>{name}</h2><div className="shelf-grid">{list.map(i => <article key={i.id} className={`panel item ${i.available ? '' : 'gone'}`}>
      <div className="item-photo">{i.image ? <Food image={i.image} /> : <button onClick={() => setEdit(i)}><ImagePlus size={24} />Add a photo</button>}{!!i.bestseller && <span className="best-tag">Bestseller</span>}</div>
      <div className="item-text"><h3><VegMark veg={i.veg} /> {i.name}</h3><b>{rs(i.price)}</b></div>
      <div className="item-foot"><button className={`open small ${i.available ? 'on' : ''}`} role="switch" aria-checked={!!i.available} aria-label={`${i.name} available`} onClick={() => act('PUT', `/items/${i.id}`, { ...i, available: !i.available }, i.available ? `${i.name} marked sold out` : `${i.name} is available`)}><i /><span>{i.available ? 'Available' : 'Sold out'}</span></button>
        <button className="round" aria-label={`Edit ${i.name}`} onClick={() => setEdit(i)}><Pencil size={17} /></button><button className="round" aria-label={`Remove ${i.name}`} onClick={() => setRemoving(i)}><Trash2 size={17} /></button></div></article>)}</div></section>)}
    {edit && <Dialog title={edit.id ? `Edit ${edit.name}` : 'Add a dish'} onClose={() => setEdit(null)}>
      <Form submit={edit.id ? 'Save dish' : 'Add dish'} onSubmit={async v => {
        const body = { ...v, veg: v.veg === '1', bestseller: !!v.bestseller, available: edit.id ? !!edit.available : true }
        await api(edit.id ? 'PUT' : 'POST', `${base}/items${edit.id ? `/${edit.id}` : ''}`, body); setEdit(null); reload(); say(edit.id ? 'Dish saved' : 'Dish added')
      }}>
        <PhotoPick value={edit.image} />
        <Field label="Dish name" name="name" required maxLength={60} defaultValue={edit.name} />
        <Field label="Description (optional)" name="about" maxLength={200} defaultValue={edit.about} />
        <div className="two"><Field label="Price (₹)" name="price" type="number" required min={1} max={10000} defaultValue={edit.price} />
          <Field label="Menu section" name="section" required maxLength={40} defaultValue={edit.section} hint="For example: Dosa, Drinks" /></div>
        <div className="inline"><label><input type="radio" name="veg" value="1" defaultChecked={edit.veg !== 0} /> Veg</label><label><input type="radio" name="veg" value="0" defaultChecked={edit.veg === 0} /> Non-veg</label><label><input type="checkbox" name="bestseller" defaultChecked={!!edit.bestseller} /> Bestseller</label></div>
      </Form></Dialog>}
    {removing && <Dialog className="small" title={`Remove ${removing.name}?`} onClose={() => setRemoving(null)}><p>It will leave your menu for good. To hide it for today, mark it sold out instead.</p>
      <div className="form-actions end"><button className="btn plain" onClick={() => setRemoving(null)}>Keep it</button><button className="btn" onClick={() => { act('DELETE', `/items/${removing.id}`, {}, 'Dish removed'); setRemoving(null) }}>Remove dish</button></div></Dialog>}
  </>
}

function Tables({ data, act }) {
  const days = [...Map.groupBy([...data.bookings].sort((a, b) => b.date.localeCompare(a.date) || a.time.localeCompare(b.time)), b => b.date)]
  return <>
    <h1>Tables</h1><p className="soft">{data.stall.seats ? `${data.stall.seats} seats. People can ask for a table up to 30 days ahead.` : 'You have no seats listed. Add them under Settings to take bookings.'}</p>
    {!days.length && data.stall.seats > 0 && <p className="note">No table requests yet.</p>}
    {days.map(([date, list]) => <section key={date} className="shelf"><h2>{new Date(date + 'T00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</h2><div className="shelf-grid">{list.map(b => <article key={b.id} className="panel booking"><strong>{slot(b).split(', ').at(-1)}</strong><div><b>{b.name}</b><p className="soft">{plural(b.people, 'person', 'people')}, <a href={`tel:+91${b.phone}`}>{b.phone}</a></p></div>
      {b.status === 'requested' ? <div className="form-actions"><button className="btn grow" onClick={() => act('POST', `/bookings/${b.id}/status`, { status: 'confirmed' }, 'Table confirmed')}>Confirm</button><button className="btn plain" onClick={() => act('POST', `/bookings/${b.id}/status`, { status: 'declined' }, 'Table declined')}>Decline</button></div>
        : <span className={`tag ${b.status}`}>{b.status[0].toUpperCase() + b.status.slice(1)}</span>}</article>)}</div></section>)}
  </>
}

function Reviews({ data, act }) {
  const [open, setOpen] = useState(null), n = data.reviews.length
  return <>
    <h1>Reviews</h1>
    {!n ? <p className="note">Reviews arrive after your first deliveries.</p> : <div className="review-desk">
      <section className="panel"><p className="big-rating"><strong>{data.stall.rating.toFixed(1)}</strong><span><Stars n={Math.round(data.stall.rating)} /><small className="soft">from {plural(data.stall.reviews, 'review')}</small></span></p>
        <Ranked of={n} rows={[5, 4, 3, 2, 1].map(k => ({ name: plural(k, 'star'), value: data.reviews.filter(r => r.rating === k).length, label: data.reviews.filter(r => r.rating === k).length }))} /></section>
      <div>{data.reviews.map(r => <article key={r.id} className="panel review"><header><span className="me">{r.name[0]}</span><div><b>{r.name}</b><time className="soft">{when(r.created_at)}</time></div><Rating value={r.rating} /></header>
        {r.body ? <p>{r.body}</p> : <p className="soft">Left a rating without a comment.</p>}
        {r.reply && open !== r.id && <div className="reply"><b>Your reply</b><p>{r.reply}</p></div>}
        {open === r.id ? <Form submit={r.reply ? 'Save reply' : 'Post reply'} secondary={<button type="button" className="btn plain" onClick={() => setOpen(null)}>Cancel</button>} onSubmit={async v => { await act('PUT', `/reviews/${r.id}/reply`, v, 'Reply saved'); setOpen(null) }}><label className="field">Everyone can see your reply<textarea name="reply" rows={3} maxLength={400} defaultValue={r.reply} autoFocus /></label></Form>
          : <button className="text" onClick={() => setOpen(r.id)}>{r.reply ? 'Edit reply' : 'Reply'}</button>}</article>)}</div></div>}
  </>
}
