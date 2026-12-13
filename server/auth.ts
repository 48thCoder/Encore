import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'
import { Router } from 'express'
import type { User } from '../shared/types.ts'
import { AppError } from './errors.ts'

const derive = promisify(scrypt)
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const lifetime = 24 * 60 * 60 * 1000

function readCredentials(body: Record<string, unknown> = {}) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new AppError(400, 'Enter a valid email address.')
  }
  const password = body.password
  if (typeof password !== 'string' || password.length < 8 || password.length > 256) {
    throw new AppError(400, 'Use a password with 8 to 256 characters.')
  }
  return { email, password }
}

export function auth(db: DatabaseSync, now: () => number) {
  const router = Router()

  function issue(user: User) {
    const token = randomBytes(32).toString('hex')
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now())
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(digest(token), user.id, now() + lifetime)
    return { user, token }
  }

  router.post('/auth/register', async (req, res) => {
    const { email, password } = readCredentials(req.body)
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : ''
    if (!name || name.length > 80) throw new AppError(400, 'Enter a name up to 80 characters.')
    const salt = randomBytes(16).toString('hex')
    const key = await derive(password, salt, 64) as Buffer
    const user = db.prepare(`
      INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)
      ON CONFLICT(email) DO NOTHING RETURNING id, name, email, role
    `).get(name, email, salt + ':' + key.toString('hex')) as User | undefined
    if (!user) throw new AppError(409, 'Email already registered.')
    res.status(201).json(issue(user))
  })

  router.post('/auth/login', async (req, res) => {
    const { email, password } = readCredentials(req.body)
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email)
    const [salt, hash] = String(row?.password_hash || 'unused:').split(':')
    const key = await derive(password, salt, 64) as Buffer
    if (!row || !timingSafeEqual(key, Buffer.from(hash, 'hex'))) {
      throw new AppError(401, 'Incorrect email or password.')
    }
    const { id, name, role } = row
    res.json(issue({ id, name, email, role } as User))
  })

  router.use((req, res, next) => {
    const token = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '')?.[1]
    const user = token && db.prepare(`
      SELECT id, name, email, role FROM users
      JOIN sessions ON user_id = id WHERE token_hash = ? AND expires_at > ?
    `).get(digest(token), now())
    if (!user) throw new AppError(401, 'Please sign in again.')
    res.locals.user = user
    next()
  })
  return router
}
