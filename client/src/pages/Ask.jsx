import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ChevronDown, ChevronRight, Home, Menu, Plus, ShoppingCart, SquarePen, ThumbsDown, ThumbsUp, Timer } from 'lucide-react'
import { useStore } from '../store.jsx'
import { suggest } from '../ask.js'
import { still, unpack, useBack } from '../motion.js'
import { Cut, Food, Greeting, Problem, Rating, rs, Stepper, useTick, useTitle, VegMark } from '../ui.jsx'
import { Stack, Star } from '../Art.jsx'

const STARTERS = ['Best dosa near me', 'Something sweet', 'Veg dinner under ₹200', 'Spicy and quick']
const TASTE = [
  ['Veg or non-veg?', [['Veg', 'veg'], ['Non-veg', 'non-veg'], ['Anything', '']]],
  ['What are you in the mood for?', [['Something spicy', 'something spicy'], ['Something light', 'something light'], ['Something sweet', 'something sweet'], ['Seafood', 'seafood'], ['Surprise me', '']]],
  ['How much for one dish?', [['Under ₹100', 'under ₹100'], ['Under ₹200', 'under ₹200'], ['Under ₹300', 'under ₹300'], ['Any price', '']]],
]
// What floats around the button: [dish cut-out or emoji, x%, y%, size]
const FLOATS = [['photo-dosa', 19, 23, 48], ['🌶️', 43, 13, 46], ['cu1', 79, 16, 38], ['😮', 90, 45, 52], ['i5', 80, 88, 43], ['photo-pb', 36, 91, 56], ['😋', 14, 58, 36]]
const KEY = 'kkt-chats', load = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? [] } catch { return [] } }
const save = (chats) => { try { localStorage.setItem(KEY, JSON.stringify(chats)) } catch { /* storage full or blocked */ } }
let open = { id: 0, talk: [] } // the chat on screen survives leaving the page and coming back

