import { useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, Eye, EyeOff, Lock, Mail, Phone, ShoppingBag, Store, User } from 'lucide-react'
import { api, useStore } from '../store.jsx'
import { Field, Form, useTitle } from '../ui.jsx'
import { GoogleLogin, JoinGoogle } from '../Google.jsx'
import { Plates } from '../Plates.jsx'

const Input = ({ icon: Icon, children, ...input }) => <div className="with-icon"><Icon size={19} aria-hidden="true" /><input {...input} />{children}</div>

const strength = (p) => [p.length >= 8, p.length >= 12, /\d/.test(p) && /[a-z]/i.test(p), /[^a-z0-9]/i.test(p)].filter(Boolean).length * (p.length >= 8)
export function Password({ label = 'Password', name = 'password', fresh }) {
  const [show, setShow] = useState(false), [v, setV] = useState('')
  const n = strength(v)
  return (
    <Field label={label}>{id => <>
      <Input id={id} icon={Lock} name={name} type={show ? 'text' : 'password'} required minLength={fresh ? 8 : undefined} autoComplete={fresh ? 'new-password' : 'current-password'} value={v} onChange={e => setV(e.target.value)} aria-describedby={fresh ? id + 'h' : undefined}>
        <button type="button" className="peek" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff size={19} /> : <Eye size={19} />}</button></Input>
      {fresh && <><div className={`strength s${n}`} aria-hidden="true"><i /><i /><i /><i /></div><small id={id + 'h'}>{!v ? 'At least 8 characters.' : v.length < 8 ? `${8 - v.length} more to go.` : ['', 'Fair. Longer is safer.', 'Good.', 'Strong.', 'Very strong.'][n]}</small></>}
    </>}</Field>
  )
}

/** Six boxes drawn over one real input, so pasting and phone autofill keep working. */
function CodeInput({ onFull }) {
  const [v, setV] = useState('')
  return (
    <div className="code">
      <input name="code" aria-label="6-digit code" required inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" autoFocus value={v}
        onChange={e => { const d = e.target.value.replace(/\D/g, '').slice(0, 6); setV(d); if (d.length === 6 && v.length < 6) onFull(e.target.form) }} />
      <div aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <span key={i} className={i === v.length ? 'next' : ''}>{v[i] && <i>{v[i]}</i>}</span>)}</div>
    </div>
  )
}

function PhoneForm({ done }) {
  const { config, say } = useStore()
  const [sent, setSent] = useState(null), [proven, setProven] = useState(null)
  const send = async (phone) => { const r = await api('POST', '/otp/send', { phone }); setSent({ phone, testCode: r.testCode }); say('Code sent') }
  const verify = async (body) => { const u = await api('POST', '/otp/verify', { phone: sent.phone, ...body }); u.needsName ? setProven(body.code) : done(u) }
  if (!sent) return <Form key="phone" submit="Send code" onSubmit={v => send(v.phone)}><Field label="Mobile number" hint={config.otp === 'test' ? 'Test mode: no SMS is sent. The code appears on the next screen.' : 'We will text you a 6-digit code.'}>{id => <Input id={id} icon={Phone} name="phone" type="tel" required autoComplete="tel" placeholder="98765 43210" />}</Field></Form>
  if (proven) return <Form key="name" submit="Create account" onSubmit={v => verify({ code: proven, name: v.name })}><Field label="What should we call you?">{id => <Input id={id} icon={User} name="name" required maxLength={60} autoComplete="name" autoFocus />}</Field></Form>
  return (
    <div>
      <Form key="code" submit="Verify" onSubmit={v => verify({ code: v.code })}>
        <p>Enter the code sent to <b>{sent.phone}</b>. <button type="button" className="text" onClick={() => setSent(null)}>Change</button></p>
        <CodeInput onFull={f => f.requestSubmit()} />
        {sent.testCode && <small className="soft">Test mode: your code is {sent.testCode}</small>}
      </Form>
      <p><button className="text" onClick={() => send(sent.phone).catch(e => say(e.message))}>Send a new code</button></p>
    </div>
  )
}

