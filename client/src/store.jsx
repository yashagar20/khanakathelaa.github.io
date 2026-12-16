import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'

export async function api(method, path, body) {
  let res
  try {
    res = await fetch('/api' + path, { method, headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) })
  } catch { throw new Error('You seem to be offline. Check your connection and try again.') }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw Object.assign(new Error(data?.error ?? 'The server is not answering. Try again in a moment.'), { status: res.status })
  return data
}

/** Loads a GET endpoint, optionally again every `every` ms while the tab is visible, or in the background too with `always`. */
export function useLoad(path, every, always) {
  const [state, set] = useState({ path: null, data: null, error: null })
  const latest = useRef(0)
  const reload = useCallback(async () => {
    if (!path) return
    const n = ++latest.current
    try { const data = await api('GET', path); if (n === latest.current) set({ path, data, error: null }) }
    catch (error) { if (n === latest.current) set(s => ({ path, data: s.path === path ? s.data : null, error })) }
  }, [path])
  useEffect(() => {
    reload()
    const t = every && setInterval(() => { if (always || !document.hidden) reload() }, every)
    return () => { latest.current++; clearInterval(t) }
  }, [reload, every])
  const fresh = state.path === path
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, reload }
}

const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback } catch { return fallback } }
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode: keep going without saving */ } }

const Ctx = createContext(null)
export const useStore = () => useContext(Ctx)
const MAX_AWAY = 20 // km from the nearest area before we say we do not deliver there
export const kmBetween = ([a, b], [c, d]) => Math.hypot((a - c) * 111.2, (b - d) * 111.2 * Math.cos(a * Math.PI / 180))
export const position = (opts) => new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(ok, no, { timeout: 10000, maximumAge: 300000, ...opts }) : no({ code: 2 }))

const cartStall = ({ id, slug, name, color }) => ({ id, slug, name, color })
const cartItem = ({ id, name, price, veg }, qty) => ({ id, name, price, veg, qty })
const EMPTY = { stall: null, items: [] }

