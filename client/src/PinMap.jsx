import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { LocateFixed, MapPin } from 'lucide-react'
import { position } from './store.jsx'
import { still } from './motion.js'

/** The pin stays in the middle and the map moves under it. Nothing is pinned until the person moves it or asks for their location. */
export default function PinMap({ center, spot, onMove, onClear }) {
  const box = useRef(null), map = useRef(null), tell = useRef(onMove), [busy, setBusy] = useState(false), [error, setError] = useState(null)
  tell.current = onMove
  const report = () => { const c = map.current.getCenter(); tell.current([+c.lat.toFixed(6), +c.lng.toFixed(6)]) }
  useEffect(() => {
    const m = map.current = L.map(box.current, { center, zoom: 15, fadeAnimation: false, zoomAnimation: !still(), zoomControl: false, scrollWheelZoom: 'center', doubleClickZoom: 'center', touchZoom: 'center' })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(m)
    m.on('dragend', report)
    const keys = e => { if (e.key.startsWith('Arrow')) m.once('moveend', report) }
    box.current.addEventListener('keyup', keys)
    const o = new ResizeObserver(() => m.invalidateSize()); o.observe(box.current)
    return () => { o.disconnect(); m.remove() }
  }, [])
  useEffect(() => { if (!spot) map.current.setView(center, 15, { animate: false }) }, [center.join()])
  const here = async () => {
    setBusy(true); setError(null)
    try { const { coords: c } = await position({ maximumAge: 0, enableHighAccuracy: true }); map.current?.setView([c.latitude, c.longitude], 17); tell.current([c.latitude, c.longitude]) }
    catch (e) { setError(e.code === 1 ? 'Location is blocked. Allow it in your browser settings, or move the map.' : 'We could not find you. Move the map to your door instead.') }
    setBusy(false)
  }
  return <div className="field"><div className="pin-map"><div ref={box} role="application" aria-label="Map. Move it until the pin is on your door." />
    <span className="pin-tip">{spot ? 'Order will be delivered here' : 'Move the map to your exact location'}</span><MapPin className="pin-drop" size={42} fill="currentColor" stroke="#fff" strokeWidth={1.4} />
    <button type="button" className="chip" disabled={busy} onClick={here}><LocateFixed size={16} />{busy ? 'Finding you…' : 'Use current location'}</button></div>
    {error ? <small className="error" role="alert">{error}</small> : <small>{spot ? <>Exact spot pinned. <button type="button" className="text" onClick={onClear}>Remove pin</button></> : 'Optional. The pin is saved with this address and shown to the thela and rider when you order.'}</small>}</div>
}
