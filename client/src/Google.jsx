import { useEffect, useRef, useState } from 'react'
import { api, useStore } from './store.jsx'
import { Form } from './ui.jsx'
import { Password } from './pages/Login.jsx'

let script
const loadGoogle = () => script ??= new Promise((ok, no) => {
  const s = document.createElement('script')
  s.src = 'https://accounts.google.com/gsi/client'
  s.onload = ok
  s.onerror = () => { script = null; s.remove(); no(new Error('Google login did not load. Check your connection, or use your email.')) }
  document.head.append(s)
})
const G = () => <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59A14.5 14.5 0 0 1 9.77 24c0-1.6.27-3.14.76-4.59l-7.98-6.19A24 24 0 0 0 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>

/** Google draws the real button itself. Until a client ID is set, development shows a stand-in. */
export function GoogleLogin({ done, onAsk }) {
  const { config } = useStore(), box = useRef(null), [error, setError] = useState(null), latest = useRef(null)
  const send = async (credential) => {
    setError(null)
    try { const u = await api('POST', '/google', { credential }); u.needsPassword ? onAsk({ credential, email: u.email }) : done(u) } catch (e) { setError(e.message) }
  }
  latest.current = send
  useEffect(() => {
    if (config.google !== 'live') return
    let on = true
    loadGoogle().then(() => {
      if (!on || !box.current) return
      const { id } = window.google.accounts
      id.initialize({ client_id: config.googleClient, callback: r => latest.current(r.credential), ux_mode: 'popup' })
      id.renderButton(box.current, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', logo_alignment: 'center', width: Math.min(400, Math.floor(box.current.clientWidth)) })
    }).catch(e => on && setError(e.message))
    return () => { on = false }
  }, [])
  return <div className="google">
    {config.google === 'live' ? <div ref={box} className="google-box" /> : <><button type="button" className="btn plain" onClick={() => send('test')}><G />Continue with Google</button><small className="soft">Test mode: this uses a made-up account until you add your Google client ID.</small></>}
    {error && <p className="error" role="alert">{error}</p>}
    <p className="or"><span>or</span></p>
  </div>
}

/** This email already has a password here, so it is asked for once before Google is connected. */
export const JoinGoogle = ({ ask, done, onBack }) => <div>
  <p><b>{ask.email}</b> already has an account. Enter its password once to connect Google.</p>
  <Form submit="Connect Google" secondary={<button type="button" className="text" onClick={onBack}>Use another way to log in</button>} onSubmit={async v => done(await api('POST', '/google', { credential: ask.credential, password: v.password }))}><Password /></Form>
</div>
