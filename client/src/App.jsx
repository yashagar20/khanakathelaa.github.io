import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ChevronRight, Phone, ShoppingBag, X } from 'lucide-react'
import { useStore } from './store.jsx'
import { Collections, Dialog, Empty, faceOf, Food, Greeting, Loading, Problem, rs, useAsk, useBestCoupon, VegToggle } from './ui.jsx'
import { still, usePageSlide } from './motion.js'
import { Bag, Cloche, House, Star } from './Art.jsx'
import Search from './Search.jsx'
import Landing from './pages/Landing.jsx'
import Explore from './pages/Explore.jsx'
import Stall from './pages/Stall.jsx'
import Checkout from './pages/Checkout.jsx'
import { AuthForm, Login } from './pages/Login.jsx'
import Order from './pages/Order.jsx'
import Account from './pages/Account.jsx'
import Ask from './pages/Ask.jsx'
import Ride from './pages/Ride.jsx'
import Partner, { NewStall } from './pages/Partner.jsx'

function Private({ children }) {
  const { user } = useStore(), loc = useLocation()
  return user ? children : <Navigate to="/login" replace state={{ from: loc.pathname }} />
}

export function AccountLinks() {
  const { user, setAuth, count } = useStore()
  return (
    <nav className="links" aria-label="Main">
      <Link className={user?.stalls.length ? '' : 'new-owner'} to={user?.stalls.length ? '/owner' : '/owner/new'}>{user?.stalls.length ? 'My thela' : 'Add your thela'}</Link>
      {user ? <Link to="/account" className="who"><i aria-hidden="true">{user.name[0]}</i>{user.name.split(' ')[0]}</Link>
        : <><button onClick={() => setAuth('login')}>Log in</button><button onClick={() => setAuth('signup')}>Sign up</button></>}
      <Link to="/cart" className="cart-link" aria-label={`Cart, ${count} ${count === 1 ? 'dish' : 'dishes'}`}><ShoppingBag size={22} />{count > 0 && <b key={count}>{count}</b>}</Link>
    </nav>
  )
}

const Header = ({ deep, home }) => <header className={`top ${deep ? 'deep' : ''} ${home ? 'home' : ''}`}><div className="top-in"><Link to="/" className="logo">khana ka thela</Link><Search /><VegToggle /><AccountLinks /></div></header>

/** Hidden while scrolling down, back as soon as you scroll up. Also tells the header when the page has left the top. */
function useScrollState() {
  useEffect(() => {
    let last = scrollY
    const read = () => { const y = Math.max(0, scrollY), d = document.documentElement; d.toggleAttribute('data-scrolled', y > 70); if (Math.abs(y - last) > 8) { d.toggleAttribute('data-down', y > last && y > 160); last = y } }
    addEventListener('scroll', read, { passive: true }); read()
    return () => removeEventListener('scroll', read)
  }, [])
}

function AskButton() {
  return <button className="ask-button" aria-label="Help me choose what to eat" onClick={useAsk()}><Star size={30} /></button>
}

/** An outline that fills in when its page is open. The highlight glides over from the tab before. */
const Tab = ({ to, Icon, size = 25, early, children }) => <NavLink to={to}>{({ isActive }) => <>{isActive && <u />}<i><Icon size={size} lit={isActive && !early} key={isActive && !early} /></i>{children}</>}</NavLink>
function BottomBar({ pathname, early }) {
  const bar = useRef(null), was = useRef(null)
  useLayoutEffect(() => {
    const mark = bar.current.querySelector('.active u'), old = was.current
    if (!mark) return
    const now = was.current = { box: mark.getBoundingClientRect(), pill: mark.closest('span') }
    if (!old || old.box.left === now.box.left || still()) return
    // Within one pill the highlight glides; in the other pill it grows in place, so it never covers a name.
    const from = old.pill === now.pill ? `translateX(${old.box.left + old.box.width / 2 - now.box.left - now.box.width / 2}px) scaleX(${old.box.width / now.box.width})` : 'scale(.5)'
    mark.animate({ transform: [from, 'none'] }, { duration: 320, easing: 'cubic-bezier(.2, .9, .2, 1)' })
  }, [pathname])
  return <div className="bottom" ref={bar}><AskButton /><nav aria-label="App">
    <span><Tab early={early} to="/delivery" Icon={House}>Delivery</Tab><Tab early={early} to="/account/orders" Icon={Bag}>History</Tab></span><span><Tab early={early} to="/dining" Icon={Cloche} size={26}>Dining</Tab></span>
  </nav></div>
}

