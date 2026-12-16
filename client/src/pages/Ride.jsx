import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { MapPin, Navigation, Phone } from 'lucide-react'
import { api, useLoad, useStore } from '../store.jsx'
import { collect, Loading, Problem, useTitle } from '../ui.jsx'

const SEND_EVERY = 4000
const STEPS = 24

/** What the rider sees. Opened from the thela's secret link, with no account. */
export default function Ride() {
  useTitle('Delivery')
  const { token } = useParams(), { config, say } = useStore()
  const [done, setDone] = useState(false)
  const { data: d, error, reload } = useLoad(done ? null : `/ride/${token}`, 15000)
  const [mode, setMode] = useState(null) // null, 'gps' or 'test'
  const [problem, setProblem] = useState(null), [live, setLive] = useState(false), [busy, setBusy] = useState(false)
  const spot = useRef(null), route = d?.ride

  useEffect(() => {
    if (!mode) return
    let off = false, watch, lock, n = 0
    spot.current = null; setLive(false)
    const send = async () => {
      if (mode === 'test') { const k = Math.min(1, n++ / STEPS), { from, to } = route; spot.current = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k] }
      if (!spot.current) return
      try { await api('POST', `/ride/${token}/at`, { lat: spot.current[0], lng: spot.current[1] }); if (!off) { setLive(true); setProblem(null) } }
      catch (e) { if (off) return; setLive(false); setProblem(e.message); if (e.status === 404) { setMode(null); reload() } }
    }
    // Keeps the screen on, because phones stop sharing location when it locks.
    const awake = () => { if (!document.hidden) navigator.wakeLock?.request('screen').then(l => off ? l.release() : (lock = l), () => {}) }
    if (mode === 'gps') {
      if (!navigator.geolocation) { setProblem('This phone cannot share its location.'); setMode(null); return }
      watch = navigator.geolocation.watchPosition(p => { const first = !spot.current; spot.current = [p.coords.latitude, p.coords.longitude]; if (first) send() },
        e => { setProblem(e.code === 1 ? 'Location is blocked. Allow it for this site in your browser settings, then try again.' : 'We cannot find your location. Check that GPS is on.'); if (e.code === 1) setMode(null) },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 })
      awake(); document.addEventListener('visibilitychange', awake)
    } else send()
    const t = setInterval(send, SEND_EVERY)
    return () => { off = true; clearInterval(t); if (watch != null) navigator.geolocation.clearWatch(watch); document.removeEventListener('visibilitychange', awake); lock?.release() }
  }, [mode])

  if (done) return <div className="page narrow empty"><img src="/cut/delivery.webp" alt="" /><h1>Delivered</h1><p>Location sharing is off. You can close this page.</p></div>
  if (error && (!d || error.status === 404)) return <Problem error={error} retry={reload} />
  if (!d) return <Loading what="Opening the delivery" />
  const a = d.address, goal = route.exact ? route.to.join() : `${a.line}, ${a.area}, ${config.city}`
  const finish = async () => {
    if (!confirm(`Mark ${d.code} as delivered?`)) return
    setBusy(true)
    try { await api('POST', `/ride/${token}/delivered`); setMode(null); setDone(true) } catch (e) { say(e.message); reload() }
    setBusy(false)
  }
  return (
    <div className="page narrow ride">
      <h1>Deliver {d.code}</h1>
      <p className="soft">From {d.stall.name}, {d.stall.area}</p>
      <section className={`share ${live ? 'on' : ''}`} role="status">
        <b>{!mode ? 'Your location is off' : live ? 'The customer can see you' : 'Finding you…'}</b>
        <p>{!mode ? 'Turn it on before you leave, so the customer can follow you on the map.' : 'Keep this page open. Sharing pauses if the phone locks or you switch apps, and stops for good when you deliver.'}</p>
        {problem && <p className="error" role="alert">{problem}</p>}
        {!mode ? <button className="btn wide" onClick={() => { setProblem(null); setMode('gps') }}><MapPin size={19} /> Share my location</button>
          : <button className="btn plain wide" onClick={() => { setMode(null); setLive(false) }}>Stop sharing</button>}
        {config.demo && !mode && <button className="btn plain wide" onClick={() => { setProblem(null); setMode('test') }}>Simulate a ride (testing only)</button>}
      </section>
      <section>
        <h2>{a.name}</h2>
        <p>{a.line}, {a.area}{a.landmark && `. ${a.landmark}`}</p>
        <div className="form-actions"><a className="btn plain" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(goal)}`} target="_blank" rel="noopener noreferrer"><Navigation size={18} /> Directions</a>
          <a className="btn plain" href={`tel:+91${a.phone}`}><Phone size={18} /> Call</a></div>
      </section>
      <section>
        <h2>{collect(d.total, d.payment, d.paid)}</h2>
        <ul>{d.items.map((i, n) => <li key={n}>{i.qty} × {i.name}</li>)}</ul>
        {d.note && <p>Note: {d.note}</p>}
      </section>
      <button className="btn wide" disabled={busy} onClick={finish}>Mark delivered</button>
    </div>
  )
}
