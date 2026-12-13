import type { TestContext } from 'node:test'
import { credentials, fixture } from './fixture.ts'

export const concert = {
  name: 'Sunset Sessions', venue: 'The Courtyard', category: 'Music', eventCode: 'SUN-01',
  startsAt: '2030-01-10T17:00:00.000Z', ticketPrice: 12.55, seatsAvailable: 3
}

export async function withAdmin(t: TestContext) {
  const api = await fixture(t)
  const { request, db } = api
  const { token: admin } = await request('POST', '/auth/register', 201, credentials)
  await db.collection('users').updateOne({ email: credentials.email }, { $set: { role: 'admin' } })
  const { token: user } = await request('POST', '/auth/register', 201, { ...credentials, email: 'lee@example.org' })
  const create = (changes = {}) => request('POST', '/events', 201, { ...concert, ...changes }, admin)
  const list = (search = '') => request('GET', '/events' + search, 200, undefined, user)
  return { ...api, admin, user, create, list }
}