function CartBar({ pathname }) {
  const { cart, count, places, clearCart, say, veg } = useStore(), [asking, setAsking] = useState(false), best = useBestCoupon(), menu = pathname.startsWith('/thela/')
  if (!count || !(['/', '/delivery', '/dining'].includes(pathname) || menu)) return null
  const stall = places.data?.find(s => s.id === cart.stall.id), image = stall && faceOf(stall, veg), items = `${count} ${count === 1 ? 'item' : 'items'}`
  if (menu) return <div className="cartbar dock">{best?.saves > 0 && <p className="saving" key={best.saves}>You save {rs(best.saves)} with {best.code}</p>}
    <Link to="/cart" className="continue"><span className="thumb"><Food image={image} eager /></span><span className="roll"><i key={count}>{items} added</i></span><b>Continue<ChevronRight size={20} /></b></Link></div>
  return (
    <div className="cartbar"><div className="cart-card">
      <span className="thumb"><Food image={image} eager /></span>
      <div><b>{cart.stall.name}</b><Link to={`/thela/${cart.stall.slug}`}>View menu<ChevronRight size={14} /></Link></div>
      <Link to="/cart" className="go"><b>View cart</b><small>{items}</small></Link>
      <button className="clear" aria-label="Empty the cart" onClick={() => setAsking(true)}><X size={17} /></button></div>
      {asking && <Dialog className="small" title="Empty your cart?" onClose={() => setAsking(false)}><p>This removes {items} from {cart.stall.name}.</p><div className="form-actions end"><button className="btn plain" onClick={() => setAsking(false)}>Keep it</button><button className="btn" onClick={() => { clearCart(); say('Cart emptied') }}>Empty cart</button></div></Dialog>}
    </div>
  )
}

/** The finder's opening, kept out of sight until its button is pressed. It sits outside the pages so it can cover the change. */
const Flood = ({ name }) => <div className="flood" hidden aria-hidden="true"><div><i /><b /></div><Star size={104} /><Greeting name={name} /></div>

/**
 * How the app opens: a red screen with the name, then the ring while the first page gets ready, then the banner rolls out.
 * `boot` is 'splash', then 'wait', then empty.
 */
