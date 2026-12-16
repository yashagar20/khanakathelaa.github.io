import { fileURLToPath } from 'node:url'
import { openDb } from './db.js'
import { createApp } from './app.js'
import { seedDemo, seedHistory, DEMO_LOGINS } from './seed.js'

// Sample thelas, reviews and logins are for trying the app out. They never load in production.
const demo = process.env.NODE_ENV !== 'production'
const db = openDb(process.env.DB_PATH ?? fileURLToPath(new URL('../data/thela.db', import.meta.url)))
if (demo && !db.get('SELECT 1 FROM users')) await seedDemo(db)
if (demo) seedHistory(db)

const port = Number(process.env.API_PORT ?? process.env.PORT ?? 4000)
const app = createApp(db, { demo: demo ? DEMO_LOGINS : null })
let sweeping = false
setInterval(async () => { if (sweeping) return; sweeping = true; try { await app.locals.sweep() } catch (e) { console.error(e) } sweeping = false }, 30e3)
app.listen(port, () => console.log(`Khana Ka Thela on http://localhost:${port}`))
