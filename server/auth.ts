import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { MongoServerError, type Db, type ObjectId } from 'mongodb'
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

type Account = Omit<User, 'id'> & { passwordHash: string }

export function auth(db: Db, now: () => number) {
  const router = Router()
  const accounts = db.collection<Account>('users')
  const sessions = db.collection<{ _id: string, userId: ObjectId, expiresAt: Date }>('sessions')

  async function issue({ _id, name, email, role }: Account & { _id: ObjectId }) {
    const token = randomBytes(32).toString('hex')
    await sessions.insertOne({ _id: digest(token), userId: _id, expiresAt: new Date(now() + lifetime) })
    return { user: { id: _id.toHexString(), name, email, role }, token }
  }

  router.post('/auth/register', async (req, res) => {
    const { email, password } = readCredentials(req.body)
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : ''
    if (!name || name.length > 80) throw new AppError(400, 'Enter a name up to 80 characters.')
    const salt = randomBytes(16).toString('hex')
    const key = await derive(password, salt, 64) as Buffer
    const account: Account = { name, email, role: 'user', passwordHash: salt + ':' + key.toString('hex') }
    try {
      const { insertedId } = await accounts.insertOne(account)
      res.status(201).json(await issue({ ...account, _id: insertedId }))
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) {
        throw new AppError(409, 'Email already registered.')
      }
      throw error
    }
  })

  router.post('/auth/login', async (req, res) => {
    const { email, password } = readCredentials(req.body)
    const row = await accounts.findOne({ email })
    const [salt, hash] = (row?.passwordHash || 'unused:').split(':')
    const key = await derive(password, salt, 64) as Buffer
    if (!row || !timingSafeEqual(key, Buffer.from(hash, 'hex'))) {
      throw new AppError(401, 'Incorrect email or password.')
    }
    res.json(await issue(row))
  })

  router.use(async (req, res, next) => {
    const token = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '')?.[1]
    const session = token && await sessions.findOne({ _id: digest(token), expiresAt: { $gt: new Date(now()) } })
    const user = session && await accounts.findOne({ _id: session.userId }, { projection: { passwordHash: 0 } })
    if (!user) throw new AppError(401, 'Please sign in again.')
    res.locals.user = user
    next()
  })
  return router
}