function useBoot(ready) {
  const [boot, setBoot] = useState(() => still() ? '' : 'splash'), [rested, setRested] = useState(false)
  useEffect(() => {
    if (!boot) return
    const a = setTimeout(setBoot, 1550, 'wait'), b = setTimeout(setRested, 2700, true)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [])
  const now = boot === 'wait' && rested && ready ? '' : boot
  useLayoutEffect(() => {
    const d = document.documentElement.dataset
    if (now) { d.boot = now; return }
    if (!d.boot) return
    delete d.boot; d.unfold = ''
    const t = setTimeout(() => { delete d.unfold }, 800)
    return () => clearTimeout(t)
  }, [now])
  return now
}
const Splash = () => <div className="splash" aria-hidden="true"><p><b>khana ka thela</b><small>STREET FOOD, AT YOUR DOOR</small></p></div>

export default function App() {
  const { config, failed, user, places } = useStore(), boot = useBoot(!!failed || !!(config && user !== undefined && (places.data || places.error)))
  return <><Pages boot={boot} />{boot === 'splash' && <Splash />}</>
}

const phone = () => matchMedia('(max-width: 720px)').matches
function Pages({ boot }) {
  const { config, failed, user, toast, swap, confirmSwap, cancelSwap, cart, auth, setAuth, veg, lists, setLists, setToast } = useStore()
  const nav = useNavigate(), place = usePageSlide(), { pathname } = place
  useScrollState()
  const studio = pathname.startsWith('/owner') && pathname !== '/owner/new'
  const bare = studio || pathname.startsWith('/ride/') || pathname === '/login' || pathname === '/signup' || pathname === '/ask' // these fill the whole screen
  useLayoutEffect(() => { document.documentElement.toggleAttribute('data-veg', veg && !studio) }, [veg, studio])
  if (failed) return <Problem error={failed} retry={() => location.reload()} />
  if (!config || user === undefined) return <Loading />
  return (
    <>
      <a href="#main" className="skip">Skip to content</a>
      {pathname !== '/' && !bare && <Header home={pathname === '/delivery'} deep={pathname.startsWith('/thela/') || pathname === '/cart' || pathname.startsWith('/account') || pathname.startsWith('/order/')} />}
      <main id="main" tabIndex={-1}>
        <Routes location={place}>
          <Route path="/" element={phone() ? <Navigate to="/delivery" replace /> : <Landing />} />
          <Route path="/ask" element={<Ask />} />
          <Route path="/delivery" element={<Explore key="delivery" />} />
          <Route path="/dining" element={<Explore key="dining" dining />} />
          <Route path="/thela/:slug" element={<Stall />} />
          <Route path="/cart" element={<Checkout />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Login signup />} />
          <Route path="/order/:code" element={<Private><Order /></Private>} />
          <Route path="/ride/:token" element={<Ride />} />
          <Route path="/account/:tab?" element={<Private><Account /></Private>} />
          <Route path="/owner/new" element={<Private><NewStall /></Private>} />
          <Route path="/owner/:id?/:tab?" element={<Private><Partner /></Private>} />
          <Route path="*" element={<div className="page"><Empty title="This page does not exist">The link may be old or mistyped.</Empty></div>} />
        </Routes>
      </main>
      <CartBar pathname={pathname} />
      {!bare && <footer className="foot"><div className="wrap">
        <Link to="/" className="logo">khana ka thela</Link>
        <div className="foot-cols">
          <div><h2>Eat</h2><Link to="/delivery">Order online</Link><Link to="/dining">Book a table</Link><Link to="/ask">Help me choose</Link><Link to="/account/collections">Your collections</Link></div>
          <div><h2>Your orders</h2><Link to="/account/orders">Track an order</Link><Link to="/account/bookings">Table bookings</Link><Link to="/account/addresses">Addresses</Link></div>
          <div><h2>For thelas</h2><Link to="/owner/new">Add your thela</Link><Link to="/owner">Owner dashboard</Link></div>
          <div><h2>Help</h2><a href="tel:+916287007321"><Phone size={15} aria-hidden="true" /> 6287007321</a></div>
        </div>
        <p>Prices on menus are set by each thela. Delivery, GST and fees are added in your cart.</p>
      </div></footer>}
      {['/delivery', '/dining', '/account/orders', '/'].includes(pathname) && <BottomBar pathname={pathname} early={boot === 'splash'} />}
      {lists && user && <Collections stall={lists} onClose={() => setLists(null)} />}
      {boot && !bare && <div className="boot-wait"><Loading what="Opening Khana Ka Thela" /></div>}
      <Flood name={user ? user.name.split(' ')[0] : 'there'} />
      {auth && !user && <Dialog key={auth} className="small" title={auth === 'signup' ? 'Sign up' : 'Log in'} onClose={() => setAuth(null)}><AuthForm signup={auth === 'signup'} onSwitch={setAuth} onShop={() => setTimeout(nav, 0, '/owner/new')} /></Dialog>}
      {swap && (
        <Dialog className="small" title={cart.stall?.id === swap.stall.id ? 'Replace your cart?' : 'Replace cart item?'} onClose={cancelSwap}>
          <p>{cart.stall?.id !== swap.stall.id && 'One order can only come from one thela. '}This replaces the dishes from {cart.stall?.name} in your cart with {swap.items.map(i => i.name).join(', ')} from {swap.stall.name}.</p>
          <div className="form-actions end"><button className="btn plain" onClick={cancelSwap}>Keep my cart</button><button className="btn" onClick={() => { confirmSwap(); if (pathname.startsWith('/order/') || pathname.startsWith('/account')) nav('/cart') }}>Replace</button></div>
        </Dialog>
      )}
      <div className="toast" role="status">{toast && <span key={toast.at}>{toast.text}{toast.action && <button onClick={() => { toast.action.run(); setToast(null) }}>{toast.action.label}</button>}</span>}</div>
    </>
  )
}
