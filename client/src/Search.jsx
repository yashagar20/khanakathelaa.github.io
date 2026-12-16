import { useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronDown, ChevronRight, LocateFixed, MapPin, Mic, Plus, Search as Glass } from 'lucide-react'
import { api, useLoad, useStore } from './store.jsx'
import { AddressForm, Dialog, Food, useTick } from './ui.jsx'

const HINTS = ['biryani', 'dosa', 'comfort food', 'kulfi', 'pav bhaji', 'late night snacks']

/** Area picker and search in one bar, with dishes and thelas suggested as you type. */
export default function SearchBar() {
  const { config, area, locating, places, veg, say } = useStore()
  const nav = useNavigate(), id = useId(), [params] = useSearchParams()
  const current = params.get('q') ?? ''
  const [text, setText] = useState(current), [seen, setSeen] = useState(current), [open, setOpen] = useState(false), [at, setAt] = useState(-1)
  if (seen !== current) { setSeen(current); setText(current) }
  const q = text.trim().toLowerCase()
  const found = !q ? [] : [
    ...(places.data ?? []).filter(s => s.name.toLowerCase().includes(q)).map(s => ({ key: 's' + s.id, image: s.image, name: s.name, sub: `Thela in ${s.area}`, to: `/thela/${s.slug}` })),
    ...(places.data ?? []).flatMap(s => s.dishes.filter(d => (!veg || d.veg) && d.name.toLowerCase().includes(q)).map(d => ({ key: 'd' + d.id, image: d.image || s.image, name: d.name, sub: `Dish at ${s.name}`, to: `/thela/${s.slug}?dish=${encodeURIComponent(d.name)}` }))),
  ].slice(0, 7)
  const go = (to) => { if (to.startsWith('/thela/')) setText(''); setOpen(false); setAt(-1); document.activeElement?.blur(); nav(to) }
  const [placing, setPlacing] = useState(false), hint = useTick(3500, !text)
  const [hearing, setHearing] = useState(false), Speech = window.SpeechRecognition ?? window.webkitSpeechRecognition
  const listen = () => {
    const ear = new Speech()
    ear.lang = 'en-IN'
    ear.onresult = e => { const t = e.results[0][0].transcript.replace(/[.?!]$/, ''); setText(t); setOpen(false); nav(`/delivery?q=${encodeURIComponent(t)}`) }
    ear.onerror = e => e.error !== 'aborted' && say(e.error === 'not-allowed' ? 'The microphone is blocked. Allow it in your browser settings.' : 'We did not catch that. Try again, or type it.')
    ear.onend = () => setHearing(false)
    try { ear.start(); setHearing(true) } catch { setHearing(false) }
  }
  return (
    <><form role="search" className="bar" onSubmit={e => { e.preventDefault(); at >= 0 && found[at] ? go(found[at].to) : go(q ? `/delivery?q=${encodeURIComponent(text.trim())}` : '/delivery') }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <button type="button" className="place" onClick={() => setPlacing(true)} aria-label={`Delivering to ${area}. Change location`}>{locating ? <LocateFixed size={20} className="spin" /> : <MapPin size={21} fill="currentColor" stroke="var(--card)" strokeWidth={1.8} />}<span><b>{locating ? 'Finding you…' : area}<ChevronDown size={18} /></b><small>{config.city}, India</small></span></button>
      <div className="find"><Glass size={19} aria-hidden="true" />
        <input type="search" placeholder={hearing ? 'Listening…' : ''} aria-label="Search for a thela, cuisine or a dish" autoComplete="off" role="combobox"
          aria-expanded={open && found.length > 0} aria-controls={id} aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
          value={text} onFocus={() => setOpen(true)} onChange={e => { setText(e.target.value); setOpen(true); setAt(-1) }}
          onKeyDown={e => {
            if (e.key === 'Escape') setOpen(false)
            if (!found.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return
            e.preventDefault(); setOpen(true); setAt(i => (i + (e.key === 'ArrowDown' ? 1 : i < 0 ? 0 : -1) + found.length) % found.length)
          }} />
        {!text && !hearing && <span className="hint" aria-hidden="true">Search “<span className="roll" key={hint}><i>{HINTS[hint % HINTS.length]}</i></span>”</span>}
        {open && q && <div className="suggest">
          <ul role="listbox" id={id} aria-label="Suggestions">{found.map((f, i) => (
            <li key={f.key} id={`${id}-${i}`} role="option" aria-selected={i === at} onMouseDown={e => e.preventDefault()} onClick={() => go(f.to)}><Food image={f.image} eager /><span><b>{f.name}</b><small>{f.sub}</small></span></li>))}</ul>
          {!found.length && <p>Nothing matches “{text.trim()}” yet.</p>}
        </div>}
      </div>
      {Speech && <button type="button" className={`mic ${hearing ? 'hearing' : ''}`} aria-label="Search by voice" title="Search by voice" disabled={hearing} onClick={listen}><Mic size={20} /></button>}
    </form>
    {placing && <PlacePicker onClose={() => setPlacing(false)} />}</>
  )
}

/** Where to deliver: current location, a saved address, or any area we serve. */
function PlacePicker({ onClose }) {
  const { config, user, pickArea, locate, setAuth, say } = useStore(), saved = useLoad(user ? '/addresses' : null), [q, setQ] = useState(''), [adding, setAdding] = useState(false)
  const pick = (a) => { pickArea(a); onClose() }, has = (t) => t.toLowerCase().includes(q.trim().toLowerCase())
  const homes = (saved.data ?? []).filter(a => has(`${a.label} ${a.line} ${a.area}`)), areas = config.areas.filter(has)
  if (adding) return createPortal(<Dialog key="add" title="Select delivery location" onClose={() => setAdding(false)}><AddressForm onSubmit={v => api('POST', '/addresses', v)} onSaved={l => { say('Address saved'); pick(l[0].area) }} /></Dialog>, document.body)
  return createPortal(<Dialog key="pick" className="tall" title="Select a location" onClose={onClose}>
    <label className="sheet-find"><Glass size={20} aria-hidden="true" /><input type="search" placeholder="Search for an area or address" aria-label="Search for an area or address" value={q} onChange={e => setQ(e.target.value)} /></label>
    <div className="group"><button className="row go" onClick={() => { locate(true); onClose() }}><LocateFixed size={20} /><span><b>Use current location</b><small>Your exact position stays on this device</small></span><ChevronRight size={18} /></button>
      <button className="row go" onClick={() => user ? setAdding(true) : (onClose(), setAuth('login'))}><Plus size={20} /><span><b>Add address</b></span><ChevronRight size={18} /></button></div>
    {homes.length > 0 && <><h3 className="caps">Saved addresses</h3>{homes.map(a => <button key={a.id} className="row group" onClick={() => pick(a.area)}><MapPin size={20} /><span><b>{a.label}</b><small>{a.line}, {a.area}</small><small>Phone number: {a.phone}</small></span></button>)}</>}
    <h3 className="caps">Areas we deliver to</h3><div className="group">{areas.map(a => <button key={a} className="row" onClick={() => pick(a)}><MapPin size={20} /><span><b>{a}</b><small>{config.city}</small></span><ChevronRight size={18} /></button>)}{!areas.length && <p className="note">We do not deliver to “{q}” yet.</p>}</div>
  </Dialog>, document.body)
}