export function Store({ children }) {
  const [config, setConfig] = useState(null)
  const [failed, setFailed] = useState(null)
  const [user, setUser] = useState(undefined) // undefined while we check
  const [area, setArea] = useState(() => read('kkt-area', null))
  const [cart, setCart] = useState(() => read('kkt-cart', EMPTY))
  const [swap, setSwap] = useState(null) // a cart waiting on "start a new cart?"
  const [toast, setToast] = useState(null)
  const [locating, setLocating] = useState(false), attempt = useRef(0)
  const [auth, setAuth] = useState(null) // 'login', 'signup' or closed
  const [veg, setVeg] = useState(() => read('kkt-veg', false)) // veg mode: only veg dishes, and the app turns green
  const [hidden, setHidden] = useState(() => read('kkt-hidden', [])) // thelas this person does not want to see
  const [theme, setTheme] = useState(() => read('kkt-theme', 'dark')) // dark, light or device
  const [lists, setLists] = useState(null) // the thela whose collections are being changed
  useLayoutEffect(() => {
    const sun = matchMedia('(prefers-color-scheme: light)'), paint = () => {
      const look = theme === 'device' ? sun.matches ? 'light' : 'dark' : theme
      document.documentElement.dataset.theme = look; document.querySelector('meta[name=theme-color]').content = look === 'dark' ? '#16161A' : '#F4F5F9'
    }
    paint(); write('kkt-theme', theme); sun.addEventListener('change', paint)
    return () => sun.removeEventListener('change', paint)
  }, [theme])
  const places = useLoad(config && area ? `/stalls?area=${encodeURIComponent(area)}` : null)

  useEffect(() => {
    const start = (tries) => Promise.all([api('GET', '/config'), api('GET', '/me')]).then(([c, u]) => {
      setConfig(c); setUser(u)
      setArea(a => c.areas.includes(a) ? a : c.areas[0])
    }).catch(e => tries ? setTimeout(start, 1000, tries - 1) : setFailed(e))
    start(3) // the server may still be waking up
  }, [])
  useEffect(() => write('kkt-area', area), [area])
  useEffect(() => write('kkt-cart', cart), [cart])
  useEffect(() => write('kkt-veg', veg), [veg])
  useEffect(() => write('kkt-hidden', hidden), [hidden])
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t) } }, [toast])

  const say = useCallback((text, action) => setToast({ text, action, at: Date.now() }), [])
  /** Finds the nearest delivery area. The exact position is only used here in the browser and is never sent anywhere. */
  const locate = async (asked) => {
    const n = ++attempt.current
    setLocating(true)
    try {
      const { coords: c } = await position()
      if (n !== attempt.current) return // they picked an area themselves meanwhile
      const [near, km] = Object.entries(config.coords).map(([a, p]) => [a, kmBetween(p, [c.latitude, c.longitude])]).sort((x, y) => x[1] - y[1])[0]
      if (km > MAX_AWAY) return say(`We only deliver in ${config.city} for now, so we are showing ${area}.`)
      setArea(near); write('kkt-picked', false); say(`Delivering to ${near}`)
    } catch (e) {
      if (n === attempt.current && asked) say(e.code === 1 ? 'Location is blocked. Allow it in your browser settings, or pick your area.' : 'We could not find your location. Pick your area from the list.')
    } finally { if (n === attempt.current) setLocating(false) }
  }
  const pickArea = (a) => { attempt.current++; setLocating(false); write('kkt-picked', true); setArea(a) }
  // Look once per visit, unless they chose an area by hand last time.
  useEffect(() => { if (config && !read('kkt-picked', false)) locate(false) }, [config])

  const setQty = (stall, item, qty) => {
    if (qty > 20) return void say('You can order up to 20 of one dish.')
    if (qty > 0 && cart.stall && cart.stall.id !== stall.id && cart.items.length) return void setSwap({ stall: cartStall(stall), items: [cartItem(item, qty)] })
    setCart(c => {
      const rest = c.items.some(i => i.id === item.id)
        ? c.items.map(i => i.id === item.id ? { ...i, qty } : i).filter(i => i.qty > 0)
        : qty > 0 ? [...c.items, cartItem(item, qty)] : c.items
      return rest.length ? { stall: cartStall(stall), items: rest } : EMPTY
    })
    return true
  }
  const value = {
    config, failed, user, setUser, area, setArea, pickArea, locate, locating, cart, setCart, setQty, say, toast, auth, setAuth, places, veg, setVeg, hidden,
    hide: (stall) => setHidden(h => [...new Set([...h, stall.id])]), showHidden: () => setHidden([]), unhide: (stall) => { setHidden(h => h.filter(id => id !== stall.id)); say(`${stall.name} is back in your feed`) }, theme, setTheme, lists, setLists,
    clearCart: () => setCart(EMPTY),
    qtyOf: (id) => cart.items.find(i => i.id === id)?.qty ?? 0,
    count: cart.items.reduce((s, i) => s + i.qty, 0),
    setToast, swap, cancelSwap: () => setSwap(null),
    confirmSwap: () => { setCart(swap); setSwap(null) },
    /** Fills the cart in one go, asking first if that would replace something. True if it happened right away. */
    fillCart(stall, items) {
      const next = { stall: cartStall(stall), items: items.map(i => cartItem(i, i.qty)) }
      cart.items.length ? setSwap(next) : setCart(next)
      return !cart.items.length
    },
    async logOut() {
      try { await api('POST', '/logout') } catch (e) { return say(e.message) }
      write('kkt-cart', EMPTY)
      location.assign('/') // a full load, so nothing from this account stays in memory
    },
    async toggleSaved(stall) {
      const saved = !user.saved.includes(stall.id)
      try { const list = await api('PUT', `/saved/${stall.id}`, { saved }); setUser(u => ({ ...u, saved: list })); saved ? say('Added to Bookmarks', { label: 'Change', run: () => setLists(stall) }) : say('Removed from Bookmarks') }
      catch (e) { say(e.message) }
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