export function AuthForm({ signup, onSwitch, onShop }) {
  const { setUser, setAuth, config, say } = useStore()
  const [way, setWay] = useState('email'), [shop, setShop] = useState(false), [ask, setAsk] = useState(null)
  const done = (u) => { if (signup && shop) onShop(); setUser(u); setAuth(null); say(`Welcome, ${u.name.split(' ')[0]}`) }
  const go = async (path, body) => done(await api('POST', path, body))
  if (ask) return <div className="auth"><JoinGoogle ask={ask} done={done} onBack={() => setAsk(null)} /></div>
  return (
    <div className="auth">
      {signup && <div className="role" role="group" aria-label="What brings you here?">
        {[[false, ShoppingBag, 'I want to eat', 'Order and book tables'], [true, Store, 'I run a thela', 'Sell and manage orders']].map(([k, Icon, t, s]) => <button key={t} type="button" aria-pressed={shop === k} onClick={() => setShop(k)}><Icon size={22} /><b>{t}</b><small>{s}</small><i><Check size={13} strokeWidth={3} /></i></button>)}</div>}
      {config.google !== 'off' && <GoogleLogin done={done} onAsk={setAsk} />}
      {config.otp !== 'off' && <div className={`seg ${way}`} role="group" aria-label="How to log in"><button type="button" aria-pressed={way === 'email'} onClick={() => setWay('email')}>Email</button><button type="button" aria-pressed={way === 'phone'} onClick={() => setWay('phone')}>Phone code</button></div>}
      {way === 'phone' ? <PhoneForm done={done} /> : <Form key={signup} submit={signup ? 'Create account' : 'Log in'} onSubmit={v => go(signup ? '/signup' : '/login', v)}>
        {signup && <Field label="Full name">{id => <Input id={id} icon={User} name="name" required maxLength={60} autoComplete="name" />}</Field>}
        <Field label="Email">{id => <Input id={id} icon={Mail} name="email" type="email" required autoComplete="email" placeholder="you@example.com" />}</Field>
        {signup && <Field label="Mobile number" hint="The rider calls this if they cannot find you.">{id => <Input id={id} icon={Phone} name="phone" type="tel" required autoComplete="tel" />}</Field>}
        <Password fresh={signup} />
      </Form>}
      <p className="switch-auth">{signup ? 'Already have an account?' : 'New to Khana Ka Thela?'} <button className="text" onClick={() => onSwitch(signup ? 'login' : 'signup')}>{signup ? 'Log in' : 'Create account'}</button></p>
      {config.demo && (
        <div className="demo"><p>This is a demo, and others may see what you enter. Please don't use real names, phone numbers or addresses.</p>
          {!signup && <><button className="btn plain" onClick={() => go('/login', config.demo.customer).catch(e => say(e.message))}>Sample customer</button>
          <button className="btn plain" onClick={() => go('/login', config.demo.owner).catch(e => say(e.message))}>Sample owner</button></>}</div>
      )}
    </div>
  )
}

export function Login({ signup }) {
  useTitle(signup ? 'Sign up' : 'Log in')
  const { user, config, places } = useStore(), { state } = useLocation(), nav = useNavigate(), to = useRef(null)
  if (user) return <Navigate to={to.current ?? state?.from ?? (user.stalls.length ? '/owner' : '/delivery')} replace />
  return (
    <div className="split">
      <aside><Plates /><Link to="/" className="logo">khana ka thela</Link>
        <div><h2>The best street food in {config.city}, at your door.</h2>{places.data && <p>{places.data.length} thelas and {places.data.reduce((n, s) => n + s.dishes.length, 0)} dishes, cooked to order.</p>}</div></aside>
      <div className="split-form"><Link to="/" replace state={{ back: true }} className="back"><ArrowLeft size={18} /> Back to food</Link>
        <div><h1>{signup ? 'Create your account' : 'Welcome back'}</h1><p className="soft">{signup ? 'It takes less than a minute.' : 'Log in to order, track and save your favourites.'}</p>
          <AuthForm signup={signup} onShop={() => { to.current = '/owner/new' }} onSwitch={(t) => nav('/' + t, { state, replace: true })} /></div></div>
    </div>
  )
}
