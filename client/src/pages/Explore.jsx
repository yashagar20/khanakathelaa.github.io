import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom'
import { BadgePercent, Bike, ChevronDown, ChevronRight, SlidersHorizontal, Utensils, X, Zap } from 'lucide-react'
import { useStore } from '../store.jsx'
import { Carousel, Cut, Dialog, Empty, Food, MiniCard, Problem, StallCard, useAsk, useTick, useTitle } from '../ui.jsx'
import { Cards, Scooter, Star, Table, Tag } from '../Art.jsx'
import { COLLECTIONS, CRAVINGS } from '../collections.js'

const SORTS = { '': 'Popularity', rating: 'Rating: high to low', time: 'Delivery time', cost: 'Cost: low to high', costly: 'Cost: high to low' }
const COSTS = { '': 'Any', 200: 'Up to ₹200 for two', 300: 'Up to ₹300 for two', 500: 'Up to ₹500 for two' }
const KEYS = ['sort', 'food', 'top', 'cost', 'veg', 'fast', 'q']

export default function Explore({ dining }) {
  const { area, config, places, veg, hidden, showHidden } = useStore()
  useTitle(dining ? `Dining in ${area}` : `Food delivery in ${area}`)
  const [params, setParams] = useSearchParams(), [filters, setFilters] = useState(false)
  useEffect(() => { places.reload() }, []) // ratings and opening hours may have changed since last time
  const get = (k) => params.get(k) ?? ''
  const change = (o) => setParams(p => { for (const [k, v] of Object.entries(o)) v ? p.set(k, v) : p.delete(k); return p }, { replace: true })
  const data = places.data, q = get('q').trim().toLowerCase()

  const list = useMemo(() => {
    const ok = (s) => s.is_open && (dining || s.trip.reachable), by = get('sort')
    return (data ?? []).map(s => {
      const named = `${s.name} ${s.cuisines.join(' ')}`.toLowerCase().includes(q), dish = q && s.dishes.find(d => (!veg || d.veg) && d.name.toLowerCase().includes(q))
      return { s, hit: !q || named || dish, match: dish?.name }
    }).filter(({ s, hit }) => hit && !hidden.includes(s.id) && (!veg || s.dishes.some(d => d.veg)) && (!dining || s.seats > 0) && (!get('food') || s.cuisines.includes(get('food'))) && (!get('veg') || s.pure_veg) && (!get('top') || s.rating >= 4.3)
      && (!get('cost') || s.cost_for_two <= +get('cost')) && (!get('fast') || (ok(s) && s.trip.mins <= 30)))
      .sort((a, b) => ok(b.s) - ok(a.s) || (
        by === 'rating' ? (b.s.rating ?? 0) - (a.s.rating ?? 0) : by === 'time' ? (a.s.trip.mins ?? 999) - (b.s.trip.mins ?? 999)
        : by === 'cost' ? a.s.cost_for_two - b.s.cost_for_two : by === 'costly' ? b.s.cost_for_two - a.s.cost_for_two
        : ((b.s.rating ?? 4) - b.s.trip.km / 12) - ((a.s.rating ?? 4) - a.s.trip.km / 12)))
  }, [data, params, dining, veg, hidden])
  const ask = useAsk(), on = KEYS.filter(k => get(k)), browsing = !on.length
  const cravings = veg ? CRAVINGS.filter(([c]) => data?.some(s => s.dishes.some(d => d.veg && d.name.toLowerCase().includes(c.toLowerCase())))) : CRAVINGS
  const away = (data ?? []).filter(s => hidden.includes(s.id)).length
  const chip = (k, v, label) => <button className="chip" aria-pressed={get(k) === v} onClick={() => change({ [k]: get(k) === v ? '' : v })}>{label}{get(k) === v && <X size={14} />}</button>
  const seen = (data ?? []).filter(s => !hidden.includes(s.id) && (!veg || s.dishes.some(d => d.veg))), [allCats, setAllCats] = useState(false), [offers, setOffers] = useState(false)
  const pickCat = (name) => { setParams(name ? { q: name } : {}, { replace: true }); setAllCats(false); scrollTo(0, 0) }
  const near = list.map(l => l.s).filter(s => s.is_open && s.trip.reachable).sort((a, b) => ((b.rating ?? 4) - b.trip.mins / 60) - ((a.rating ?? 4) - a.trip.mins / 60)).slice(0, 12)
  const set = ['sort', 'food', 'cost', 'top'].filter(get).length

  return (
    <>
      <nav className="modes" aria-label="How to eat"><div className="wrap">
        <NavLink to="/delivery"><i><Bike size={24} /></i>Delivery</NavLink>
        <NavLink to="/dining"><i><Utensils size={22} /></i>Dining Out</NavLink>
      </div></nav>

      {browsing && !dining && <div className="stage-wrap"><Banner data={seen} onOffers={() => setOffers(true)} /></div>}
      {!dining && <>
        {browsing && config.coupons.some(c => c.freeDelivery) && <div className="wrap"><button className="gold" onClick={() => setOffers(true)}><i><Bike size={20} /></i><span>{config.coupons.find(c => c.freeDelivery).text}. <b>Know more<ChevronRight size={14} /></b></span></button></div>}
        <div className="cats"><div className="wrap"><div role="group" aria-label="Dishes">
          <button className="cat deal-cat" aria-pressed={get('cost') === '200'} onClick={() => setParams(get('cost') === '200' ? {} : { cost: '200' }, { replace: true })}><span><small>MEALS UNDER</small><b>₹200</b><em>Explore<ChevronRight size={11} /></em></span></button>
          <button className="cat" aria-pressed={!get('q') && get('cost') !== '200'} onClick={() => pickCat('')}><Cut image={veg ? 'photo-pb' : 'c7'} eager />All</button>
          {cravings.slice(0, 11).map(([name, img, vegImg]) => <button key={name} className="cat" aria-pressed={q === name.toLowerCase()} onClick={() => pickCat(name)}><Cut image={veg && vegImg || img} eager />{name}</button>)}
          <button className="cat all-cats" onClick={() => setAllCats(true)}><i><Utensils size={22} /></i>See all</button></div></div></div>
      </>}

      <div className="wrap list">
        <div className="chips">
          <button className="chip" aria-pressed={set > 0} onClick={() => setFilters('sort')}><SlidersHorizontal size={16} />Filters{set > 0 && ` (${set})`}<ChevronDown size={15} /></button>
          {get('q') && !cravings.some(([c]) => c.toLowerCase() === q) && chip('q', get('q'), `“${get('q')}”`)}{get('sort') && chip('sort', get('sort'), SORTS[get('sort')])}{get('food') && chip('food', get('food'), get('food'))}{get('cost') && get('cost') !== '200' && chip('cost', get('cost'), COSTS[get('cost')] ?? `Up to ₹${get('cost')}`)}
          {!dining && chip('fast', '1', <><Zap size={15} fill="currentColor" />Near &amp; Fast</>)}{chip('top', '1', 'Rating 4.3+')}{chip('veg', '1', 'Pure veg')}
        </div>

        {!dining && near.length > 2 && !get('fast') && <section><h2 className="caps">Recommended for you</h2><div className="minis"><Carousel label="Recommended thelas">{near.map(s => <MiniCard key={s.id} stall={s} />)}</Carousel></div></section>}
        {browsing && data?.length > 0 && <section><h2 className="caps">Explore more</h2><div className="tiles">
          <button className="tile" onClick={() => setOffers(true)}><Tag />Offers</button>
          <Link className="tile" to="/ask" onClick={ask}><i className="t-star"><Star size={32} /></i>Match my taste</Link>
          <Link className="tile" to={dining ? '/delivery' : '/dining'}>{dining ? <Scooter /> : <Table />}{dining ? 'Order in' : 'Book a table'}</Link>
          <Link className="tile" to="/account/collections"><Cards />Collections</Link>
          {COLLECTIONS.map(c => <Link key={c.name} className="tile photo" to={`?${c.query}`}><Cut image={veg && c.vegImage || c.image} />{c.name}</Link>)}</div></section>}

        <h1 className="caps">{places.error && !data ? 'Thelas' : !data ? 'Finding thelas near you' : get('q') ? `${list.length} ${list.length === 1 ? 'thela' : 'thelas'} for “${get('q')}”` : dining ? `${list.length} ${list.length === 1 ? 'thela' : 'thelas'} with seating in ${config.city}` : `${list.filter(l => l.s.is_open && l.s.trip.reachable).length} thelas delivering to you`}</h1>
        {places.error && !data ? <Problem error={places.error} retry={places.reload} />
          : !data ? <div className="cards" role="status" aria-label="Loading thelas">{[1, 2, 3, 4, 5, 6].map(n => <div key={n} className="ghost" />)}</div>
          : list.length ? <div className="cards">{list.map(({ s, match }) => <StallCard key={s.id} stall={s} match={match} dining={dining} />)}</div>
          : browsing && !veg && !away ? <Empty title="No thelas here yet" to="/owner/new" action="Add your thela">Sell food? Yours can be the first.</Empty>
          : <div className="empty"><h2>No thela matches that</h2><p>Try another dish, or clear your search and filters.{veg && ' Veg mode is on, so only thelas with veg dishes show.'}</p><button className="btn" onClick={() => setParams({}, { replace: true })}>Clear all</button></div>}
        {away > 0 && <p className="away">{away} {away === 1 ? 'thela is' : 'thelas are'} hidden. <button className="text" onClick={showHidden}>Show again</button></p>}
      </div>
      {allCats && <Dialog className="tall" title="Cuisines and dishes" onClose={() => setAllCats(false)}><CatGrid data={seen} veg={veg} cravings={cravings} onPick={pickCat} /></Dialog>}
      {offers && <Dialog className="small" title="Offers for you" onClose={() => setOffers(false)}><Offers /></Dialog>}
      {filters && <Filters first={filters} dining={dining} foods={[...new Set((data ?? []).flatMap(s => s.cuisines))].sort()} now={{ sort: get('sort'), food: get('food'), top: get('top'), cost: get('cost') }} onClose={() => setFilters(false)} onApply={v => { change(v); setFilters(false) }} />}
    </>
  )
}

