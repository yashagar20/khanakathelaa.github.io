import { randomBytes, scrypt as _scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
const scrypt = promisify(_scrypt)
const DAYS30 = 30 * 864e5
const sha = (t) => createHash('sha256').update(t).digest('hex')

export async function hashPassword(pw) {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${(await scrypt(pw, salt, 64)).toString('hex')}`
}
const DUMMY = await hashPassword('nobody')
export async function checkPassword(pw, stored) {
  // Runs the same work for unknown emails so timing does not reveal who has an account.
  const [salt, hash] = (stored ?? DUMMY).split(':')
  const ok = timingSafeEqual(Buffer.from(hash, 'hex'), await scrypt(pw, Buffer.from(salt, 'hex'), 64))
  return ok && !!stored
}
export function startSession(db, res, userId) {
  const token = randomBytes(32).toString('hex')
  db.run('DELETE FROM sessions WHERE expires_at < ?', Date.now())
  db.run('INSERT INTO sessions VALUES (?, ?, ?)', sha(token), userId, Date.now() + DAYS30)
  res.cookie('kkt', token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' || res.req.secure, maxAge: DAYS30, path: '/' })
}
const readCookie = (req) => /(?:^|;\s*)kkt=([a-f0-9]{64})/.exec(req.headers.cookie ?? '')?.[1]
export function sessionUser(db, req) {
  const t = readCookie(req)
  return t ? db.get('SELECT u.id, u.name, u.email, u.phone FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?', sha(t), Date.now()) : undefined
}
export function endSession(db, req, res) {
  const t = readCookie(req)
  if (t) db.run('DELETE FROM sessions WHERE token = ?', sha(t))
  res.clearCookie('kkt', { path: '/' })
}
/** Small in-memory limiter: enough for one server process. */
export function limiter(max, windowMs) {
  const hits = new Map()
  return (req, res, next) => {
    const now = Date.now()
    if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k)
    let h = hits.get(req.ip)
    if (!h || h.until < now) hits.set(req.ip, h = { n: 0, until: now + windowMs })
    if (++h.n > max) return res.status(429).json({ error: 'Too many tries. Wait a few minutes, then try again.' })
    next()
  }
}
