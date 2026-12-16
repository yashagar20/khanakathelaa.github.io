import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, phone TEXT NOT NULL DEFAULT '',
  pass TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS otps (
  phone TEXT PRIMARY KEY, hash TEXT NOT NULL, expires_at INTEGER NOT NULL, tries INTEGER NOT NULL, sent_at INTEGER NOT NULL, sends INTEGER NOT NULL, window_at INTEGER NOT NULL);
-- Only numbers proven by a code. users.phone is just typed in, so it must never log anyone in.
CREATE TABLE IF NOT EXISTS phone_logins (
  phone TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS google_logins (
  sub TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS stalls (
  id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id), slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  about TEXT NOT NULL DEFAULT '', cuisines TEXT NOT NULL DEFAULT '[]', area TEXT NOT NULL, image TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#D6263B', prep_mins INTEGER NOT NULL DEFAULT 15, cost_for_two INTEGER NOT NULL DEFAULT 200,
  seats INTEGER NOT NULL DEFAULT 0, is_open INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY, stall_id INTEGER NOT NULL REFERENCES stalls(id) ON DELETE CASCADE, section TEXT NOT NULL, name TEXT NOT NULL,
  about TEXT NOT NULL DEFAULT '', price INTEGER NOT NULL CHECK (price > 0), image TEXT NOT NULL DEFAULT '',
  veg INTEGER NOT NULL DEFAULT 1, bestseller INTEGER NOT NULL DEFAULT 0, available INTEGER NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS items_stall ON items(stall_id);
CREATE TABLE IF NOT EXISTS addresses (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, label TEXT NOT NULL,
  line TEXT NOT NULL, landmark TEXT NOT NULL DEFAULT '', area TEXT NOT NULL, phone TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, user_id INTEGER NOT NULL REFERENCES users(id), stall_id INTEGER NOT NULL REFERENCES stalls(id),
  status TEXT NOT NULL, address TEXT NOT NULL, bill TEXT NOT NULL, coupon TEXT, payment TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
  eta_mins INTEGER NOT NULL, cancelled_by TEXT, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS orders_stall ON orders(stall_id);
CREATE TABLE IF NOT EXISTS order_items (
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE, item_id INTEGER, name TEXT NOT NULL, price INTEGER NOT NULL, qty INTEGER NOT NULL, veg INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS order_items_item ON order_items(item_id);
CREATE TABLE IF NOT EXISTS order_events (
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE, status TEXT NOT NULL, at INTEGER NOT NULL);
-- Kept in the database so one backup covers everything.
CREATE TABLE IF NOT EXISTS photos (
  name TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, type TEXT NOT NULL, data BLOB NOT NULL, created_at INTEGER NOT NULL);
-- status: created, paid, refund_due, refunded. amount is in paise.
CREATE TABLE IF NOT EXISTS payments (
  order_id INTEGER PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE, gateway_order TEXT UNIQUE, payment_id TEXT UNIQUE, amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'created', refund_try INTEGER NOT NULL DEFAULT 1, checked_at INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
-- One row per delivery on the road. Deleted on arrival, so no trail of where riders went is kept.
CREATE TABLE IF NOT EXISTS rides (
  order_id INTEGER PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE, token TEXT NOT NULL UNIQUE, lat REAL, lng REAL, seen_at INTEGER);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY, order_id INTEGER UNIQUE REFERENCES orders(id), user_id INTEGER NOT NULL REFERENCES users(id),
  stall_id INTEGER NOT NULL REFERENCES stalls(id), rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), body TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS reviews_stall ON reviews(stall_id);
CREATE TABLE IF NOT EXISTS saved (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, stall_id INTEGER NOT NULL REFERENCES stalls(id) ON DELETE CASCADE, PRIMARY KEY (user_id, stall_id));
-- Named lists a customer makes. Plain bookmarks live in saved.
CREATE TABLE IF NOT EXISTS collections (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, UNIQUE (user_id, name));
CREATE TABLE IF NOT EXISTS collection_stalls (
  collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE, stall_id INTEGER NOT NULL REFERENCES stalls(id) ON DELETE CASCADE, PRIMARY KEY (collection_id, stall_id));
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), stall_id INTEGER NOT NULL REFERENCES stalls(id),
  date TEXT NOT NULL, time TEXT NOT NULL, people INTEGER NOT NULL, phone TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'requested', created_at INTEGER NOT NULL);
`

export function openDb(path = ':memory:') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;')
  db.exec(SCHEMA)
  // Columns added after the first release, for databases that already exist.
  const add = (table, column, type) => { if (!db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`) }
  add('addresses', 'lat', 'REAL'); add('addresses', 'lng', 'REAL'); add('reviews', 'reply', "TEXT NOT NULL DEFAULT ''")
  const cache = new Map()
  const prep = (sql) => cache.get(sql) ?? (cache.set(sql, db.prepare(sql)), cache.get(sql))
  return {
    get: (sql, ...args) => prep(sql).get(...args),
    all: (sql, ...args) => prep(sql).all(...args),
    run: (sql, ...args) => prep(sql).run(...args),
    tx(fn) {
      db.exec('BEGIN IMMEDIATE')
      try { const out = fn(); db.exec('COMMIT'); return out } catch (e) { db.exec('ROLLBACK'); throw e }
    },
    close: () => db.close(),
  }
}
