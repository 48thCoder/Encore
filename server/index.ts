import express from 'express'
import { createServer as httpServer } from 'node:http'
import { resolve } from 'node:path'
import { createApp } from './app.ts'
import { openDatabase } from './database.ts'

const db = await openDatabase()
const app = createApp(db)
const server = httpServer(app)
const port = Number(process.env.PORT || 4317)

if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite')
  const vite = await createServer({ server: { middlewareMode: true, hmr: { server } } })
  app.use(vite.middlewares)
} else {
  app.use(express.static(resolve('dist'), { dotfiles: 'allow' }))
  app.get('/{*path}', (_req, res) => res.sendFile(resolve('dist/index.html')))
}

const host = process.env.HOST || (process.argv.includes('--dev') ? '127.0.0.1' : '0.0.0.0')
server.listen(port, host, () => console.log(`Encore running at http://${host}:${port}`))
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close(() => db.client.close()))
}
