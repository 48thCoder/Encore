import express from 'express'
import type { DatabaseSync } from 'node:sqlite'

export function createApp(db: DatabaseSync, now = Date.now) {
  const app = express()
  app.use(express.json({ limit: '32kb' }))
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Route not found.' }))
  return app
}