/** Every coupon that can still work for this person. Tap one to copy it. */
export function Offers() {
  const { config, user, say } = useStore()
  return <div className="group">{config.coupons.filter(c => !(c.firstOrder && user?.ordered)).map(c => <button key={c.code} className="row" onClick={() => navigator.clipboard.writeText(c.code).then(() => say(`${c.code} copied`), () => say(`The code is ${c.code}`))}>
    <BadgePercent size={22} className="blue" /><span><b>{c.text}</b><small>On orders from ₹{c.min}. The best one is applied in your cart by itself.</small><em className="code-tag">{c.code}</em></span></button>)}</div>
}

/** Photos of real dishes on today's menus, plus the popular searches. */
function CatGrid({ data, veg, cravings, onPick }) {
  const tiles = [...cravings.map(([n, i, v]) => [n, veg && v || i]), ...data.flatMap(s => s.dishes.filter(d => d.image && (!veg || d.veg)).map(d => [d.name, d.image]))]
  return <div className="cat-grid">{[...new Map(tiles.map(t => [t[0].toLowerCase(), t])).values()].map(([name, img]) => <button key={name} onClick={() => onPick(name)}><Cut image={img} />{name}</button>)}</div>
}

/** The big moving banner behind the header. */
function Banner({ data, onOffers }) {
  const { config, user, veg } = useStore(), nav = useNavigate(), ask = useAsk(), c = config.coupons.filter(c => c.percent && !(c.firstOrder && user?.ordered)).sort((a, b) => b.percent - a.percent)[0]
  const seats = data.filter(s => s.seats > 0).length, free = config.coupons.find(c => c.freeDelivery)
  const slides = [
    c && { key: 'deal', look: 'fest', art: ['pot-r2', 'pot-cu1'], small: c.firstOrder ? 'YOUR FIRST ORDER' : 'ON YOUR ORDER', big: `${c.percent}% OFF`, text: `Up to ₹${c.upTo} with code ${c.code}`, go: 'Order now', run: () => document.querySelector('.cards')?.scrollIntoView() },
    { key: 'ask', look: 'taste', art: veg ? ['about', 'r1'] : ['home', 'cu4'], small: 'TOO MANY OPTIONS?', big: 'Match my taste', text: 'Answer three quick questions', go: 'Help me choose', run: ask },
    free && { key: 'free', look: 'night', art: ['delivery'], small: 'ON THE HOUSE', big: 'FREE delivery', text: `On orders above ₹${free.min} with code ${free.code}`, go: 'See offers', run: onOffers },
    seats > 0 && { key: 'dine', look: 'dine', art: veg ? ['cu2', 'about'] : ['cu3', 'fi1'], small: 'EAT THERE INSTEAD', big: 'Book a table', text: `${seats} thelas with seating`, go: 'See thelas', run: () => nav('/dining') },
  ].filter(Boolean), [stop, setStop] = useState(false), [n, setN] = useState(0), tick = useTick(5000, !stop), at = (tick + n + slides.length * 99) % slides.length
  useEffect(() => { document.documentElement.dataset.stage = slides[at].look; return () => { delete document.documentElement.dataset.stage } }, [at])
  return <section className="stage" aria-roledescription="carousel" aria-label="Highlights" onPointerEnter={e => e.pointerType === 'mouse' && setStop(true)} onPointerLeave={() => setStop(false)} onFocus={() => setStop(true)} onBlur={() => setStop(false)}>
    <div className="track" style={{ transform: `translateX(${-100 * at}%)` }}>{slides.map((s, i) => <div key={s.key} className={`slide ${s.look} ${i === at ? 'now' : ''}`} inert={i !== at}>
      <div className="arch" />{s.art.map(a => <img key={a} src={`/cut/${a}.webp`} alt="" />)}
      <div className="slide-text"><small>{s.small}</small><h2><span>{s.big}</span></h2><p>{s.text}</p><button onClick={s.run}>{s.go}<ChevronRight size={17} /></button></div></div>)}</div>
    <div className="dots">{slides.map((s, i) => <button key={s.key} aria-label={`Show ${s.big}`} aria-current={i === at || undefined} className={i === at ? 'now' : ''} onClick={() => setN(x => x + i - at)} />)}</div>
  </section>
}

