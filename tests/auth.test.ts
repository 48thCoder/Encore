import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openDatabase } from '../server/database.ts'
import { credentials, fixture } from './fixture.ts'

test('register and log in with normalized email, persistent credentials and distinct tokens', async t => {
  const { request, file } = await fixture(t)
  const { user, token } = await request('POST', '/auth/register', 201, {
    ...credentials, email: '  JO@example.org ', role: 'admin'
  })
  assert.deepEqual(user, { id: 1, email: credentials.email, name: credentials.name, role: 'user' })
  assert.ok(token.length >= 32)
  const login = await request('POST', '/auth/login', 200, credentials)
  assert.deepEqual(login.user, user)
  assert.notEqual(login.token, token)
  const secondConnection = openDatabase(file)
  try {
    const stored = secondConnection.prepare('SELECT * FROM users').get()!
    assert.ok(stored.password_hash)
    assert.ok(!JSON.stringify(stored).includes(credentials.password))
    assert.ok(!JSON.stringify(secondConnection.prepare('SELECT * FROM sessions').all()).includes(token))
  } finally {
    secondConnection.close()
  }
})

test('reject malformed registration, duplicate accounts and invalid credentials', async t => {
  const { request } = await fixture(t)
  for (const bad of [{ name: '  ' }, { email: 'missing' }, { password: 'short' }, { name: 123 }]) {
    await request('POST', '/auth/register', 400, { ...credentials, ...bad })
  }
  await request('POST', '/auth/register', 201, credentials)
  await request('POST', '/auth/register', 409, { ...credentials, email: 'JO@example.org' })
  const unknown = await request('POST', '/auth/login', 401, { ...credentials, email: 'other@example.org' })
  const wrong = await request('POST', '/auth/login', 401, { ...credentials, password: 'invalid password' })
  assert.equal(unknown.error, wrong.error)
})

test('all event and booking routes demand an active token', async t => {
  const { request, clock } = await fixture(t)
  for (const route of ['/events', '/events/search', '/bookings/me']) {
    await request('GET', route, 401)
    await request('GET', route, 401, undefined, 'invalid')
  }
  await request('POST', '/events', 401)
  await request('PUT', '/events/1', 401)
  await request('DELETE', '/events/1', 401)
  for (const route of ['/events/1/book', '/events/1/add-seats', '/bookings/1/cancel']) {
    await request('POST', route, 401)
  }
  const { token } = await request('POST', '/auth/register', 201, credentials)
  clock.time += 24 * 60 * 60 * 1000
  await request('GET', '/events', 401, undefined, token)
})
