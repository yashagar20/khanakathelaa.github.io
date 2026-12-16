import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useStore } from '../store.jsx'
import { Carousel, Food, rs, useTitle, VegToggle } from '../ui.jsx'
import { AccountLinks } from '../App.jsx'
import { Plates } from '../Plates.jsx'
import Search from '../Search.jsx'
import { COLLECTIONS, CRAVINGS } from '../collections.js'

const count = (n) => `${n} ${n === 1 ? 'place' : 'places'}`
export default function Landing() {
  useTitle('')
  const { config, places, pickArea, area, user, veg } = useStore(), nav = useNavigate()
  const all = places.data ?? []
  // One dish per thela first, then second helpings, so no single thela fills the row.
  const tops = all.filter(s => s.is_open && s.trip.reachable).map(s => s.dishes.filter(d => d.bestseller && d.image && (!veg || d.veg)).slice(0, 2).map(d => ({ d, s })))
  const favourites = [...tops.flatMap(t => t.slice(0, 1)), ...tops.flatMap(t => t.slice(1))]
  const cuisines = [...new Set(all.flatMap(s => s.cuisines))].sort()
  return (
    <>
      <section className="hero">
        <Plates />
        <div className="wrap hero-top"><VegToggle /><AccountLinks /></div>
        <div className="hero-in">
          <h1><span className="logo" aria-label="khana ka thela">{['khana', 'ka', 'thela'].map((w, i) => <span key={w} className="word" aria-hidden="true"><i style={{ '--i': i }}>{w}</i></span>)}</span><span className="tagline">Discover the best street food in {config.city}</span></h1>
          <Search />
        </div>
      </section>
      <div className="wrap landing">
        <div className="ways">
          <Link to="/delivery"><Food image={veg ? 'photo-dosa' : 'r2'} eager /><div><h2>Order online</h2><p>Hot from the cart to your door</p></div></Link>
          <Link to="/dining"><Food image={veg ? 'photo-pb' : 'fi1'} eager /><div><h2>Book a table</h2><p>At thelas with seating</p></div></Link>
          <Link to="/owner/new"><Food image={veg ? 'photo-idli' : 'c6'} eager /><div><h2>Add your thela</h2><p>Start taking orders</p></div></Link>
        </div>

        {all.length > 0 && <>
          {favourites.length > 3 && <section><h2 className="big">Dishes people come back for</h2><p className="soft">Bestsellers from thelas open now that deliver to {area}</p>
            <Carousel label="Bestselling dishes">{favourites.map(({ d, s }) => <Link key={d.id} className="plate" to={`/thela/${s.slug}?dish=${encodeURIComponent(d.name)}`}><span><Food image={d.image} /></span><h3>{d.name}</h3><p className="soft">{s.name}</p><p><b>{rs(d.price)}</b> in {s.trip.mins} min</p></Link>)}</Carousel></section>}
          <section><h2 className="big">Collections</h2>
            <div className="sub"><p>Lists of {config.city}’s street food, sorted by what you are in the mood for</p><Link to="/delivery">All thelas in {config.city} <ChevronRight size={16} /></Link></div>
            <div className="collections">{COLLECTIONS.map(c => <Link key={c.name} to={`/delivery?${c.query}`}><Food image={veg && c.vegImage || c.image} /><div><h3>{c.name}</h3><p>{count(all.filter(c.test).length)} <ChevronRight size={14} /></p></div></Link>)}</div>
          </section>
          <section className="own"><div><h2>You cook. We bring the hungry.</h2><p>Put your thela online in a few minutes. Orders ring on your phone, riders share their location, and you see what sells and when.</p><Link className="btn" to={user?.stalls.length ? '/owner' : '/owner/new'}>{user?.stalls.length ? 'Open my dashboard' : 'Add your thela'}</Link></div><img src="/cut/r1.webp" alt="" /><img src="/cut/cu2.webp" alt="" /></section>
          <section><h2 className="big">Popular localities in and around {config.city}</h2>
            <div className="localities">{config.areas.map(a => <button key={a} onClick={() => { pickArea(a); nav('/delivery') }}><span><b>{a}</b>{count(all.filter(s => s.area === a).length)}</span><ChevronRight size={20} /></button>)}</div>
          </section>
          <section><h2 className="big">Explore options near me</h2>
            <details><summary>Popular cuisines near me</summary><p>{cuisines.map(c => <Link key={c} to={`/delivery?food=${encodeURIComponent(c)}`}>{c} near me</Link>)}</p></details>
            <details><summary>Popular dishes near me</summary><p>{CRAVINGS.map(([c]) => <Link key={c} to={`/delivery?q=${encodeURIComponent(c)}`}>{c} near me</Link>)}</p></details>
            <details><summary>All thelas in {config.city}</summary><p>{all.map(s => <Link key={s.id} to={`/thela/${s.slug}`}>{s.name}</Link>)}</p></details>
          </section>
        </>}
      </div>
    </>
  )
}