/** Type what you feel like and get real dishes back. The matching lives in ask.js and only reads the menus. */
export default function Ask() {
  useTitle('What do you feel like eating?')
  const back = useBack('/delivery')
  const { user, places, veg, hidden, count } = useStore(), nav = useNavigate(), loc = useLocation(), name = user ? user.name.split(' ')[0] : 'there'
  const [chat, setChat] = useState(open), [text, setText] = useState(''), [quiz, setQuiz] = useState(null), [wait, setWait] = useState(null), [view, setView] = useState('feed'), [more, setMore] = useState(false)
  const [greeting, setGreeting] = useState(() => !!loc.state?.flood && !open.talk.length && !still()), end = useRef(null), timers = useRef([]), talk = chat.talk
  useEffect(() => { open = chat; if (chat.talk.length) save([chat, ...load().filter(c => c.id !== chat.id)].slice(0, 12)) }, [chat])
  const page = useRef(null), spots = useRef(null)
  useEffect(() => {
    if (!greeting) return
    const t = setTimeout(() => { spots.current = [...page.current.querySelectorAll('.greet > *')].map(e => e.getBoundingClientRect()); setGreeting(false) }, 950)
    return () => clearTimeout(t)
  }, [])
  useLayoutEffect(() => { if (!greeting && spots.current) { unpack(page.current, ...spots.current); spots.current = null } }, [greeting])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => { if (talk.length || quiz) end.current?.scrollIntoView({ behavior: still() ? 'instant' : 'smooth', block: 'end' }) }, [talk.length, quiz])
  const stop = () => { timers.current.forEach(clearTimeout); setWait(null) }
  const fresh = () => { stop(); setChat({ id: 0, talk: [] }); setQuiz(null); setView('feed') }
  const ask = (words, shown = words, skip = []) => {
    if (!words.trim() || wait || !places.data) return
    setText(''); setQuiz(null); setMore(false); setGreeting(false)
    const answer = suggest(words, places.data, { veg, hidden, skip }), id = Date.now()
    // Only ids are kept, so an old chat always shows today's prices.
    const turn = { id, you: shown, words, skip, say: answer.say, exact: answer.exact, ids: answer.picks.map(p => p.dish.id) }
    const done = () => { setWait(null); setChat(c => ({ id: c.id || id, talk: [...c.talk, turn] })) }
    if (still()) return done()
    setWait({ you: shown, line: 'Thinking' })
    timers.current = [setTimeout(() => setWait(w => ({ ...w, line: `Looking through ${places.data.filter(s => s.is_open).length} open menus…` })), 900), setTimeout(done, 2400)]
  }
  const questions = veg ? TASTE.slice(1) : TASTE, start = () => { setGreeting(false); setMore(false); setQuiz({ step: 0, said: [], words: [] }) }
  const answerQuiz = (label, words) => {
    const next = { step: quiz.step + 1, said: [...quiz.said, label], words: [...quiz.words, words] }
    if (next.step < questions.length) return setQuiz(next)
    ask(next.words.filter(Boolean).join(' ') || 'anything', next.said.join(', '))
  }
  const rate = (id, liked) => setChat(c => ({ ...c, talk: c.talk.map(t => t.id === id ? { ...t, liked } : t) }))
  const empty = !talk.length && !wait && !quiz, title = useTick(3200, empty && !greeting)
  if (places.error && !places.data) return <Problem error={places.error} retry={places.reload} />
  const dishes = new Map((places.data ?? []).flatMap(stall => stall.dishes.map(dish => [dish.id, { dish, stall }])))

  if (view === 'chats') return <div className="ask" data-theme="dark"><header><button aria-label="Back" onClick={() => setView('feed')}><ArrowLeft size={21} /></button><h1>Previous chats</h1><span /></header>
    <div className="ask-body chats">{load().map(c => <button key={c.id} className="chat-row" onClick={() => { stop(); setQuiz(null); setChat(c); setView('feed') }}><b>{c.talk[0].you}</b><small>{new Date(c.id).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, {c.talk.length} {c.talk.length === 1 ? 'question' : 'questions'}</small></button>)}
      {!load().length && <p className="none">Your chats will be listed here.</p>}</div>
    <button className="new-chat" onClick={fresh}><SquarePen size={16} />New chat</button></div>
  if (view === 'cart') return <div className="ask" data-theme="dark"><header><button aria-label="Close" onClick={() => setView('feed')}><ChevronDown size={22} /></button><span /></header>
    <div className="ask-empty"><Stack /><p>You have not added any dishes yet</p><button onClick={() => setView('feed')}>Continue to chat<ChevronRight size={16} /></button></div></div>

  return <div ref={page} className={`ask ${wait ? 'busy' : ''} ${greeting ? 'hello' : ''}`} data-theme="dark">
    <header><button aria-label="Back to home" onClick={back}><Home size={20} /></button>
      {empty ? <h1 className="roll" key={greeting ? 'g' : title % 2}><i>{greeting ? '' : title % 2 ? 'Your feed' : `Hi ${name}!`}</i></h1> : <button className="feed" onClick={fresh}>Your feed<ChevronDown size={15} /></button>}
      <button aria-label="Previous chats" onClick={() => setView('chats')}><Menu size={21} /></button></header>
    <div className="ask-body">
      {greeting && <Greeting name={name} />}
      {empty && !greeting && <div className="ask-hello"><h2>Too many options?<br />Let us help you decide</h2>
        <div className="orb"><div className="grid" aria-hidden="true" /><div className="rings" aria-hidden="true"><i /><i /><i /></div><div className="glow" aria-hidden="true"><i /></div>
          <div className="floats" aria-hidden="true">{FLOATS.map(([b, x, y, s], i) => <span key={b} className={b.length > 3 || b === 'i5' || b === 'cu1' ? 'bubble' : ''} style={{ '--x': `${x}%`, '--y': `${y}%`, '--s': `${s}px`, '--i': i, '--fx': `${(50 - x) * 3}px`, '--fy': `${(50 - y) * 3}px` }}><i>{b.length > 3 || b === 'i5' || b === 'cu1' ? <Cut image={b} eager /> : b}</i></span>)}</div>
          <button onClick={start}><span>MATCH MY<br />TASTE &gt;</span></button></div></div>}
      {talk.map((t, n) => { const picks = t.ids.map(i => dishes.get(i)).filter(Boolean), first = picks[0], last = n === talk.length - 1 && !wait && !quiz
        return <section key={t.id}><p className="you">{t.you}</p><Star size={17} /><p className="says">{t.say}</p>
          <div className="picks-row">{picks.map(p => <Pick key={p.dish.id} {...p} />)}</div>
          {last && first && <div className="again"><Link to={`/thela/${first.stall.slug}`}>See {first.stall.name} full menu</Link>
            {[t.exact && !/under/i.test(t.words) && first.dish.price > 30 && [`Cheaper than ₹${first.dish.price}`, `${t.words} under ₹${first.dish.price - 1}`], ['Something sweet to finish', 'something sweet'], ['Something to drink', 'something to drink']].filter(Boolean).map(([l, w]) => <button key={l} onClick={() => ask(w, l)}>{l}</button>)}</div>}
          {first && <div className="thumbs"><button aria-label="Good picks" aria-pressed={!!t.liked} onClick={() => rate(t.id, !t.liked)}><ThumbsUp size={16} fill={t.liked ? 'currentColor' : 'none'} /></button>{last && <button aria-label="Not these, show others" onClick={() => ask(t.words, 'Show me others', [...(t.skip ?? []), ...t.ids])}><ThumbsDown size={16} /></button>}</div>}</section> })}
      {wait && <section className="waiting"><p className="you">{wait.you}</p><div className="aura" aria-hidden="true"><i /><i /><b /><b /></div><p className="thinking" role="status"><Star size={34} /><span className="roll"><i key={wait.line}>{wait.line}</i></span></p></section>}
      {quiz && <section key={quiz.step} className="quiz"><small>{quiz.step + 1} of {questions.length}</small><h2>{questions[quiz.step][0]}</h2><div>{questions[quiz.step][1].map(([l, w]) => <button key={l} className="chip" onClick={() => answerQuiz(l, w)}>{l}</button>)}</div></section>}
      <div ref={end} className="ask-end" />
    </div>
    <div className="ask-foot">
      <form onSubmit={e => { e.preventDefault(); wait ? stop() : ask(text) }} onKeyDown={e => e.key === 'Escape' && setMore(false)}>
        {more && <div className="ask-more">{STARTERS.map(s => <button key={s} type="button" onClick={() => ask(s)}>{s}</button>)}<button type="button" onClick={start}>Match my taste</button></div>}
        <input aria-label="What do you feel like eating?" placeholder="What do you feel like eating?" maxLength={120} value={text} onChange={e => setText(e.target.value)} onFocus={() => setMore(false)} />
        <div><button type="button" aria-label="Ideas to ask" aria-expanded={more} onClick={() => setMore(!more)}><Plus size={21} /></button>
          <button type="button" aria-label={count ? `Cart, ${count} in it` : 'Cart'} onClick={() => count ? nav('/cart') : setView('cart')}><ShoppingCart size={19} />{count > 0 && <b key={count}>{count}</b>}</button>
          {wait ? <button key="stop" className="send ready" aria-label="Stop"><i /></button> : <button key="send" className={`send ${text.trim() ? 'ready' : ''}`} aria-label="Ask" disabled={!text.trim() || !places.data}><ArrowRight size={21} /></button>}</div></form>
      <small>Picked from today’s menus. Please check important details.</small></div>
  </div>
}

function Pick({ dish, stall }) {
  return <article className="pick-card dish"><Link to={`/thela/${stall.slug}?dish=${encodeURIComponent(dish.name)}`}><Food image={dish.image || stall.image} /><div><VegMark veg={dish.veg} /><h3><span>{dish.name}</span><b>{rs(dish.price)}</b></h3><small>{stall.name}</small></div></Link>
    <p><Rating value={stall.rating} /><u /><Timer size={17} aria-hidden="true" />{stall.trip.mins} mins<Stepper stall={stall} item={dish} /></p></article>
}