function Filters({ first, foods, now, dining, onClose, onApply }) {
  const [v, set] = useState(now), [tab, setTab] = useState(first)
  const groups = {
    sort: ['Sort by', Object.entries(SORTS).filter(([k]) => !(dining && k === 'time'))],
    food: ['Cuisines', [['', 'All cuisines'], ...foods.map(f => [f, f])]],
    top: ['Rating', [['', 'Any rating'], ['1', '4.3 and above']]],
    cost: ['Cost for two', Object.entries(COSTS).sort((a, b) => a[0] - b[0])],
  }
  return (
    <Dialog className="filters" title="Filters and sorting" onClose={onClose}>
      <div className="filter-body">
        <div className="filter-tabs">{Object.entries(groups).map(([k, [label, options]]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{label}{v[k] && <small>{options.find(([o]) => o === v[k])?.[1]}</small>}</button>)}</div>
        <fieldset key={tab} ><legend className="sr">{groups[tab][0]}</legend>{groups[tab][1].map(([k, label]) => <label key={k}><input type="radio" name={tab} checked={v[tab] === k} onChange={() => set({ ...v, [tab]: k })} />{label}</label>)}</fieldset>
      </div>
      <div className="form-actions end"><button className="btn ghosted" onClick={() => set({ sort: '', food: '', top: '', cost: '' })}>Clear all</button><button className="btn" onClick={() => onApply(v)}>Apply</button></div>
    </Dialog>
  )
}
