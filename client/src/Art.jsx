import { useId } from 'react'

// Small drawings used across the app. All of them are our own.
const DOTS = []
for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const d = Math.abs(x) + Math.abs(y); if (d <= 3 || ((!x || !y) && d <= 5)) DOTS.push([x, y, d]) }

/** The dotted star of the finder. The dots swell outwards from the middle. */
export const Star = ({ size = 28, className = '' }) => <svg className={`dot-star ${className}`} width={size} height={size} viewBox="-30 -30 60 60" aria-hidden="true">
  {DOTS.map(([x, y, d]) => <circle key={x + ',' + y} cx={x * 5.3} cy={y * 5.3} r={2.5 - d * .22} style={{ '--d': d, '--x': x, '--y': y }} />)}</svg>

function Svg({ size, box = 48, children, className }) { return <svg width={size} height={size} viewBox={`0 0 ${box} ${box}`} className={className} aria-hidden="true" fill="none">{children}</svg> }
const Fade = ({ id, a, b, c }) => <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop stopColor={a} /><stop offset=".5" stopColor={b} /><stop offset="1" stopColor={c} /></linearGradient>

export function House({ size = 24, lit = true }) {
  const g = useId()
  if (!lit) return <Svg size={size}><path d="M23 6.5a2 2 0 0 1 2.4 0l14.4 12c.9.8 1.4 1.7 1.4 3V38a3 3 0 0 1-3 3h-6.4V31a8 8 0 0 0-15.6 0v10H10a3 3 0 0 1-3-3V21.5c0-1.3.5-2.2 1.4-3z" stroke="currentColor" strokeWidth="3.6" strokeLinejoin="round" /></Svg>
  return <Svg size={size}><defs><Fade id={g} a="#A9FBC4" b="#34C86C" c="#0E8A3F" /></defs>
    <path d="M22.2 5.2a3 3 0 0 1 3.8 0l16 13.6c1.3 1.1 2 2.2 2 4V39a4 4 0 0 1-4 4h-7a2 2 0 0 1-2-2v-9a7 7 0 0 0-14 0v9a2 2 0 0 1-2 2H8a4 4 0 0 1-4-4V22.8c0-1.8.7-2.9 2-4z" fill={`url(#${g})`} />
    <path d="M8 21.5 23 9c.6-.5 1.4-.5 2 0l15 12.5" stroke="#E6FFEE" strokeWidth="2.2" strokeLinecap="round" /></Svg>
}
export function Bag({ size = 24, lit }) {
  const g = useId()
  if (lit) return <Svg size={size}><defs><Fade id={g} a="#A9FBC4" b="#34C86C" c="#0E8A3F" /></defs><path d="m33 11 10 32H30z" fill="#0B6B31" /><path d="M12 4h21l2 39H5z" fill={`url(#${g})`} strokeLinejoin="round" stroke={`url(#${g})`} strokeWidth="2" /><path d="M12 13h21M14 24h12M13 32h9" stroke="#E6FFEE" strokeWidth="3" strokeLinecap="round" /></Svg>
  return <Svg size={size}><g stroke="currentColor" strokeWidth="3.6" strokeLinejoin="round" strokeLinecap="round"><path d="M13 5h20l1 7H11zM11 12 6 43h27l1-31" /><path d="m34 12 8 31h-9M14 24h12M13 32h8" /></g></Svg>
}
export function Cloche({ size = 24 }) {
  const g = useId()
  return <Svg size={size}><defs><Fade id={g} a="#E6C4FF" b="#A258F5" c="#6420C4" /></defs>
    <circle cx="24" cy="9" r="4" stroke={`url(#${g})`} strokeWidth="3" /><path d="M6 34a18 19 0 0 1 36 0z" fill={`url(#${g})`} /><rect x="2" y="35.5" width="44" height="6.5" rx="3.2" fill={`url(#${g})`} /><path d="M12.5 29c1-5 4-8.5 8-10" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></Svg>
}
export function Tag({ size = 60 }) {
  const g = useId()
  return <Svg size={size} box={64}><defs><Fade id={g} a="#6FA6FF" b="#2B66E0" c="#123A9C" /></defs>
    <path d="m28 12 2-5 2 5 5 2-5 2-2 5-2-5-5-2zM54 38l1.2-3 1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2z" fill="#4F86F7" transform="translate(-16 2)" />
    <g transform="rotate(16 34 34)"><path d="M24 20 34 9.5a4 4 0 0 1 5.6 0L50 20v32a5 5 0 0 1-5 5H29a5 5 0 0 1-5-5z" fill="#0D2C78" transform="translate(-2.5 1.5)" /><path d="M24 20 34 9.5a4 4 0 0 1 5.6 0L50 20v32a5 5 0 0 1-5 5H29a5 5 0 0 1-5-5z" fill={`url(#${g})`} /><circle cx="37" cy="18.5" r="3" fill="#16213F" />
      <g stroke="#fff" strokeWidth="3.4" strokeLinecap="round"><path d="m31.5 46 11-14" /><circle cx="32" cy="34.5" r="2.8" /><circle cx="42" cy="43.5" r="2.8" /></g></g></Svg>
}
export function Cards({ size = 60 }) {
  return <Svg size={size} box={64}><rect x="17" y="12" width="36" height="34" rx="4" fill="#8E1F38" transform="rotate(14 35 29)" /><rect x="14" y="14" width="37" height="33" rx="4" fill="#E9B44C" transform="rotate(7 32 30)" />
    <rect x="9" y="17" width="40" height="33" rx="4" fill="#FFF7EA" /><rect x="12" y="20" width="34" height="27" rx="2.5" fill="#FBE3B7" /><path d="M39 17h8v14l-4-3.5-4 3.5z" fill="#E23A52" />
    <path d="M18 33a10 8 0 0 1 20 0z" fill="#E08A2C" /><path d="M16.5 34.5h23" stroke="#4FA64A" strokeWidth="3" strokeLinecap="round" /><rect x="17" y="36.5" width="22" height="3" rx="1.5" fill="#7A3A1C" /><path d="M18 41h20a4 4 0 0 1-4 3.5H22a4 4 0 0 1-4-3.5z" fill="#E08A2C" /><g fill="#FFF1D2"><circle cx="24" cy="29.5" r=".9" /><circle cx="28" cy="28" r=".9" /><circle cx="32" cy="29.8" r=".9" /></g></Svg>
}
export function Table({ size = 60 }) {
  const g = useId()
  return <Svg size={size} box={64}><defs><Fade id={g} a="#FF9E8C" b="#E8433F" c="#9C1B2E" /></defs><ellipse cx="32" cy="30" rx="26" ry="9" fill="#6E1424" transform="translate(0 4)" /><ellipse cx="32" cy="30" rx="26" ry="9" fill={`url(#${g})`} /><path d="M29.5 39h5v13h-5z" fill="#B5283A" /><path d="M20 55c0-3 5-5 12-5s12 2 12 5z" fill="#8E1F38" />
    <ellipse cx="32" cy="28.5" rx="11" ry="3.6" fill="#FFF7EA" /><path d="M23 27a9 9 0 0 1 18 0z" fill="#F6C667" /><circle cx="32" cy="16.5" r="1.8" fill="#F6C667" /><path d="M26.5 24c.7-2 2-3.3 3.8-4" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" /></Svg>
}
export function Scooter({ size = 60 }) {
  const g = useId()
  return <Svg size={size} box={64}><defs><Fade id={g} a="#FF9E8C" b="#E8433F" c="#9C1B2E" /></defs><rect x="6" y="14" width="22" height="20" rx="4" fill={`url(#${g})`} /><path d="M12 14v8l3-2 3 2v-8z" fill="#FFF7EA" /><path d="M8 38h22c4 0 5-3 8-3h3L37 14h8" stroke="#F3F4F7" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /><path d="M8 38c0-4 4-5 8-5h14c3 0 3 8 10 8l4-6c7 0 11 4 12 10H10c-2 0-2-4-2-7z" fill={`url(#${g})`} /><g fill="#2E2F39" stroke="#C2C5CF" strokeWidth="3"><circle cx="18" cy="47" r="6.5" /><circle cx="48" cy="47" r="6.5" /></g></Svg>
}
export function Stack({ size = 110 }) {
  return <Svg size={size} box={110}><g stroke="#F3F4F7" strokeWidth="2" strokeLinejoin="round"><path d="M40 26h34l10 8v36H40z" fill="#16161A" /><path d="M36 30h30v42H36z" fill="#E23A52" /><path d="M36 30l8-9h30l-8 9z" fill="#E23A52" /><circle cx="51" cy="50" r="9" fill="#F3F4F7" /><path d="M22 72h56v10H22z" fill="#16161A" /><path d="M16 82h66v10H16z" fill="#E23A52" /><path d="M26 92h64v10H26z" fill="#16161A" /></g><path d="M51 45v6M51 54v.5" stroke="#E23A52" strokeWidth="2.6" strokeLinecap="round" /><g stroke="#A0A4B1" strokeWidth="1.6"><circle cx="30" cy="20" r="2.5" /><circle cx="88" cy="22" r="2" /><path d="M94 46h5M96.5 43.5v5" /></g></Svg>
}
