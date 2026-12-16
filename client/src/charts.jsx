import { useEffect, useRef, useState } from 'react'

const day = (d) => new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
const short = (n) => n >= 1e5 ? `₹${+(n / 1e5).toFixed(1)}L` : n >= 1e3 ? `₹${+(n / 1e3).toFixed(1)}k` : `₹${n}`
const rs = (n) => '₹' + n.toLocaleString('en-IN')
/** A round number at or above the biggest value, split into four steps. */
const ceiling = (max) => { const step = Math.max(1, max / 4), p = 10 ** Math.floor(Math.log10(step)); return [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= step) * 4 }

function useWidth() {
  const ref = useRef(null), [w, set] = useState(0)
  useEffect(() => { const o = new ResizeObserver(([e]) => set(e.contentRect.width)); o.observe(ref.current); return () => o.disconnect() }, [])
  return [ref, w]
}

/** Sales by day, with the period before it in grey for comparison. */
export function SalesChart({ series, previous }) {
  const [ref, w] = useWidth(), [at, setAt] = useState(null)
  const H = 260, L = 48, R = 12, T = 12, B = 28, n = series.length
  const top = ceiling(Math.max(...series.map(d => d.sales), ...previous.map(d => d.sales)))
  const x = (i) => L + i * (w - L - R) / (n - 1), y = (v) => T + (1 - v / top) * (H - T - B)
  const path = (list) => list.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d.sales).toFixed(1)}`).join('')
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((w - L) / 90))))
  const move = (e) => { const b = ref.current.getBoundingClientRect(); setAt(Math.min(n - 1, Math.max(0, Math.round((e.clientX - b.left - L) / (w - L - R) * (n - 1))))) }
  const keys = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); setAt(i => Math.min(n - 1, Math.max(0, (i ?? n - 1) + d))) } }
  const d = at !== null && series[at]
  return (
    <div>
      <ul className="legend"><li><i />This period</li><li><i className="then" />Period before</li></ul>
      <div className="plot" ref={ref} style={{ height: H }} tabIndex={0} role="group" aria-label="Sales by day. Use the arrow keys to read each day." onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onKeyDown={keys} onBlur={() => setAt(null)}>
        {w > 0 && <svg width={w} height={H} aria-hidden="true">
          {[0, 1, 2, 3, 4].map(k => <g key={k}><line x1={L} x2={w - R} y1={y(top * k / 4)} y2={y(top * k / 4)} className={k ? 'grid' : 'base'} /><text x={L - 8} y={y(top * k / 4) + 4} textAnchor="end">{short(top * k / 4)}</text></g>)}
          {series.map((s, i) => (n - 1 - i) % every === 0 && <text key={s.date} x={x(i)} y={H - 6} textAnchor={i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'}>{day(s.date)}</text>)}
          <g key={n} className="wipe">
            <path d={path(previous)} className="line then" />
            <path d={`${path(series)}L${x(n - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} className="area" /><path d={path(series)} className="line" />
          </g>
          {d && <g><line x1={x(at)} x2={x(at)} y1={T} y2={H - B} className="cross" /><circle cx={x(at)} cy={y(previous[at].sales)} r="4" className="dot then" /><circle cx={x(at)} cy={y(d.sales)} r="5" className="dot" /></g>}
        </svg>}
        {d && <div className="tip" role="status" style={{ left: Math.min(w - 92, Math.max(92, x(at))) }}><b>{rs(d.sales)}</b><span>{day(d.date)}, {d.orders} {d.orders === 1 ? 'order' : 'orders'}</span><span className="soft">{rs(previous[at].sales)} on {day(previous[at].date)}</span></div>}
      </div>
      <details className="as-table"><summary>See the numbers</summary><div><table><thead><tr><th>Day</th><th>Orders</th><th>Sales</th><th>Period before</th></tr></thead><tbody>{series.map((s, i) => <tr key={s.date}><td>{day(s.date)}</td><td>{s.orders}</td><td>{rs(s.sales)}</td><td>{rs(previous[i].sales)}</td></tr>)}</tbody></table></div></details>
    </div>
  )
}

const hour = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`
export function BusyHours({ hours }) {
  const [at, setAt] = useState(null)
  const from = Math.min(8, hours.findIndex(Boolean) < 0 ? 8 : hours.findIndex(Boolean)), list = hours.map((n, h) => ({ n, h })).slice(from), max = Math.max(...hours, 1)
  const peak = hours.indexOf(Math.max(...hours)), shown = at ?? peak
  return (
    <>
      <p className="lead-line">{hours.some(Boolean) ? <><b>{hour(shown)} to {hour((shown + 1) % 24)}</b> {at === null ? 'is your busiest hour' : `had ${hours[at]} ${hours[at] === 1 ? 'order' : 'orders'}`}</> : 'No orders in this period yet'}</p>
      <div className="hours" onPointerLeave={() => setAt(null)}>{list.map(({ n, h }, i) => <button key={h} type="button" aria-label={`${hour(h)}: ${n} orders`} onPointerEnter={() => setAt(h)} onFocus={() => setAt(h)} onBlur={() => setAt(null)} className={n && h === shown ? 'peak' : ''}><i style={{ height: `${n / max * 100}%`, '--i': i }} />{(h - from) % 4 === 0 && <small>{hour(h)}</small>}</button>)}</div>
    </>
  )
}

/** Ranked horizontal bars. Each row carries its own number, so no legend or tooltip is needed. */
export const Ranked = ({ rows, of }) => {
  const max = of || Math.max(...rows.map(r => r.value), 1)
  return <ol className="ranked">{rows.map((r, i) => <li key={r.name}>{r.image !== undefined && <span className="thumb">{r.image}</span>}<div><p><span>{r.name}</span><b>{r.label}</b></p><div className="meter"><i style={{ width: `${r.value / max * 100}%`, '--i': i }} /></div></div></li>)}</ol>
}
