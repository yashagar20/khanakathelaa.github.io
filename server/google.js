import { createPublicKey, verify } from 'node:crypto'
import { ApiError } from './pricing.js'

const CERTS = 'https://www.googleapis.com/oauth2/v3/certs'
async function fetchKeys() {
  const r = await fetch(CERTS, { signal: AbortSignal.timeout(8000) })
  if (!r.ok) throw new Error(`Google keys: ${r.status}`)
  return (await r.json()).keys
}

/** Live with a client ID. Without one: a pretend account in development, switched off in production. */
export const googleFromEnv = (env = process.env) => env.GOOGLE_CLIENT_ID ? { mode: 'live', clientId: env.GOOGLE_CLIENT_ID.trim(), fetchKeys } : { mode: env.NODE_ENV === 'production' ? 'off' : 'test' }

const part = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'))
const bad = () => new ApiError(401, 'Google could not confirm who you are. Try again.')

/** Checks the signed note from Google and returns who it is about. Nothing the browser says is trusted without it. */
export async function googlePerson(google, credential) {
  if (google.mode === 'off') throw new ApiError(503, 'Google login is not set up yet. Use your email instead.')
  if (google.mode === 'test') return { sub: 'test', email: 'google-tester@demo.test', name: 'Google Tester' }
  let head, body, parts
  try { parts = String(credential ?? '').slice(0, 8000).split('.'); head = part(parts[0]); body = part(parts[1]) } catch { throw bad() }
  if (parts.length !== 3 || head.alg !== 'RS256') throw bad()
  const find = () => google.keys?.find(k => k.kid === head.kid)
  // Google changes its keys every few days. Ask again for an unknown one, but at most once a minute.
  if ((!find() || Date.now() - google.keysAt > 36e5) && !(Date.now() - google.keysAt < 6e4)) {
    google.keysAt = Date.now()
    try { google.keys = await google.fetchKeys() } catch (e) { console.error(e.message); google.keysAt = 0; if (!find()) throw new ApiError(502, 'Google is not answering. Try again, or use your email.') }
  }
  const jwk = find()
  if (!jwk || !verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(parts[2], 'base64url'))) throw bad()
  const now = Date.now() / 1000
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(body.iss) || body.aud !== google.clientId || !(body.exp > now - 30) || !(body.iat < now + 300) || !body.sub || !body.email || body.email_verified !== true) throw bad()
  return { sub: String(body.sub), email: String(body.email).toLowerCase(), name: String(body.name || body.email.split('@')[0]).slice(0, 60) }
}
