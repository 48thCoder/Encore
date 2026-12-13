import express from 'express'
import { resolve } from 'node:path'
import { createApp } from './app.ts'
import { openDatabase } from './database.ts'

const db = await openDatabase()
const app = createApp(db)
const port = Number(process.env.PORT || 3000)

if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite')
  const vite = await createServer({ server: { middlewareMode: true } })
  app.use(vite.middlewares)
} else {
  app.use(express.static(resolve('dist')))
  app.get('/{*path}', (_req, res) => res.sendFile(resolve('dist/index.html')))
}

const server = app.listen(port, '127.0.0.1', () => console.log('Encore running at http://127.0.0.1:' + port))
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close(() => db.client.close()))
}
