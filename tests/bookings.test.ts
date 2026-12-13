import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { concert, withAdmin } from './events.fixture.ts'

async function scenario(t: TestContext) {
  const api = await withAdmin(t)
  const { request, create, list, user } = api
  const event = await create()
  const path = '/events/' + event.id
  const book = (tickets: unknown, status = 201) => request('POST', path + '/book', status, { tickets }, user)
  const cancel = (key: string, status = 200, owner = user) =>
    request('POST', '/bookings/' + key + '/cancel', status, {}, owner)
  const mine = (token = user) => request('GET', '/bookings/me', 200, undefined, token)
  const seats = async () => (await list())[0].seatsAvailable
  return { ...api, path, event, book, cancel, mine, seats }
}

test('record the owner, booking time, count and price at purchase, even if the event changes or is archived', async t => {
  const { request, admin, clock, mine, path, book, list, seats, db, event } = await scenario(t)
  const booking = await book(3)
  assert.equal(booking.totalPrice, 37.65)
  assert.equal(booking.tickets, 3)
  assert.equal(booking.bookedAt, new Date(clock.time).toISOString())
  assert.equal(booking.event.id, event.id)
  assert.equal(booking.status, 'confirmed')
  assert.equal(await seats(), 0)
  assert.deepEqual(await mine(admin), [])
  const row = await db.collection('bookings').findOne()
  assert.ok(row?.userId && row.eventId && row.totalPaise === 3765)
  await request('PUT', path, 200, { ticketPrice: 0.1 }, admin)
  await request('DELETE', path, 200, undefined, admin)
  assert.deepEqual(await list(), [])
  await book(1, 404)
  const [saved] = await mine()
  assert.equal(saved.totalPrice, 37.65)
  assert.equal(saved.unitPrice, concert.ticketPrice)
  assert.equal(saved.event.ticketPrice, 0.1)
})

test('invalid ticket counts and insufficient seats never change seats or create a booking', async t => {
  const { book, seats, mine } = await scenario(t)
  for (const bad of [0, -1, null, '1', undefined, 1.5, true, Number.MAX_SAFE_INTEGER]) {
    const result = await book(bad, 400)
    assert.match(result.error, /tickets/i)
  }
  assert.match((await book(4, 409)).error, /seat/i)
  assert.equal(await seats(), 3)
  assert.deepEqual(await mine(), [])
})

test('only the owner may cancel once and recover exactly their seats', async t => {
  const { admin, mine, book, cancel, seats } = await scenario(t)
  const booking = await book(2)
  assert.equal(await seats(), 1)
  await cancel(booking.id, 403, admin)
  assert.equal(await seats(), 1)
  assert.equal((await cancel(booking.id)).status, 'cancelled')
  await cancel(booking.id, 409)
  await cancel('000000000000000000000000', 404)
  assert.equal(await seats(), 3)
  assert.equal((await mine())[0].status, 'cancelled')
})

test('adding seats reserves room for all confirmed tickets to be returned', async t => {
  const { admin, path, request, book, cancel, seats } = await scenario(t)
  const add = (quantity: number, status: number) =>
    request('POST', path + '/add-seats', status, { seats: quantity }, admin)
  await add(999_997, 200)
  const first = await book(1)
  const second = await book(2)
  assert.match((await add(1, 400)).error, /seat limit/i)
  assert.equal(await seats(), 999_997)
  await cancel(first.id)
  await add(1, 400)
  await cancel(second.id)
  assert.equal(await seats(), 1_000_000)
})

test('editing available seats counts confirmed tickets only and rejects the whole invalid edit', async t => {
  const { admin, path, request, book, cancel, list, event, seats } = await scenario(t)
  const first = await book(1)
  const second = await book(2)
  await cancel(first.id)
  const rejected = await request('PUT', path, 400, { name: 'Wrong', seatsAvailable: 999_999 }, admin)
  assert.match(rejected.error, /seat limit/i)
  assert.deepEqual(await list(), [{ ...event, seatsAvailable: 1 }])
  await request('PUT', path, 200, { seatsAvailable: 999_998 }, admin)
  await cancel(second.id)
  assert.equal(await seats(), 1_000_000)
})

test('concurrent additions cannot claim the same remaining capacity', async t => {
  const { admin, path, url, book, cancel, seats } = await scenario(t)
  const order = await book(2)
  const add = () => fetch(url + path + '/add-seats', {
    method: 'POST', headers: { Authorization: 'Bearer ' + admin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ seats: 499_999 })
  })
  const results = await Promise.all([add(), add()])
  assert.deepEqual(results.map(r => r.status).sort(), [200, 400])
  await cancel(order.id)
  assert.equal(await seats(), 500_002)
})

test('at and after the event start neither booking nor cancellation is possible', async t => {
  const { clock, book, cancel, mine } = await scenario(t)
  clock.time = Date.parse(concert.startsAt) - 1
  const booking = await book(1)
  for (const delta of [1, 5000]) {
    clock.time += delta
    await book(1, 409)
    await cancel(booking.id, 409)
  }
  const [unchanged] = await mine()
  assert.equal(unchanged.event.seatsAvailable, 2)
  assert.equal(unchanged.status, 'confirmed')
})

test('racing buyers cannot oversell the last seat and racing cancellations return it once', async t => {
  const { url, user, admin, path, book, seats, db } = await scenario(t)
  await book(2)
  async function race(endpoint: string, success: number) {
    const results = await Promise.all([user, admin].map(token => fetch(url + endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + (success === 201 ? token : user), 'Content-Type': 'application/json' },
      body: JSON.stringify({ tickets: 1 })
    })))
    assert.deepEqual(results.map(r => r.status).sort(), [success, 409])
    return results.find(r => r.ok)!.json()
  }
  await race(path + '/book', 201)
  assert.equal(await seats(), 0)
  const first = await db.collection('bookings').findOne({ tickets: 2 })
  await race('/bookings/' + first!._id + '/cancel', 200)
  assert.equal(await seats(), 2)
  assert.equal(await db.collection('bookings').countDocuments({ status: 'confirmed' }), 1)
})
