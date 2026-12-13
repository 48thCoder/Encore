import express from 'express'
import { auth } from './auth.ts'
import { events } from './events.ts'
import { bookings } from './bookings.ts'
import { handleError } from './errors.ts'
import type { Db } from 'mongodb'

export function createApp(db: Db, now = Date.now) {
  const app = express()
  app.use(express.json({ limit: '32kb' }))
  app.use('/api', auth(db, now))
  app.use('/api/events', events(db, now))
  app.use('/api', bookings(db, now))
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Route not found.' }))
  app.use(handleError)
  return app
}
