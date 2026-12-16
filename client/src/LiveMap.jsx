import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { photoUrl } from './ui.jsx'
import { still } from './motion.js'

const HOME = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z"/></svg>'
const pin = (className, size, inner) => L.divIcon({ className: `pin ${className}`, iconSize: [size, size], html: inner })

/** Stall, home and rider on OpenStreetMap. The rider rolls between positions instead of jumping. */
export default function LiveMap({ ride, image }) {
  const box = useRef(null), m = useRef(null)
  const [from, to, at] = [ride.from, ride.to, ride.at].map(p => p && p.join())
  useEffect(() => {
    // No fadeAnimation: tiles appear, they do not dissolve.
    const map = L.map(box.current, { fadeAnimation: false, scrollWheelZoom: false, zoomAnimation: !still() })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(map)
    L.marker(ride.from, { icon: pin('stall', 40, image ? `<img src="${photoUrl(image)}" alt="">` : ''), title: 'Thela', alt: 'Thela', keyboard: false }).addTo(map)
    L.marker(ride.to, { icon: pin('home', 40, HOME), title: 'Delivery address', alt: 'Delivery address', keyboard: false }).addTo(map)
    map.fitBounds([ride.from, ride.to], { padding: [50, 50], maxZoom: 16 })
    m.current = { map }
    return () => { cancelAnimationFrame(m.current.frame); m.current = null; map.remove() }
  }, [from, to, image])
  useEffect(() => {
    const s = m.current
    if (!ride.at) return
    if (!s.rider) {
      s.rider = L.marker(ride.at, { icon: pin('rider', 56, '<img src="/cut/delivery.webp" alt="">'), title: 'Rider', alt: 'Rider', zIndexOffset: 1000, keyboard: false }).addTo(s.map)
      s.line = L.polyline([ride.at, ride.to], { color: '#1FA65C', weight: 4, dashArray: '2 10', interactive: false }).addTo(s.map)
      s.map.fitBounds([ride.at, ride.to, ride.from], { padding: [50, 50], maxZoom: 16 })
      return
    }
    cancelAnimationFrame(s.frame)
    const a = s.rider.getLatLng(), t0 = performance.now(), ms = still() ? 1 : 4500
    const step = (now) => {
      const k = Math.min(1, Math.max(0, (now - t0) / ms)), p = [a.lat + (ride.at[0] - a.lat) * k, a.lng + (ride.at[1] - a.lng) * k]
      s.rider.setLatLng(p); s.line.setLatLngs([p, ride.to])
      if (k < 1) s.frame = requestAnimationFrame(step)
      else if (!s.map.getBounds().contains(p)) s.map.panTo(p)
    }
    s.frame = requestAnimationFrame(step)
  }, [at, from, to, image])
  return <div className="map" ref={box} role="region" aria-label="Live map of your delivery" />
}
