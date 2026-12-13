import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import type { TestContext } from 'node:test'
import { createApp } from '../server/app.ts'
import { openDatabase } from '../server/database.ts'

export const credentials = { name: 'Jo Park', email: 'jo@example.org', password: 'sunny morning' }

export async function fixture(t: TestContext) {
  const databaseName = 'encore_test_' + randomUUID().replaceAll('-', '')
  const db = await openDatabase(databaseName)
  const clock = { time: Date.parse('2030-01-10T10:00:00Z') }
  const server = createApp(db, () => clock.time).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api'
  t.after(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()))
    try {
      if (db.databaseName === databaseName) await db.dropDatabase()
    } finally {
      await db.client.close()
    }
  })

  async function request(method: string, route: string, status: number, body?: unknown, token?: string) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (token) headers.Authorization = 'Bearer ' + token
    const response = await fetch(url + route, { method, headers, body: JSON.stringify(body) })
    const output = await response.json()
    assert.equal(response.status, status, method + ' ' + route + ': ' + JSON.stringify(output))
    if (status >= 400) assert.ok(output.error?.length, 'Expected a useful error message')
    return output
  }
  return { db, clock, request, databaseName, url }
}
