import { createHash, randomInt } from 'node:crypto'
import { ApiError } from './pricing.js'

const hash = (phone, code) => createHash('sha256').update(`${phone}:${code}`).digest('hex')
const LIFE = 5 * 60e3, GAP = 30e3, HOUR = 36e5, PER_HOUR = 5, TRIES = 5

/** Sends through MSG91 when keys are set. Without them: test mode in development, switched off in production. */
export function otpFromEnv(env = process.env) {
  const { MSG91_AUTH_KEY: key, MSG91_TEMPLATE_ID: template } = env
  if (!key || !template) return { mode: env.NODE_ENV === 'production' ? 'off' : 'test' }
  return { mode: 'live', async send(phone, code) {
    const q = new URLSearchParams({ template_id: template, mobile: '91' + phone, otp: code, otp_expiry: '5' })
    const r = await fetch(`https://control.msg91.com/api/v5/otp?${q}`, { method: 'POST', headers: { authkey: key, 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(10000) })
    const out = await r.json().catch(() => ({}))
    if (!r.ok || out.type !== 'success') throw new Error(`MSG91: ${out.message ?? r.status}`) // it reports errors with status 200
  } }
}

export async function sendCode(db, otp, phone) {
  if (otp.mode === 'off') throw new ApiError(503, 'Phone login is not set up yet. Use your email instead.')
  const now = Date.now(), old = db.get('SELECT * FROM otps WHERE phone = ?', phone)
  if (old && now - old.sent_at < GAP) throw new ApiError(429, 'We just sent a code. Wait 30 seconds before asking again.')
  const fresh = !old || now - old.window_at > HOUR
  if (!fresh && old.sends >= PER_HOUR) throw new ApiError(429, 'Too many codes for this number. Try again in an hour.')
  const code = String(randomInt(0, 1e6)).padStart(6, '0')
  db.run('INSERT OR REPLACE INTO otps (phone, hash, expires_at, tries, sent_at, sends, window_at) VALUES (?, ?, ?, 0, ?, ?, ?)',
    phone, hash(phone, code), now + LIFE, now, fresh ? 1 : old.sends + 1, fresh ? now : old.window_at)
  if (otp.mode === 'test') return { testCode: code }
  try { await otp.send(phone, code) } catch (e) { console.error(e.message); throw new ApiError(502, 'We could not send the code. Try again, or use your email.') }
  return {}
}

export function checkCode(db, phone, code) {
  const row = db.get('SELECT * FROM otps WHERE phone = ?', phone)
  if (!row?.hash || row.expires_at < Date.now() || row.tries >= TRIES) throw new ApiError(401, 'That code has expired. Ask for a new one.')
  if (row.hash !== hash(phone, String(code ?? '').trim())) {
    db.run('UPDATE otps SET tries = tries + 1 WHERE phone = ?', phone)
    throw new ApiError(401, 'That code is not right. Check it and try again.')
  }
}
export const useUpCode = (db, phone) => db.run("UPDATE otps SET hash = '' WHERE phone = ?", phone)
