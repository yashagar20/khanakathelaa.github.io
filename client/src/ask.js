// Finds dishes from a plain sentence. It only reads the live menus, so it can never invent a dish or a price.
const MOODS = [
  [/\b(sweet|dessert|meetha|ice ?cream)\b/i, 'something sweet', (d, s) => s.cuisines.some(c => /dessert|ice cream/i.test(c)) || /shake|sundae|kulfi|scoop/i.test(d.name)],
  [/\b(spicy|teekha|chatpata|masaledar)\b/i, 'something spicy', (d) => /65|tikka|tandoor|masala|manchurian|kadai|podi|mysore|nihari/i.test(d.name)],
  [/\b(healthy|light|diet|salad)\b/i, 'something light', (d, s) => s.cuisines.some(c => /healthy|fruit/i.test(c)) || /idli|salad/i.test(d.name)],
  [/\b(drinks?|thirsty|beverage)\b/i, 'something to drink', (d) => /coffee|shake|cola|pepsi|lagoon|lassi|chai|tea|juice/i.test(d.name)],
  [/\b(breakfast|nashta)\b/i, 'breakfast', (d, s) => s.cuisines.some(c => /breakfast|south indian/i.test(c))],
  [/\b(lunch|dinner|meal)\b/i, 'a proper meal', (d, s) => !s.cuisines.some(c => /fruit|dessert|ice cream|drink|beverage|shake/i.test(c)) && !/coffee|shake|cola|pepsi|sprite|lagoon|lassi|chai|juice|extra|raita/i.test(d.name)],
  [/\b(sea ?food|machhli)\b/i, 'seafood', (d, s) => s.cuisines.some(c => /seafood/i.test(c)) || /fish|prawn|salmon/i.test(d.name)],
]
const FILLER = new Set('a an the i me my we us to for and or of in on at is am are it some something anything want need wants feel feeling like eat eating food dish dishes order get give show find good best nice tasty hungry please with near nearby under below less than upto up within rs rupees inr veg vegetarian pure non nonveg only fast quick quickly hurry soon cheap craving have can you what should today tonight now lunch dinner meal hot very really mujhe chahiye khana hai kuch'.split(' '))

export function suggest(text, stalls, { veg = false, hidden = [], skip = [] } = {}) {
  const cap = +(text.match(/(?:under|below|less than|up ?to|within|₹|rs\.?)\s*₹?\s*(\d{2,5})/i)?.[1] ?? 0) || (/\bcheap\b/i.test(text) ? 150 : 0)
  const meat = /\bnon[- ]?veg/i.test(text), green = veg || (!meat && /\b(pure )?veg(etarian)?\b/i.test(text)), fast = /\b(fast|quick|quickly|hurry|soon)\b/i.test(text)
  const mood = MOODS.filter(m => m[0].test(text))
  const words = text.toLowerCase().replace(/[^\p{L}\d\s]/gu, ' ').split(/\s+/).filter(w => w.length > 1 && !FILLER.has(w) && !/^\d+$/.test(w) && !mood.some(m => m[0].test(w)))
  const pool = stalls.filter(s => s.is_open && s.trip.reachable && !hidden.includes(s.id)).flatMap(stall => stall.dishes.map(dish => ({ dish, stall })))
    .filter(({ dish: d, stall: s }) => !skip.includes(d.id) && (!green || d.veg) && (!meat || !d.veg) && (!cap || d.price <= cap) && (!fast || s.trip.mins <= 30))
  const hits = ({ dish, stall }) => { const hay = `${dish.name} ${stall.name} ${stall.cuisines.join(' ')}`.toLowerCase(); return words.filter(w => hay.includes(w) || (w.length > 3 && hay.includes(w.replace(/s$/, '')))).length }
  const worth = (p) => hits(p) * 10 + (words.some(w => p.dish.name.toLowerCase().includes(w)) ? 6 : 0) + (p.dish.bestseller ? 2 : 0) + (p.dish.image ? 1 : 0) + (p.stall.rating ?? 4) - p.stall.trip.mins / 30
  const best = (list) => list.sort((a, b) => worth(b) - worth(a)).slice(0, 8)
  const limits = [green && 'veg', meat && 'non-veg'].filter(Boolean).join(' '), tail = `${cap ? ` under ₹${cap}` : ''}${fast ? ' that reaches you in 30 minutes' : ''}`
  let found = pool.filter(p => mood.every(m => m[2](p.dish, p.stall)))
  if (words.length) { const most = Math.max(0, ...found.map(hits)); found = most ? found.filter(p => hits(p) === most) : [] }
  const asked = [[limits, ...words].filter(Boolean).join(' '), ...mood.map(m => m[1])].filter(Boolean).join(', ')
  if (found.length) {
    const picks = best(found), p = picks[0]
    return { exact: true, picks, say: `${asked || cap || fast ? `For ${asked || 'something'}${tail}, I` : 'I'} would start with ${p.dish.name} from ${p.stall.name}. It is ₹${p.dish.price}${p.stall.rating ? `, the thela is rated ${p.stall.rating.toFixed(1)}` : ''} and it takes about ${p.stall.trip.mins} minutes.${picks.length > 1 ? ' Here are a few more that fit.' : ''}` }
  }
  // Nothing at that price: say so, and show the same kind of dish from the cheapest up.
  if (cap && asked) {
    const dearer = suggest(text.replace(/(?:under|below|less than|up ?to|within|₹|rs\.?)\s*₹?\s*\d{2,5}|\bcheap\b/gi, ' '), stalls, { veg, hidden, skip })
    if (dearer.exact) return { exact: false, picks: dearer.picks.sort((a, b) => a.dish.price - b.dish.price), say: `Nothing open near you fits ${asked}${tail}. These are the closest, cheapest first.` }
  }
  const picks = best(pool)
  return { exact: false, picks, say: picks.length ? `Nobody open near you has ${asked || 'that'}${tail} right now. These are the most loved dishes nearby.` : `I could not find anything${tail} from thelas open near you. Try a higher price, or turn off veg mode.` }
}
