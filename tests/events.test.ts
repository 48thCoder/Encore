import assert from 'node:assert/strict'
import { test } from 'node:test'
import { concert, withAdmin } from './events.fixture.ts'

test('only admins may create, edit, add seats or delete', async t => {
  const { request, user, admin, list, create } = await withAdmin(t)
  await request('POST', '/events', 403, concert, user)
  const event = await create()
  assert.deepEqual(event, { ...concert, id: event.id })
  const path = '/events/' + event.id
  await request('PUT', path, 403, { name: 'Oops' }, user)
  await request('POST', path + '/add-seats', 403, { seats: 1 }, user)
  await request('DELETE', path, 403, undefined, user)
  assert.deepEqual(await list(), [event])
  await request('PUT', path, 200, { name: 'New', eventCode: event.eventCode }, admin)
  await request('POST', path + '/add-seats', 200, { seats: 50 }, admin)
  assert.deepEqual(await list(), [{ ...event, name: 'New', seatsAvailable: 53 }])
  await request('DELETE', path, 200, undefined, admin)
  assert.deepEqual(await list(), [])
  await request('DELETE', path, 404, undefined, admin)
  await request('PUT', path, 404, { name: 'Missing' }, admin)
  await request('POST', path + '/add-seats', 404, { seats: 2 }, admin)
})

test('reject duplicate codes on insert and update without partial changes', async t => {
  const { request, admin, create, list } = await withAdmin(t)
  const first = await create()
  const duplicate = await request('POST', '/events', 409, { ...concert, eventCode: ' sun-01 ' }, admin)
  assert.match(duplicate.error, /code/i)
  const second = await create({ eventCode: 'two', startsAt: '2030-01-10T18:00:00.000Z' })
  await request('PUT', '/events/' + second.id, 409, { name: 'Wrong', eventCode: first.eventCode }, admin)
  assert.deepEqual(await list(), [first, second])
})

test('invalid details and invalid additions never change inventory', async t => {
  const { request, admin, list, create } = await withAdmin(t)
  for (const bad of [{ name: '' }, { eventCode: ' ' }, { venue: null }, { category: 1 },
    { startsAt: 'tomorrow' }, { startsAt: '2030-02-30T11:00:00Z' }, { ticketPrice: -1 },
    { ticketPrice: 0.123 }, { seatsAvailable: -1 }, { seatsAvailable: 0.5 }]) {
    await request('POST', '/events', 400, { ...concert, ...bad }, admin)
  }
  const event = await create()
  const path = '/events/' + event.id
  for (const seats of [undefined, 0, -1, 1.5, '1', Number.MAX_SAFE_INTEGER]) {
    await request('POST', path + '/add-seats', 400, { seats }, admin)
  }
  await request('PUT', path, 400, { name: '' }, admin)
  await request('PUT', '/events/invalid', 400, { name: 'A' }, admin)
  await request('POST', path + '/add-seats', 400, { seats: 1_000_000 }, admin)
  await request('PUT', path, 400, {}, admin)
  assert.deepEqual(await list(), [event])
})

test('search combines literal name, venue, category, inclusive date and price filters for upcoming events', async t => {
  const { request, user, list, create } = await withAdmin(t)
  await create({ eventCode: 'PAST', startsAt: '2030-01-10T10:00:00Z' })
  const later = await create({ eventCode: 'TEN', startsAt: '2030-01-11T00:00:00Z', name: 'Tennis', category: 'Sports', ticketPrice: 0 })
  const event = await create()
  assert.deepEqual(await list(), [event, later])
  assert.deepEqual(await list('/search?name=seSS&venue=court&category=music&from=2030-01-10&to=2030-01-10&minPrice=12.55&maxPrice=12.55'), [event])
  for (const query of ['venue=unknown', 'name=.*', 'category=other', 'from=2030-01-12', 'to=2030-01-09', 'minPrice=13', 'maxPrice=1&name=Sun']) {
    assert.deepEqual(await list('/search?' + query), [], query)
  }
  assert.deepEqual(await list('/search?maxPrice=0'), [later])
  for (const query of ['from=yesterday', 'to=2030-02-29', 'minPrice=-1', 'maxPrice=abc', 'minPrice=9&maxPrice=1', 'from=2030-01-12&to=2030-01-10']) {
    await request('GET', '/events/search?' + query, 400, undefined, user)
  }
})
